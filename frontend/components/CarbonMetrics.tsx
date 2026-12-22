"use client";

import { useDashboardStore } from "../store/dashboardStore";

interface CarbonMetricsProps {
  value?: number;
  title?: string;
  subtitle?: string;
}

export default function CarbonMetrics({
  value,
  title = "Emissions Saved",
  subtitle = "Calculated via ML route optimization",
}: CarbonMetricsProps) {
  const storeTotal = useDashboardStore((state) => state.carbonSavedTotal);
  const displayValue = value !== undefined ? value : storeTotal;

  return (
    <div>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h2>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-extrabold text-emerald-600 tabular-nums">
          {displayValue.toFixed(2)}
        </span>
        <span className="text-sm font-medium text-slate-500">grams CO2e</span>
      </div>
      <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
    </div>
  );
}