"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import {
  GeoJSON,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import {
  ActiveOrder,
  MorphResult,
  WarehouseSummary,
} from "../store/dashboardStore";
import {
  activeHubWarehouseIcon,
  createClusterCentroidIcon,
  createOrderDotIcon,
  localWarehouseIcon,
  lowStockWarehouseIcon,
  selectedWarehouseIcon,
} from "./mapIcons";

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

import { CLUSTER_COLORS, MapInteractionMode } from "./mapConstants";

interface DynamicMapProps {
  warehouses: WarehouseSummary[];
  selectedWarehouseId: number | null;
  morphResult: MorphResult | null;
  mode: MapInteractionMode;
  onSelectWarehouse: (warehouseId: number) => void;
  onMapClick: (lat: number, lon: number) => void;
  flyToTarget: { lat: number; lon: number; ts: number } | null;
}

function MapClickHandler({
  mode,
  onMapClick,
}: {
  mode: MapInteractionMode;
  onMapClick: (lat: number, lon: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (mode === "single" || mode === "surge") {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

function FlyToController({
  target,
}: {
  target: { lat: number; lon: number; ts: number } | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lon], Math.max(map.getZoom(), 13), {
        duration: 0.65,
      });
    }
  }, [target, map]);
  return null;
}

export default function DynamicMap({
  warehouses,
  selectedWarehouseId,
  morphResult,
  mode,
  onSelectWarehouse,
  onMapClick,
  flyToTarget,
}: DynamicMapProps) {
  // Greater Hyderabad overview center
  const hyderabadCenter: [number, number] = [17.4126, 78.4482];

  const { orderClusterColor, noiseSet, activeWhSet } = useMemo(() => {
    const colorMap = new Map<string, string>();
    const noise = new Set<string>(morphResult?.noiseIds ?? []);
    const activeWh = new Set<number>();

    (morphResult?.features ?? []).forEach((feat, idx) => {
      const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
      feat.properties.member_ids.forEach((id) => colorMap.set(String(id), color));
      if (feat.properties.nearest_warehouse_id != null) {
        activeWh.add(feat.properties.nearest_warehouse_id);
      }
    });

    return { orderClusterColor: colorMap, noiseSet: noise, activeWhSet: activeWh };
  }, [morphResult]);

  const ordersToPlot: ActiveOrder[] = morphResult?.allOrdersAnalyzed ?? [];

  return (
    <MapContainer
      center={hyderabadCenter}
      zoom={12}
      style={{
        height: "100%",
        width: "100%",
        zIndex: 0,
        cursor: mode === "inspect" ? "grab" : "crosshair",
      }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapClickHandler mode={mode} onMapClick={onMapClick} />
      <FlyToController target={flyToTarget} />

      {/* Live DBSCAN Morphed Concave-Hull Polygons */}
      {(morphResult?.features ?? []).map((feature, idx) => {
        const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
        const props = feature.properties;
        const geoKey = `${props.cluster_id}-${props.order_count}-${props.area_km2}-${morphResult?.params.epsKm}-${morphResult?.params.hullRatio}-${morphResult?.totalOrdersAnalyzed}`;

        return (
          <GeoJSON
            key={geoKey}
            data={feature as unknown as GeoJSON.GeoJsonObject}
            style={{
              color,
              fillColor: color,
              fillOpacity: 0.22,
              weight: 3,
            }}
          >
            <Tooltip sticky>
              <div className="text-xs leading-snug">
                <p className="font-bold">Cluster C{props.cluster_id}</p>
                <p>Orders: {props.order_count}</p>
                <p>Area: {props.area_km2} km²</p>
                {props.nearest_warehouse_name && (
                  <p>
                    Nearest hub: {props.nearest_warehouse_name} ({props.distance_to_hub_km} km)
                  </p>
                )}
              </div>
            </Tooltip>
          </GeoJSON>
        );
      })}

      {/* Cluster Centroid Badges */}
      {(morphResult?.features ?? []).map((feature, idx) => {
        const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
        const props = feature.properties;
        return (
          <Marker
            key={`centroid-${props.cluster_id}-${props.centroid[0]}-${props.centroid[1]}`}
            position={[props.centroid[0], props.centroid[1]]}
            icon={createClusterCentroidIcon(props.cluster_id, props.order_count, color)}
            interactive={false}
          />
        );
      })}

      {/* Analyzed Order Pins (Clustered + Noise Outliers) */}
      {ordersToPlot.map((order) => {
        if (order.lat == null || order.lon == null) return null;
        const idStr = String(order.orderId);
        const isNoise = noiseSet.has(idStr);
        const color = isNoise ? "#64748b" : orderClusterColor.get(idStr) ?? "#0f172a";
        return (
          <Marker
            key={`order-${idStr}-${isNoise ? "n" : "c"}`}
            position={[order.lat, order.lon]}
            icon={createOrderDotIcon(color, isNoise)}
          >
            <Popup>
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-slate-900">Order #{order.orderId}</p>
                {order.skuName && <p>{order.skuName}</p>}
                <p>Status: {order.status}</p>
                <p>Cluster: {isNoise ? "Noise Outlier (-1)" : "Grouped in Surge Zone"}</p>
                <p className="font-mono text-[10px] text-slate-500">
                  {Number(order.lat).toFixed(5)}, {Number(order.lon).toFixed(5)}
                </p>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {/* All DB-Backed Hyderabad Local Warehouses */}
      {warehouses.map((wh) => {
        if (wh.lat == null || wh.lon == null) return null;

        let icon = localWarehouseIcon;
        if (wh.warehouseId === selectedWarehouseId) {
          icon = selectedWarehouseIcon;
        } else if (wh.lowStockCount > 0) {
          icon = lowStockWarehouseIcon;
        } else if (activeWhSet.has(wh.warehouseId)) {
          icon = activeHubWarehouseIcon;
        }

        return (
          <Marker
            key={`wh-${wh.warehouseId}`}
            position={[wh.lat, wh.lon]}
            icon={icon}
            eventHandlers={{
              click: () => onSelectWarehouse(wh.warehouseId),
            }}
          >
            <Tooltip direction="top" offset={[0, -32]} opacity={0.95}>
              <span className="text-xs font-semibold">
                {wh.areaName || wh.name} · {wh.totalStockUnits} units
              </span>
            </Tooltip>
            <Popup>
              <div className="min-w-[210px] text-xs leading-relaxed">
                <p className="text-sm font-bold text-slate-900">{wh.name}</p>
                {wh.areaName && (
                  <p className="mb-2 text-[11px] font-medium text-slate-500">
                    Area: {wh.areaName}
                  </p>
                )}
                <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-md bg-slate-50 p-2">
                  <div>
                    <p className="text-[10px] text-slate-500">Stock Units</p>
                    <p className="font-bold text-slate-900">{wh.totalStockUnits}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Active Orders</p>
                    <p className="font-bold text-slate-900">{wh.activeOrderCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">CO₂e Saved</p>
                    <p className="font-bold text-emerald-700">
                      {wh.totalEmissionsSavedG.toFixed(1)} g
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Low-Stock SKUs</p>
                    <p
                      className={`font-bold ${
                        wh.lowStockCount > 0 ? "text-red-600" : "text-slate-900"
                      }`}
                    >
                      {wh.lowStockCount}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/dashboard/${wh.warehouseId}`}
                  className="block w-full rounded-md bg-blue-600 px-3 py-1.5 text-center font-semibold text-white hover:bg-blue-700"
                >
                  Open Warehouse Dashboard →
                </Link>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}