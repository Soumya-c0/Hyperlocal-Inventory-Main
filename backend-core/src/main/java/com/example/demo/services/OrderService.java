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
import org.locationtech.jts.geom.Point;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.util.*;

@Service
public class OrderService {

    private final ActiveOrderRepository orderRepo;
    private final InventorySkuRepository skuRepo;
    private final CarbonLedgerRepository ledgerRepo;
    private final WarehouseRepository warehouseRepo;
    private final RestTemplate restTemplate;
    private final String mlBaseUrl;
    private final Random random = new Random();

    public OrderService(
            ActiveOrderRepository orderRepo,
            InventorySkuRepository skuRepo,
            CarbonLedgerRepository ledgerRepo,
            WarehouseRepository warehouseRepo,
            RestTemplate restTemplate,
            @Value("${ml.service.url:http://hyperlocal_ml_api:8000}") String mlBaseUrl) {
        this.orderRepo = orderRepo;
        this.skuRepo = skuRepo;
        this.ledgerRepo = ledgerRepo;
        this.warehouseRepo = warehouseRepo;
        this.restTemplate = restTemplate;
        this.mlBaseUrl = mlBaseUrl;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listOrders(Long warehouseId, String status) {
        List<ActiveOrder> orders = warehouseId != null
                ? orderRepo.findByInventorySkuWarehouseWarehouseIdOrderByCreatedAtDesc(warehouseId)
                : orderRepo.findAllByOrderByCreatedAtDesc();

        return orders.stream()
                .filter(o -> status == null || status.isBlank() || status.equalsIgnoreCase(o.getStatus()))
                .map(OrderService::toOrderDto)
                .toList();
    }

    @Transactional
    public Map<String, Object> createOrder(Long skuId, Double lat, Double lon, int quantity) {
        int qty = Math.max(1, quantity);
        int updated = skuRepo.decrementStockIfAvailable(skuId, qty);
        if (updated == 0) {
            throw new IllegalStateException("SKU not found or insufficient stock for SKU " + skuId);
        }

        InventorySku sku = skuRepo.findById(skuId)
                .orElseThrow(() -> new IllegalArgumentException("SKU not found: " + skuId));

        Warehouse wh = sku.getWarehouse();
        double orderLat = lat != null ? lat : (wh != null && wh.getLatitude() != null ? wh.getLatitude() : 17.4401);
        double orderLon = lon != null ? lon : (wh != null && wh.getLongitude() != null ? wh.getLongitude() : 78.3489);

        ActiveOrder order = new ActiveOrder();
        order.setInventorySku(sku);
        order.setDeliveryLocation(GeoJsonHelper.createPoint(orderLat, orderLon));
        order.setStatus("PENDING");

        return toOrderDto(orderRepo.save(order));
    }

    // Optional helper for rapid cluster testing around any clicked point on the map
    @Transactional
    public List<Map<String, Object>> simulateSurge(double centerLat, double centerLon, int count, Long warehouseId) {
        int safeCount = Math.max(1, Math.min(count, 25));
        List<Warehouse> warehouses = warehouseRepo.findAllByOrderByWarehouseIdAsc();
        if (warehouses.isEmpty()) {
            throw new IllegalStateException("No warehouses seeded in database.");
        }

        Warehouse targetWh = warehouseId != null
                ? warehouseRepo.findById(warehouseId).orElse(warehouses.get(0))
                : warehouses.stream()
                    .filter(w -> w.getLatitude() != null && w.getLongitude() != null)
                    .min(Comparator.comparingDouble(w ->
                            Math.pow(w.getLatitude() - centerLat, 2) + Math.pow(w.getLongitude() - centerLon, 2)))
                    .orElse(warehouses.get(0));

        List<InventorySku> skus = skuRepo.findByWarehouseWarehouseIdOrderBySkuIdAsc(targetWh.getWarehouseId());
        if (skus.isEmpty()) {
            throw new IllegalStateException("No SKUs found for warehouse " + targetWh.getWarehouseId());
        }

        List<Map<String, Object>> created = new ArrayList<>();
        for (int i = 0; i < safeCount; i++) {
            InventorySku sku = skus.get(i % skus.size());
            // Scatter within roughly ~0.45 km around the clicked point
            double jitterLat = (random.nextDouble() - 0.5) * 0.008;
            double jitterLon = (random.nextDouble() - 0.5) * 0.008;
            if (sku.getStockLevel() > 0) {
                created.add(createOrder(sku.getSkuId(), centerLat + jitterLat, centerLon + jitterLon, 1));
            }
        }
        return created;
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> dispatchOrderAndLogCarbon(Long orderId, double routeGradient, double distanceKm) {
        ActiveOrder order = orderRepo.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found: " + orderId));

        double weight = order.getInventorySku().getWeightKg().doubleValue();
        Map<String, Object> request = Map.of(
                "vehicle_weight_kg", weight,
                "road_gradient_deg", routeGradient,
                "distance_km", distanceKm
        );

        String mlUrl = mlBaseUrl + "/predict-emissions";
        ResponseEntity<Map> response = restTemplate.postForEntity(mlUrl, request, Map.class);
        Object projectedObj = response.getBody() != null ? response.getBody().get("projected_co2_g") : null;
        double projectedCo2 = projectedObj != null ? ((Number) projectedObj).doubleValue() : 0.0;

        CarbonLedger ledger = new CarbonLedger();
        ledger.setActiveOrder(order);
        ledger.setOptimizedRouteCo2Grams(BigDecimal.valueOf(projectedCo2));
        ledger.setOriginalRouteCo2Grams(BigDecimal.valueOf(projectedCo2 * 1.20));

        order.setStatus("DISPATCHED");
        orderRepo.save(order);
        CarbonLedger saved = ledgerRepo.save(ledger);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ledgerId", saved.getLedgerId());
        out.put("orderId", orderId);
        out.put("originalCo2G", saved.getOriginalRouteCo2Grams());
        out.put("optimizedCo2G", saved.getOptimizedRouteCo2Grams());
        out.put("status", order.getStatus());
        return out;
    }

    public static Map<String, Object> toOrderDto(ActiveOrder o) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("orderId", o.getOrderId());
        dto.put("status", o.getStatus());
        dto.put("createdAt", o.getCreatedAt() != null ? o.getCreatedAt().toString() : null);

        Point p = o.getDeliveryLocation();
        dto.put("lat", p != null ? p.getY() : null);
        dto.put("lon", p != null ? p.getX() : null);

        if (o.getInventorySku() != null) {
            dto.put("skuId", o.getInventorySku().getSkuId());
            dto.put("skuName", o.getInventorySku().getName());
            dto.put("weightKg", o.getInventorySku().getWeightKg());
            if (o.getInventorySku().getWarehouse() != null) {
                dto.put("warehouseId", o.getInventorySku().getWarehouse().getWarehouseId());
                dto.put("warehouseName", o.getInventorySku().getWarehouse().getName());
                dto.put("areaName", o.getInventorySku().getWarehouse().getAreaName());
            }
        }
        return dto;
    }
}