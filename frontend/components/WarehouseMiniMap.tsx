"use client";

import { Circle, MapContainer, Marker, Popup, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { ActiveOrder } from "../store/dashboardStore";
import { createOrderDotIcon, mainWarehouseIcon } from "./mapIcons";

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

interface WarehouseMiniMapProps {
  name: string;
  areaName: string | null;
  lat: number;
  lon: number;
  orders: ActiveOrder[];
}

export default function WarehouseMiniMap({
  name,
  areaName,
  lat,
  lon,
  orders,
}: WarehouseMiniMapProps) {
  return (
    <MapContainer
      center={[lat, lon]}
      zoom={13}
      style={{ height: "100%", width: "100%", zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <Marker position={[lat, lon]} icon={mainWarehouseIcon}>
        <Popup>
          <strong>{name}</strong>
          {areaName && <div className="text-xs text-slate-500">{areaName}</div>}
        </Popup>
      </Marker>

      <Circle
        center={[lat, lon]}
        radius={3000}
        pathOptions={{
          color: "#2563eb",
          fillColor: "#2563eb",
          fillOpacity: 0.08,
          weight: 2,
          dashArray: "6, 6",
        }}
      >
        <Tooltip direction="top" opacity={0.9}>
          Baseline Hub Coverage (~3 km)
        </Tooltip>
      </Circle>

      {orders.map((order) => {
        if (order.lat == null || order.lon == null) return null;
        const color =
          order.status === "DELIVERED"
            ? "#059669"
            : order.status === "DISPATCHED"
            ? "#d97706"
            : "#2563eb";
        return (
          <Marker
            key={order.orderId}
            position={[order.lat, order.lon]}
            icon={createOrderDotIcon(color)}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold">Order #{order.orderId}</p>
                <p>{order.skuName ?? order.inventorySku?.name}</p>
                <p>Status: {order.status}</p>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}