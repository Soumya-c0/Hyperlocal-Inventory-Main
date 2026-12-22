"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import CarbonMetrics from "../../../components/CarbonMetrics";
import OrderManifest from "../../../components/OrderManifest";
import { WarehouseDashboardData } from "../../../store/dashboardStore";

const WarehouseMiniMap = dynamic(
  () => import("../../../components/WarehouseMiniMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm text-slate-500">
        Loading Hub Map...
      </div>
    ),
  }
);

export default function WarehouseDrilldownPage() {
  const params = useParams<{ warehouseId: string }>();
  const warehouseId = params?.warehouseId;

  const [data, setData] = useState<WarehouseDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restockingSkuId, setRestockingSkuId] = useState<number | null>(null);

  const loadHub = useCallback(async () => {
    if (!warehouseId) return;
    try {
      const res = await fetch(`/api/warehouses/${warehouseId}/dashboard`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Failed to load warehouse (${res.status})`);
      const json: WarehouseDashboardData = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load warehouse");
    }
  }, [warehouseId]);

  useEffect(() => {
    loadHub();
    const id = setInterval(loadHub, 3000);
    return () => clearInterval(id);
  }, [loadHub]);

  const handleRestock = async (skuId: number, amount = 10) => {
    if (!warehouseId) return;
    setRestockingSkuId(skuId);
    try {
      const res = await fetch(
        `/api/warehouses/${warehouseId}/inventory/${skuId}/restock`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount }),
        }
      );
      if (!res.ok) throw new Error(`Restock failed (${res.status})`);
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restock failed");
    } finally {
      setRestockingSkuId(null);
    }
  };

  if (error && !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6">
        <p className="mb-4 text-sm font-medium text-red-600">{error}</p>
        <Link
          href="/dashboard"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          ← Back to Hyderabad Map
        </Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading warehouse dashboard...
      </div>
    );
  }

  const wh = data.warehouse;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4 shadow-sm">
        <div>
          <Link
            href="/dashboard"
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            ← Back to Full Hyderabad Map
          </Link>
          <h1 className="mt-1 text-xl font-bold text-slate-900">{wh.name}</h1>
          <p className="text-xs text-slate-500">
            Area: {wh.areaName || "Hyderabad"} · Capacity: {wh.capacity} · Hub ID #{wh.warehouseId}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700">
            Deliveries Logged: {data.deliveredCount}
          </span>
          <Link
            href="/courier"
            className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-blue-600"
          >
            Open Courier View
          </Link>
        </div>
      </header>

      {error && (
        <div className="border-b border-red-200 bg-red-50 px-6 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-5 p-6 lg:grid-cols-3">
        {/* Left 2 Columns: Local Map + Inventory Table */}
        <div className="flex flex-col gap-5 lg:col-span-2">
          <div className="h-[380px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {wh.lat != null && wh.lon != null ? (
              <WarehouseMiniMap
                name={wh.name}
                areaName={wh.areaName}
                lat={wh.lat}
                lon={wh.lon}
                orders={data.orders}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No coordinates set for this hub.
              </div>
            )}
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
              Warehouse Stock ({data.inventory.length} SKUs)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Weight</th>
                    <th className="py-2 pr-3">In Stock</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.inventory.map((sku) => (
                    <tr key={sku.skuId}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {sku.name}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-500">
                        {sku.category || "General"}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">
                        {sku.weightKg} kg
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`font-bold ${
                            sku.stockLevel < 15
                              ? "text-red-600"
                              : sku.stockLevel < 25
                              ? "text-amber-600"
                              : "text-emerald-700"
                          }`}
                        >
                          {sku.stockLevel} units
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => handleRestock(sku.skuId, 10)}
                          disabled={restockingSkuId === sku.skuId}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {restockingSkuId === sku.skuId ? "Saving..." : "+10 Restock"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column: Emissions Saved + Manifest + Ledger */}
        <div className="flex flex-col gap-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <CarbonMetrics
              value={data.totalEmissionsSavedG}
              title="Hub Emissions Saved"
              subtitle="Committed in PostgreSQL carbon_ledger"
            />
          </div>

          <div className="flex-1 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <OrderManifest
              orders={data.orders}
              title="Hub Dispatch Manifest"
              emptyText="No orders assigned to this warehouse yet."
            />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
              Recent Carbon Ledger
            </h2>
            {data.recentLedger.length === 0 ? (
              <p className="text-xs text-slate-500">
                No completed deliveries logged for this hub yet.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {data.recentLedger.slice(0, 8).map((entry) => (
                  <li
                    key={entry.ledgerId}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">
                        Ledger #{entry.ledgerId}
                        {entry.orderId ? ` · Order #${entry.orderId}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {entry.optimizedCo2G ?? 0}g vs {entry.originalCo2G ?? 0}g
                      </p>
                    </div>
                    <span className="font-bold text-emerald-700">
                      -{entry.savedCo2G.toFixed(1)} g
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}