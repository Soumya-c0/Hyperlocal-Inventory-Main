from contextlib import asynccontextmanager
import math
import os
import time
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import numpy as np
import pandas as pd
from pydantic import BaseModel, Field
import shapely
from shapely.geometry import MultiPoint, Polygon, mapping
from sklearn.cluster import DBSCAN
import xgboost as xgb

EARTH_RADIUS_KM = 6371.0088
MODEL_PATH = "carbon_model.json"
model = xgb.XGBRegressor()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if os.path.exists(MODEL_PATH):
        model.load_model(MODEL_PATH)
        print("System Ready: Carbon prediction model loaded successfully.")
    else:
        raise RuntimeError("Fatal: carbon_model.json missing. Execute train_model.py first.")
    yield


app = FastAPI(title="Hyperlocal Supply Chain ML Engine", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TelemetryPayload(BaseModel):
    vehicle_weight_kg: float
    road_gradient_deg: float
    distance_km: float


class OrderPoint(BaseModel):
    id: str
    lat: float
    lon: float


class WarehouseRef(BaseModel):
    warehouse_id: int
    name: str
    area_name: Optional[str] = None
    lat: float
    lon: float


class MorphRequest(BaseModel):
    orders: List[OrderPoint]
    warehouses: List[WarehouseRef] = []
    eps_km: float = Field(default=1.5, gt=0.05, le=20.0)
    min_samples: int = Field(default=3, ge=2, le=50)
    hull_ratio: float = Field(default=0.35, ge=0.0, le=1.0)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def polygon_area_km2(poly: Polygon) -> float:
    if poly.is_empty:
        return 0.0
    c = poly.centroid
    cos_lat = math.cos(math.radians(c.y))
    pts_km = [
        ((lon - c.x) * 111.320 * cos_lat, (lat - c.y) * 110.574)
        for lon, lat in poly.exterior.coords
    ]
    return round(Polygon(pts_km).area, 3) if len(pts_km) >= 3 else 0.0


def build_single_polygon(lon_lat_points: List[tuple], hull_ratio: float) -> Polygon:
    mp = MultiPoint(lon_lat_points)
    try:
        geom = (
            shapely.concave_hull(mp, ratio=hull_ratio, allow_holes=False)
            if len(lon_lat_points) >= 3
            else mp.buffer(0.0028)
        )
    except Exception:
        geom = mp.convex_hull

    # Guarantee a single Polygon so PostGIS geometry(Polygon,4326) always accepts it
    if geom.geom_type == "MultiPolygon":
        geom = geom.convex_hull
    if geom.geom_type != "Polygon":
        geom = geom.buffer(0.0028)
    else:
        # Slight padding (~220m) so marker pins don't sit directly on the border line
        geom = geom.buffer(0.0020, join_style="round")

    if geom.geom_type == "MultiPolygon":
        geom = max(geom.geoms, key=lambda g: g.area)
    return geom


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/predict-emissions")
def predict_route_emissions(payload: TelemetryPayload):
    try:
        features = pd.DataFrame([{
            "vehicle_weight_kg": payload.vehicle_weight_kg,
            "road_gradient_deg": payload.road_gradient_deg,
            "distance_km": payload.distance_km,
        }])
        prediction = model.predict(features)
        projected_co2 = float(prediction[0])

        return {
            "status": "success",
            "telemetry_processed": {
                "weight_kg": payload.vehicle_weight_kg,
                "gradient_deg": payload.road_gradient_deg,
                "distance_km": payload.distance_km,
            },
            "projected_co2_g": projected_co2,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference failed: {str(e)}")


@app.post("/morph-zones")
def morph_zones(req: MorphRequest):
    t0 = time.perf_counter()
    if not req.orders:
        return {
            "type": "FeatureCollection",
            "features": [],
            "noise_ids": [],
            "warehouse_boundaries": {},
            "compute_ms": 0.0,
        }

    coords_rad = np.radians([[o.lat, o.lon] for o in req.orders])
    eps_rad = req.eps_km / EARTH_RADIUS_KM
    labels = DBSCAN(
        eps=eps_rad,
        min_samples=req.min_samples,
        metric="haversine",
        algorithm="ball_tree",
    ).fit_predict(coords_rad)

    features = []
    noise_ids = []
    warehouse_points = {}

    for cid in sorted(set(int(x) for x in labels)):
        pts = [req.orders[i] for i, lbl in enumerate(labels) if int(lbl) == cid]
        if cid == -1:
            noise_ids = [p.id for p in pts]
            continue

        lon_lat = [(p.lon, p.lat) for p in pts]
        poly = build_single_polygon(lon_lat, req.hull_ratio)
        centroid = poly.centroid

        nearest_wh = None
        nearest_dist = None
        if req.warehouses:
            distances = [
                (haversine_km(centroid.y, centroid.x, w.lat, w.lon), w)
                for w in req.warehouses
            ]
            nearest_dist, nearest_wh = min(distances, key=lambda pair: pair[0])
            warehouse_points.setdefault(str(nearest_wh.warehouse_id), []).extend(lon_lat)

        features.append({
            "type": "Feature",
            "properties": {
                "cluster_id": cid,
                "order_count": len(pts),
                "area_km2": polygon_area_km2(poly),
                "centroid": [round(centroid.y, 6), round(centroid.x, 6)],
                "member_ids": [p.id for p in pts],
                "nearest_warehouse_id": nearest_wh.warehouse_id if nearest_wh else None,
                "nearest_warehouse_name": nearest_wh.name if nearest_wh else None,
                "nearest_area_name": nearest_wh.area_name if nearest_wh else None,
                "distance_to_hub_km": round(nearest_dist, 2) if nearest_dist is not None else None,
            },
            "geometry": mapping(poly),
        })

    # Produce one unified Polygon per warehouse for PostGIS persistence
    warehouse_boundaries = {}
    for wh_id, pts_lon_lat in warehouse_points.items():
        wh_poly = build_single_polygon(pts_lon_lat, req.hull_ratio)
        warehouse_boundaries[wh_id] = mapping(wh_poly)

    return {
        "type": "FeatureCollection",
        "features": features,
        "noise_ids": noise_ids,
        "warehouse_boundaries": warehouse_boundaries,
        "compute_ms": round((time.perf_counter() - t0) * 1000, 2),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)