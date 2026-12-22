package com.example.demo.services;

import com.example.demo.models.ActiveOrder;
import com.example.demo.models.CarbonLedger;
import com.example.demo.models.InventorySku;
import com.example.demo.models.Warehouse;
import com.example.demo.repositories.ActiveOrderRepository;
import com.example.demo.repositories.CarbonLedgerRepository;
import com.example.demo.repositories.InventorySkuRepository;
import com.example.demo.repositories.WarehouseRepository;
import com.example.demo.utils.GeoJsonHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class WarehouseService {

    private static final List<String> ACTIVE_STATUSES = List.of("PENDING", "DISPATCHED");

    private final WarehouseRepository warehouseRepo;
    private final InventorySkuRepository skuRepo;
    private final ActiveOrderRepository orderRepo;
    private final CarbonLedgerRepository ledgerRepo;

    public WarehouseService(
            WarehouseRepository warehouseRepo,
            InventorySkuRepository skuRepo,
            ActiveOrderRepository orderRepo,
            CarbonLedgerRepository ledgerRepo) {
        this.warehouseRepo = warehouseRepo;
        this.skuRepo = skuRepo;
        this.orderRepo = orderRepo;
        this.ledgerRepo = ledgerRepo;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listWarehouseSummaries() {
        List<Warehouse> warehouses = warehouseRepo.findAllByOrderByWarehouseIdAsc();
        List<Map<String, Object>> result = new ArrayList<>();

        for (Warehouse w : warehouses) {
            List<InventorySku> skus = skuRepo.findByWarehouseWarehouseIdOrderBySkuIdAsc(w.getWarehouseId());
            int totalUnits = skus.stream().mapToInt(InventorySku::getStockLevel).sum();
            long lowStockCount = skus.stream().filter(s -> s.getStockLevel() < 15).count();
            long activeOrders = orderRepo.countByInventorySkuWarehouseWarehouseIdAndStatusIn(w.getWarehouseId(), ACTIVE_STATUSES);
            double co2Saved = ledgerRepo.getTotalSavedGramsByWarehouse(w.getWarehouseId()).doubleValue();

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("warehouseId", w.getWarehouseId());
            row.put("name", w.getName());
            row.put("areaName", w.getAreaName());
            row.put("capacity", w.getCapacity());
            row.put("lat", w.getLatitude());
            row.put("lon", w.getLongitude());
            row.put("totalSkus", skus.size());
            row.put("totalStockUnits", totalUnits);
            row.put("lowStockCount", lowStockCount);
            row.put("activeOrderCount", activeOrders);
            row.put("totalEmissionsSavedG", Math.round(Math.max(0.0, co2Saved) * 100.0) / 100.0);
            row.put("territoryBoundary", GeoJsonHelper.polygonToGeoJson(w.getTerritoryBoundary()));
            result.add(row);
        }
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getWarehouseDashboard(Long warehouseId) {
        Warehouse w = warehouseRepo.findById(warehouseId)
                .orElseThrow(() -> new IllegalArgumentException("Warehouse not found: " + warehouseId));

        List<InventorySku> skus = skuRepo.findByWarehouseWarehouseIdOrderBySkuIdAsc(warehouseId);
        List<ActiveOrder> orders = orderRepo.findByInventorySkuWarehouseWarehouseIdOrderByCreatedAtDesc(warehouseId);
        List<CarbonLedger> ledgerEntries = ledgerRepo.findByActiveOrderInventorySkuWarehouseWarehouseIdOrderByRecordedAtDesc(warehouseId);

        double co2Saved = ledgerRepo.getTotalSavedGramsByWarehouse(warehouseId).doubleValue();

        Map<String, Object> warehouseDto = new LinkedHashMap<>();
        warehouseDto.put("warehouseId", w.getWarehouseId());
        warehouseDto.put("name", w.getName());
        warehouseDto.put("areaName", w.getAreaName());
        warehouseDto.put("capacity", w.getCapacity());
        warehouseDto.put("lat", w.getLatitude());
        warehouseDto.put("lon", w.getLongitude());
        warehouseDto.put("territoryBoundary", GeoJsonHelper.polygonToGeoJson(w.getTerritoryBoundary()));

        List<Map<String, Object>> skuDtos = skus.stream().map(s -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("skuId", s.getSkuId());
            m.put("name", s.getName());
            m.put("category", s.getCategory());
            m.put("weightKg", s.getWeightKg());
            m.put("stockLevel", s.getStockLevel());
            return m;
        }).toList();

        List<Map<String, Object>> ledgerDtos = ledgerEntries.stream().limit(20).map(c -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ledgerId", c.getLedgerId());
            m.put("orderId", c.getActiveOrder() != null ? c.getActiveOrder().getOrderId() : null);
            m.put("originalCo2G", c.getOriginalRouteCo2Grams());
            m.put("optimizedCo2G", c.getOptimizedRouteCo2Grams());
            double saved = (c.getOriginalRouteCo2Grams() != null ? c.getOriginalRouteCo2Grams().doubleValue() : 0.0)
                    - (c.getOptimizedRouteCo2Grams() != null ? c.getOptimizedRouteCo2Grams().doubleValue() : 0.0);
            m.put("savedCo2G", Math.round(Math.max(0.0, saved) * 100.0) / 100.0);
            m.put("recordedAt", c.getRecordedAt() != null ? c.getRecordedAt().toString() : null);
            return m;
        }).toList();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("warehouse", warehouseDto);
        response.put("inventory", skuDtos);
        response.put("orders", orders.stream().map(OrderService::toOrderDto).toList());
        response.put("totalEmissionsSavedG", Math.round(Math.max(0.0, co2Saved) * 100.0) / 100.0);
        response.put("deliveredCount", ledgerRepo.countByActiveOrderInventorySkuWarehouseWarehouseId(warehouseId));
        response.put("recentLedger", ledgerDtos);
        return response;
    }

    @Transactional
    public Map<String, Object> restockSku(Long warehouseId, Long skuId, int amount) {
        InventorySku sku = skuRepo.findById(skuId)
                .orElseThrow(() -> new IllegalArgumentException("SKU not found: " + skuId));
        if (sku.getWarehouse() == null || !sku.getWarehouse().getWarehouseId().equals(warehouseId)) {
            throw new IllegalArgumentException("SKU does not belong to warehouse " + warehouseId);
        }
        int qty = Math.max(1, amount);
        skuRepo.incrementStock(skuId, qty);
        InventorySku refreshed = skuRepo.findById(skuId).orElseThrow();
        return Map.of(
                "skuId", refreshed.getSkuId(),
                "name", refreshed.getName(),
                "stockLevel", refreshed.getStockLevel()
        );
    }
}