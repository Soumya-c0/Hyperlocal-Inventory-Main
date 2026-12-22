import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-16 text-slate-900">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
          Predictive Supply Chain Orchestration
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
          Hyperlocal Hyderabad Logistics Console
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Monitor all Hyderabad micro-fulfillment hubs, inspect live DBSCAN spatial
          morphing zones, place orders, and track carbon-aware delivery routes.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            href="/dashboard"
            className="rounded-xl border border-blue-200 bg-blue-50 p-4 transition hover:border-blue-400"
          >
            <p className="text-sm font-bold text-blue-900">Main Dashboard</p>
            <p className="mt-1 text-xs text-blue-700">
              Full Hyderabad map + DBSCAN morphing
            </p>
          </Link>
          <Link
            href="/customer"
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition hover:border-slate-400"
          >
            <p className="text-sm font-bold text-slate-900">Customer Store</p>
            <p className="mt-1 text-xs text-slate-600">
              Cart, checkout & live stock decrement
            </p>
          </Link>
          <Link
            href="/courier"
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition hover:border-slate-400"
          >
            <p className="text-sm font-bold text-slate-900">Courier App</p>
            <p className="mt-1 text-xs text-slate-600">
              Eco-route selection & drop-off logging
            </p>
          </Link>
        </div>
      </div>
    </main>
  );
}