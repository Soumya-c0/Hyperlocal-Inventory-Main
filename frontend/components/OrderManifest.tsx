"use client";

import { ActiveOrder, useDashboardStore } from "../store/dashboardStore";

interface OrderManifestProps {
  orders?: ActiveOrder[];
  title?: string;
  emptyText?: string;
  showWarehouse?: boolean;
  onSelectOrder?: (order: ActiveOrder) => void;
}

export default function OrderManifest({
  orders,
  title = "Active Dispatch Manifest",
  emptyText = "No active orders in the queue.",
  showWarehouse = false,
  onSelectOrder,
}: OrderManifestProps) {
  const storeOrders = useDashboardStore((state) => state.orders);
  const list = orders !== undefined ? orders : storeOrders;

  const badgeClass = (status: string) => {
    switch (status) {
      case "DELIVERED":
        return "bg-emerald-100 text-emerald-800";
      case "DISPATCHED":
        return "bg-amber-100 text-amber-800";
      default:
        return "bg-blue-100 text-blue-800";
    }
  };

  return (
    <div className="flex h-full flex-col">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
        {title} ({list.length})
      </h2>

      <div className="flex-grow overflow-y-auto pr-1">
        {list.length === 0 ? (
          <p className="text-sm text-slate-500">{emptyText}</p>
        ) : (
          <ul className="space-y-2.5">
            {list.map((order) => {
              const skuName = order.skuName ?? order.inventorySku?.name ?? "Item";
              const weight = order.weightKg ?? order.inventorySku?.weightKg;
              return (
                <li
                  key={order.orderId}
                  onClick={() => onSelectOrder?.(order)}
                  className={`flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 ${
                    onSelectOrder ? "cursor-pointer hover:border-blue-400 hover:bg-blue-50/40" : ""
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-semibold text-slate-900">
                      Order #{order.orderId}
                    </p>
                    <p className="truncate text-xs text-slate-600">
                      {skuName}
                      {weight !== undefined ? ` (${weight} kg)` : ""}
                    </p>
                    {showWarehouse && order.warehouseName && (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {order.warehouseName}
                      </p>
                    )}
                    {order.lat != null && order.lon != null && (
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                        {Number(order.lat).toFixed(4)}, {Number(order.lon).toFixed(4)}
                      </p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass(
                      order.status
                    )}`}
                  >
                    {order.status}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}