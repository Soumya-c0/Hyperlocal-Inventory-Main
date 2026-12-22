import { create } from "zustand";

export interface GeoJsonPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface InventorySku {
  skuId: number;
  name: string;
  category: string | null;
  weightKg: number;
  stockLevel: number;
}

export interface ActiveOrder {
  orderId: number | string;
  status: string;
  createdAt?: string | null;
  lat?: number | null;
  lon?: number | null;
  skuId?: number;
  skuName?: string;
  weightKg?: number;
  warehouseId?: number;
  warehouseName?: string;
  areaName?: string | null;
  // Optional nested object kept for backward compatibility with existing courier pages
  inventorySku?: InventorySku;
}

export interface WarehouseSummary {
  warehouseId: number;
  name: string;
  areaName: string | null;
  capacity: number;
  lat: number | null;
  lon: number | null;
  totalSkus: number;
  totalStockUnits: number;
  lowStockCount: number;
  activeOrderCount: number;
  totalEmissionsSavedG: number;
  territoryBoundary: GeoJsonPolygon | null;
}

export interface CarbonLedgerEntry {
  ledgerId: number;
  orderId: number | null;
  originalCo2G: number | null;
  optimizedCo2G: number | null;
  savedCo2G: number;
  recordedAt: string | null;
}

export interface WarehouseDashboardData {
  warehouse: {
    warehouseId: number;
    name: string;
    areaName: string | null;
    capacity: number;
    lat: number | null;
    lon: number | null;
    territoryBoundary: GeoJsonPolygon | null;
  };
  inventory: InventorySku[];
  orders: ActiveOrder[];
  totalEmissionsSavedG: number;
  deliveredCount: number;
  recentLedger: CarbonLedgerEntry[];
}

export interface MorphClusterProperties {
  cluster_id: number;
  order_count: number;
  area_km2: number;
  centroid: [number, number]; // [lat, lon]
  member_ids: string[];
  nearest_warehouse_id: number | null;
  nearest_warehouse_name: string | null;
  nearest_area_name: string | null;
  distance_to_hub_km: number | null;
}

export interface MorphClusterFeature {
  type: "Feature";
  properties: MorphClusterProperties;
  geometry: GeoJsonPolygon;
}

export interface MorphParams {
  epsKm: number;
  minSamples: number;
  hullRatio: number;
  windowMinutes: number;
  includeDelivered: boolean;
}

export interface MorphResult {
  type: "FeatureCollection";
  features: MorphClusterFeature[];
  noiseIds: string[];
  noiseOrders: ActiveOrder[];
  allOrdersAnalyzed: ActiveOrder[];
  totalOrdersAnalyzed: number;
  clusterCount: number;
  noiseCount: number;
  computeMs: number;
  persistedWarehouses: number[];
  params: {
    epsKm: number;
    minSamples: number;
    hullRatio: number;
    windowMinutes: number;
  };
}

export interface CourierLocation {
  courierId: string;
  lat: number;
  lon: number;
}

export interface ActiveCourier {
  courierId: string;
  assignedOrderId: number | null;
  currentWeightKg: number;
}

interface DashboardState {
  warehouses: WarehouseSummary[];
  selectedWarehouseId: number | null;
  morphResult: MorphResult | null;
  morphParams: MorphParams;
  orders: ActiveOrder[];
  courierLocations: Record<string, CourierLocation>;
  carbonSavedTotal: number;
  activeCourier: ActiveCourier;

  setWarehouses: (warehouses: WarehouseSummary[]) => void;
  setSelectedWarehouseId: (id: number | null) => void;
  setMorphResult: (result: MorphResult | null) => void;
  setMorphParams: (patch: Partial<MorphParams>) => void;
  setOrders: (orders: ActiveOrder[]) => void;
  updateCourierLocation: (location: CourierLocation) => void;
  setCarbonSavedTotal: (total: number) => void;
  deductCourierPayload: (weightToRemove: number) => void;
}

export const useDashboardStore = create<DashboardState>((set) => ({
  warehouses: [],
  selectedWarehouseId: null,
  morphResult: null,
  morphParams: {
    epsKm: 1.5,
    minSamples: 3,
    hullRatio: 0.35,
    windowMinutes: 0,
    includeDelivered: false,
  },
  orders: [],
  courierLocations: {},
  carbonSavedTotal: 0,

  // Kept for existing /courier views until dynamic order assignment replaces it
  activeCourier: {
    courierId: "C-492",
    assignedOrderId: 1,
    currentWeightKg: 6.5,
  },

  setWarehouses: (warehouses) => set({ warehouses }),
  setSelectedWarehouseId: (selectedWarehouseId) => set({ selectedWarehouseId }),
  setMorphResult: (morphResult) => set({ morphResult }),
  setMorphParams: (patch) =>
    set((state) => ({
      morphParams: { ...state.morphParams, ...patch },
    })),
  setOrders: (orders) => set({ orders }),
  updateCourierLocation: (location) =>
    set((state) => ({
      courierLocations: {
        ...state.courierLocations,
        [location.courierId]: location,
      },
    })),
  setCarbonSavedTotal: (carbonSavedTotal) => set({ carbonSavedTotal }),
  deductCourierPayload: (weightToRemove) =>
    set((state) => ({
      activeCourier: {
        ...state.activeCourier,
        currentWeightKg: Math.max(
          0,
          state.activeCourier.currentWeightKg - weightToRemove
        ),
      },
    })),
}));