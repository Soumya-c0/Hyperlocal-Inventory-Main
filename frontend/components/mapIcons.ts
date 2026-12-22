import L from "leaflet";

function createWarehousePin(color: string, ringColor?: string, size = 34) {
  const ringStyle = ringColor
    ? `box-shadow: 0 0 0 4px ${ringColor}, 0 3px 8px rgba(0,0,0,0.4);`
    : `box-shadow: 0 2px 6px rgba(0,0,0,0.35);`;

  return L.divIcon({
    className: "",
    html: `
      <div style="
        background: ${color};
        width: ${size}px; height: ${size}px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        border: 2px solid #ffffff;
        ${ringStyle}
        display: flex; align-items: center; justify-content: center;
      ">
        <svg width="${Math.round(size * 0.46)}" height="${Math.round(size * 0.46)}" viewBox="0 0 24 24" fill="white" style="transform: rotate(45deg);">
          <path d="M3 21V9l9-6 9 6v12h-6v-7H9v7H3z"/>
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  });
}

export const mainWarehouseIcon = createWarehousePin("#f97316"); // orange
export const localWarehouseIcon = createWarehousePin("#2563eb"); // blue
export const activeHubWarehouseIcon = createWarehousePin("#059669", "rgba(16,185,129,0.35)"); // emerald
export const lowStockWarehouseIcon = createWarehousePin("#dc2626", "rgba(220,38,38,0.3)"); // red
export const selectedWarehouseIcon = createWarehousePin("#f97316", "rgba(249,115,22,0.4)", 40);

export function createClusterCentroidIcon(clusterId: number, orderCount: number, color: string) {
  return L.divIcon({
    className: "",
    html: `
      <div style="
        background: ${color};
        color: #ffffff;
        border: 2px solid #ffffff;
        border-radius: 9999px;
        padding: 2px 7px;
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0,0,0,0.35);
      ">
        C${clusterId} · ${orderCount}
      </div>
    `,
    iconSize: [52, 22],
    iconAnchor: [26, 11],
  });
}

export function createOrderDotIcon(color: string, isNoise = false) {
  const size = isNoise ? 11 : 12;
  return L.divIcon({
    className: "",
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 9999px;
        background: ${color};
        border: 2px solid #ffffff;
        box-shadow: 0 1px 4px rgba(0,0,0,0.45);
        opacity: ${isNoise ? 0.85 : 1};
      "></div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}