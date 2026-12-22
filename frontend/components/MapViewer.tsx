"use client";

import dynamic from "next/dynamic";
import { MorphResult, WarehouseSummary } from "../store/dashboardStore";
import type { MapInteractionMode } from "./mapConstants";

const DynamicMap = dynamic(() => import("./DynamicMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100">
      <div className="text-center">
        <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600" />
        <p className="text-sm font-medium text-slate-500">
          Loading Hyderabad Spatial Map...
        </p>
      </div>
    </div>
  ),
});

interface MapViewerProps {
  warehouses: WarehouseSummary[];
  selectedWarehouseId: number | null;
  morphResult: MorphResult | null;
  mode: MapInteractionMode;
  onSelectWarehouse: (warehouseId: number) => void;
  onMapClick: (lat: number, lon: number) => void;
  flyToTarget: { lat: number; lon: number; ts: number } | null;
}

export default function MapViewer(props: MapViewerProps) {
  return (
    <div className="relative z-0 h-full w-full">
      <DynamicMap {...props} />
    </div>
  );
}