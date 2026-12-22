"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import MapViewer from "../../components/MapViewer";
import { CLUSTER_COLORS, MapInteractionMode } from "../../components/mapConstants";
import {
  MorphResult,
  WarehouseSummary,
  useDashboardStore,
} from "../../store/dashboardStore";

export default function MainHyderabadDashboard() {
  const {
    warehouses,
    selectedWarehouseId,
    morphResult,
    morphParams,
    carbonSavedTotal,
    setWarehouses,
    setSelectedWarehouseId,
    setMorphResult,
    setMorphParams,
    setCarbonSavedTotal,
  } = useDashboardStore();

  const [mode, setMode] = useState<MapInteractionMode>("inspect");
  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lon: number;
    ts: number;
  } | null>(null);
  const [loadingMorph, setLoadingMorph] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showRawGeoJson, setShowRawGeoJson] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [autoPoll, setAutoPoll] = useState(true);

  const paramsRef = useRef(morphParams);
  paramsRef.current = morphParams;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const fetchCityState = useCallback(
    async (persistToPostgis = false) => {
      try {
        const p = paramsRef.current;
        const [whRes, ledgerRes, morphRes] = await Promise.all([
          fetch("/api/warehouses", { cache: "no-store" }),
          fetch("/api/ledger/total-saved", { cache: "no-store" }),
          fetch("/api/spatial/morph", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              epsKm: p.epsKm,
              minSamples: p.minSamples,
              hullRatio: p.hullRatio,
              windowMinutes: p.windowMinutes,
              includeDelivered: p.includeDelivered,
              persistToPostgis,
            }),
          }),
        ]);

        if (!whRes.ok) throw new Error(`Warehouses API failed (${whRes.status})`);
        if (!morphRes.ok) throw new Error(`Spatial Morph API failed (${morphRes.status})`);

        const whData: WarehouseSummary[] = await whRes.json();
        const morphData: MorphResult = await morphRes.json();
        const ledgerData = ledgerRes.ok
          ? await ledgerRes.json()
          : { totalEmissionsSavedG: 0 };

        setWarehouses(whData);
        setMorphResult(morphData);
        setCarbonSavedTotal(Number(ledgerData.totalEmissionsSavedG ?? 0));
        setError(null);
        setLastSyncedAt(new Date().toLocaleTimeString());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load backend data");
      }
    },
    [setWarehouses, setMorphResult, setCarbonSavedTotal]
  );

  // Initial load (persists current morph state to PostGIS)
  useEffect(() => {
    fetchCityState(true);
  }, [fetchCityState]);

  // Real-time polling so orders from phones or other tabs morph automatically
  useEffect(() => {
    if (!autoPoll) return;
    const id = setInterval(() => {
      fetchCityState(false);
    }, 3000);
    return () => clearInterval(id);
  }, [autoPoll, fetchCityState]);

  // Re-run morph immediately when sliders/toggles change
  const runMorphNow = async (persistToPostgis = true) => {
    setLoadingMorph(true);
    try {
      await fetchCityState(persistToPostgis);
      if (persistToPostgis) {
        showToast("Morphed zones recomputed & saved to PostGIS");
      }
    } finally {
      setLoadingMorph(false);
    }
  };

  const handleClearBoundaries = async () => {
    setActionBusy(true);
    try {
      const res = await fetch("/api/spatial/reset-boundaries", { method: "POST" });
      if (!res.ok) throw new Error(`Reset failed (${res.status})`);
      await fetchCityState(false);
      showToast("Cleared saved PostGIS territory polygons");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setActionBusy(false);
    }
  };

  const handleMapClick = async (lat: number, lon: number) => {
    if (actionBusy) return;
    const count = mode === "surge" ? 5 : 1;
    setActionBusy(true);
    try {
      const res = await fetch("/api/orders/simulate-surge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat, lon, count }),
      });
      if (!res.ok) throw new Error(`Order creation failed (${res.status})`);
      const created = await res.json();
      await fetchCityState(true);
      const area = created[0]?.areaName || created[0]?.warehouseName || "nearest hub";
      showToast(`Created ${created.length} DB order${created.length > 1 ? "s" : ""} → ${area}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setActionBusy(false);
    }
  };

  const handleWarehouseFocus = (wh: WarehouseSummary) => {
    setSelectedWarehouseId(wh.warehouseId);
    if (wh.lat != null && wh.lon != null) {
      setFlyToTarget({ lat: wh.lat, lon: wh.lon, ts: Date.now() });
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Hyderabad Supply Chain Command Center
            </h1>
            <p className="text-xs text-slate-500">
              Multi-warehouse monitoring with live DBSCAN + PostGIS spatial morphing
            </p>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            {autoPoll ? "Live (3s sync)" : "Paused"}
          </span>
        </div>

        {/* City KPI Strip */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="rounded-lg bg-slate-100 px-3 py-1.5">
            <span className="text-slate-500">Hubs </span>
            <span className="font-bold text-slate-900">{warehouses.length}</span>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-1.5">
            <span className="text-slate-500">Orders Analyzed </span>
            <span className="font-bold text-slate-900">
              {morphResult?.totalOrdersAnalyzed ?? 0}
            </span>
          </div>
          <div className="rounded-lg bg-blue-50 px-3 py-1.5">
            <span className="text-blue-600">Clusters </span>
            <span className="font-bold text-blue-900">
              {morphResult?.clusterCount ?? 0}
            </span>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-1.5">
            <span className="text-slate-500">Noise </span>
            <span className="font-bold text-slate-800">
              {morphResult?.noiseCount ?? 0}
            </span>
          </div>
          <div className="rounded-lg bg-emerald-50 px-3 py-1.5">
            <span className="text-emerald-700">CO₂e Saved </span>
            <span className="font-bold text-emerald-800">
              {carbonSavedTotal.toFixed(1)} g
            </span>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[11px]">
            {morphResult ? `${morphResult.computeMs} ms` : "—"}
          </div>
        </div>
      </header>

      {/* Error / Toast Banners */}
      {error && (
        <div className="border-b border-red-200 bg-red-50 px-5 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {toast && (
        <div className="fixed bottom-5 left-5 z-[1000] rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Main Content Split */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Full Hyderabad Map */}
        <main className="relative flex-1 overflow-hidden">
          <MapViewer
            warehouses={warehouses}
            selectedWarehouseId={selectedWarehouseId}
            morphResult={morphResult}
            mode={mode}
            onSelectWarehouse={(id) => setSelectedWarehouseId(id)}
            onMapClick={handleMapClick}
            flyToTarget={flyToTarget}
          />

          {/* Floating Map Legend */}
          <div className="pointer-events-none absolute bottom-4 right-4 z-[500] rounded-lg border border-slate-200 bg-white/95 p-3 text-[11px] shadow-md backdrop-blur">
            <p className="mb-1.5 font-bold text-slate-800">Map Legend</p>
            <div className="space-y-1 text-slate-600">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Local Warehouse
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Active Surge Hub
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Low-Stock Alert
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Noise Order (-1)
              </div>
            </div>
            {lastSyncedAt && (
              <p className="mt-2 border-t border-slate-100 pt-1 text-[10px] text-slate-400">
                Synced {lastSyncedAt}
              </p>
            )}
          </div>

          {mode !== "inspect" && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-slate-900/90 px-4 py-1.5 text-xs font-semibold text-white shadow">
              {mode === "surge"
                ? "Click anywhere on Hyderabad map to insert +5 real DB orders"
                : "Click anywhere on Hyderabad map to insert +1 real DB order"}
            </div>
          )}
        </main>

        {/* Right Sidebar */}
        <aside className="flex w-[390px] max-w-[44vw] flex-col gap-4 overflow-y-auto border-l border-slate-200 bg-white p-4">
          {/* 1. DBSCAN Controls */}
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Spatial Morphing (DBSCAN)
              </h2>
              <button
                onClick={() => setAutoPoll((v) => !v)}
                className="text-[11px] font-medium text-blue-600 hover:underline"
              >
                {autoPoll ? "Pause Sync" : "Resume Sync"}
              </button>
            </div>

            {/* Click Mode Switcher */}
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1 text-[11px] font-semibold">
              {(
                [
                  ["inspect", "Inspect Hubs"],
                  ["single", "+1 Order Click"],
                  ["surge", "+5 Surge Click"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setMode(key)}
                  className={`rounded-md px-2 py-1.5 transition ${
                    mode === key
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Sliders */}
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-slate-600">Radius (eps_km)</span>
                  <span className="font-mono font-semibold">{morphParams.epsKm.toFixed(1)} km</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={5.0}
                  step={0.1}
                  value={morphParams.epsKm}
                  onChange={(e) => setMorphParams({ epsKm: parseFloat(e.target.value) })}
                  onMouseUp={() => runMorphNow(true)}
                  onTouchEnd={() => runMorphNow(true)}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-slate-600">Density (min_samples)</span>
                  <span className="font-mono font-semibold">{morphParams.minSamples}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={8}
                  step={1}
                  value={morphParams.minSamples}
                  onChange={(e) => setMorphParams({ minSamples: parseInt(e.target.value, 10) })}
                  onMouseUp={() => runMorphNow(true)}
                  onTouchEnd={() => runMorphNow(true)}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-slate-600">Hull Tightness (ratio)</span>
                  <span className="font-mono font-semibold">{morphParams.hullRatio.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={morphParams.hullRatio}
                  onChange={(e) => setMorphParams({ hullRatio: parseFloat(e.target.value) })}
                  onMouseUp={() => runMorphNow(true)}
                  onTouchEnd={() => runMorphNow(true)}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="text-slate-600">Time Window</label>
                <select
                  value={morphParams.windowMinutes}
                  onChange={(e) => {
                    setMorphParams({ windowMinutes: parseInt(e.target.value, 10) });
                    setTimeout(() => runMorphNow(true), 0);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value={0}>All active orders</option>
                  <option value={15}>Last 15 min</option>
                  <option value={30}>Last 30 min</option>
                  <option value={60}>Last 60 min</option>
                </select>
              </div>

              <label className="flex items-center gap-2 pt-0.5 text-slate-600">
                <input
                  type="checkbox"
                  checked={morphParams.includeDelivered}
                  onChange={(e) => {
                    setMorphParams({ includeDelivered: e.target.checked });
                    setTimeout(() => runMorphNow(true), 0);
                  }}
                  className="accent-blue-600"
                />
                Include delivered orders
              </label>
            </div>

            <div className="mt-3 flex gap-2">
              <button
                onClick={() => runMorphNow(true)}
                disabled={loadingMorph || actionBusy}
                className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {loadingMorph ? "Morphing..." : "Run Morph & Save"}
              </button>
              <button
                onClick={handleClearBoundaries}
                disabled={actionBusy}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Clear DB
              </button>
            </div>
          </section>

          {/* 2. Detected Clusters Breakdown */}
          {(morphResult?.features?.length ?? 0) > 0 && (
            <section className="rounded-xl border border-slate-200 p-3.5">
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                Active Morphed Clusters ({morphResult?.clusterCount})
              </h2>
              <div className="space-y-2">
                {morphResult?.features.map((f, idx) => {
                  const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
                  return (
                    <div
                      key={f.properties.cluster_id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: color }}
                        />
                        <div>
                          <p className="font-semibold text-slate-900">
                            C{f.properties.cluster_id} · {f.properties.order_count} orders ({f.properties.area_km2} km²)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Nearest: {f.properties.nearest_warehouse_name || "Unassigned"}
                            {f.properties.distance_to_hub_km != null
                              ? ` (${f.properties.distance_to_hub_km} km)`
                              : ""}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Local Warehouses Directory */}
          <section className="flex-1">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Hyderabad Warehouses ({warehouses.length})
            </h2>
            {warehouses.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                No warehouses found. Run <code>db/init_hyderabad.sql</code> on PostgreSQL to seed the 9 Hyderabad hubs.
              </p>
            ) : (
              <ul className="space-y-2">
                {warehouses.map((wh) => {
                  const isSelected = wh.warehouseId === selectedWarehouseId;
                  return (
                    <li
                      key={wh.warehouseId}
                      onClick={() => handleWarehouseFocus(wh)}
                      className={`cursor-pointer rounded-xl border p-3 transition ${
                        isSelected
                          ? "border-orange-400 bg-orange-50/40"
                          : "border-slate-200 bg-white hover:border-blue-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{wh.name}</p>
                          <p className="text-[11px] text-slate-500">{wh.areaName || "Hyderabad"}</p>
                        </div>
                        <Link
                          href={`/dashboard/${wh.warehouseId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-600"
                        >
                          Open Hub
                        </Link>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                        <div className="rounded bg-slate-50 px-2 py-1">
                          <span className="text-slate-400">Stock </span>
                          <span className="font-bold text-slate-800">{wh.totalStockUnits}</span>
                        </div>
                        <div className="rounded bg-slate-50 px-2 py-1">
                          <span className="text-slate-400">Orders </span>
                          <span className="font-bold text-slate-800">{wh.activeOrderCount}</span>
                        </div>
                        <div className="rounded bg-emerald-50 px-2 py-1">
                          <span className="text-emerald-600">CO₂ </span>
                          <span className="font-bold text-emerald-800">
                            {wh.totalEmissionsSavedG.toFixed(0)}g
                          </span>
                        </div>
                      </div>
                      {wh.lowStockCount > 0 && (
                        <p className="mt-1.5 text-[11px] font-medium text-red-600">
                          {wh.lowStockCount} SKU{wh.lowStockCount > 1 ? "s" : ""} below 15 units
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 4. Raw Live Telemetry / GeoJSON Inspector */}
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <button
              onClick={() => setShowRawGeoJson((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-bold text-slate-700"
            >
              <span>Live Telemetry & Raw GeoJSON</span>
              <span>{showRawGeoJson ? "Hide" : "Show"}</span>
            </button>
            {showRawGeoJson && (
              <div className="mt-2 text-[11px]">
                <p className="mb-1 text-slate-500">
                  Persisted PostGIS hub IDs:{" "}
                  <span className="font-mono font-semibold text-slate-800">
                    {morphResult?.persistedWarehouses?.length
                      ? morphResult.persistedWarehouses.join(", ")
                      : "none"}
                  </span>
                </p>
                <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[10px] text-emerald-300">
                  {JSON.stringify(
                    {
                      computeMs: morphResult?.computeMs,
                      clusterCount: morphResult?.clusterCount,
                      noiseCount: morphResult?.noiseCount,
                      features: morphResult?.features,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}