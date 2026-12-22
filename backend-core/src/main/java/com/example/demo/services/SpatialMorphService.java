package com.example.demo.services;

import com.example.demo.models.ActiveOrder;
import com.example.demo.models.Warehouse;
import com.example.demo.repositories.ActiveOrderRepository;
import com.example.demo.repositories.WarehouseRepository;
import com.example.demo.utils.GeoJsonHelper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class SpatialMorphService {

    private final ActiveOrderRepository orderRepo;
    private final WarehouseRepository warehouseRepo;
    private final RestTemplate restTemplate;
    private final String morphUrl;

    public SpatialMorphService(
            ActiveOrderRepository orderRepo,
            WarehouseRepository warehouseRepo,
            RestTemplate restTemplate,
            @Value("${ml.service.url:http://hyperlocal_ml_api:8000}") String mlBaseUrl) {
        this.orderRepo = orderRepo;
        this.warehouseRepo = warehouseRepo;
        this.restTemplate = restTemplate;
        this.morphUrl = mlBaseUrl + "/morph-zones";
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> runMorph(
            double epsKm,
            int minSamples,
            double hullRatio,
            int windowMinutes,
            boolean includeDelivered,
            boolean persistToPostgis,
            List<Map<String, Object>> extraOrders) {

        List<ActiveOrder> dbOrders = includeDelivered
                ? orderRepo.findByDeliveryLocationIsNotNullOrderByCreatedAtDesc()
                : orderRepo.findByStatusInAndDeliveryLocationIsNotNullOrderByCreatedAtDesc(List.of("PENDING", "DISPATCHED"));

        LocalDateTime cutoff = windowMinutes > 0 ? LocalDateTime.now().minusMinutes(windowMinutes) : null;

        List<Map<String, Object>> orderPoints = new ArrayList<>();
        Map<String, Map<String, Object>> orderLookup = new HashMap<>();

        for (ActiveOrder o : dbOrders) {
            if (cutoff != null && o.getCreatedAt() != null && o.getCreatedAt().isBefore(cutoff)) {
                continue;
            }
            if (o.getDeliveryLocation() == null) {
                continue;
            }
            String id = String.valueOf(o.getOrderId());
            Map<String, Object> dto = OrderService.toOrderDto(o);
            orderPoints.add(Map.of("id", id, "lat", dto.get("lat"), "lon", dto.get("lon")));
            orderLookup.put(id, dto);
        }

        if (extraOrders != null) {
            for (int i = 0; i < extraOrders.size(); i++) {
                Map<String, Object> ex = extraOrders.get(i);
                if (ex.get("lat") == null || ex.get("lon") == null) continue;
                String id = ex.get("id") != null ? ex.get("id").toString() : "preview-" + i;
                double lat = ((Number) ex.get("lat")).doubleValue();
                double lon = ((Number) ex.get("lon")).doubleValue();
                orderPoints.add(Map.of("id", id, "lat", lat, "lon", lon));
                orderLookup.put(id, Map.of("orderId", id, "lat", lat, "lon", lon, "status", "PREVIEW"));
            }
        }

        List<Map<String, Object>> warehouseRefs = new ArrayList<>();
        for (Warehouse w : warehouseRepo.findAllByOrderByWarehouseIdAsc()) {
            if (w.getLatitude() == null || w.getLongitude() == null) continue;
            Map<String, Object> ref = new LinkedHashMap<>();
            ref.put("warehouse_id", w.getWarehouseId());
            ref.put("name", w.getName());
            ref.put("area_name", w.getAreaName());
            ref.put("lat", w.getLatitude());
            ref.put("lon", w.getLongitude());
            warehouseRefs.add(ref);
        }

        Map<String, Object> mlPayload = new LinkedHashMap<>();
        mlPayload.put("orders", orderPoints);
        mlPayload.put("warehouses", warehouseRefs);
        mlPayload.put("eps_km", epsKm);
        mlPayload.put("min_samples", minSamples);
        mlPayload.put("hull_ratio", hullRatio);

        ResponseEntity<Map> mlResp = restTemplate.postForEntity(morphUrl, mlPayload, Map.class);
        Map<String, Object> body = mlResp.getBody() != null ? (Map<String, Object>) mlResp.getBody() : Map.of();

        List<Map<String, Object>> features = (List<Map<String, Object>>) body.getOrDefault("features", List.of());
        List<String> noiseIds = (List<String>) body.getOrDefault("noise_ids", List.of());
        Map<String, Object> whBoundaries = (Map<String, Object>) body.getOrDefault("warehouse_boundaries", Map.of());

        List<Long> persistedWarehouses = new ArrayList<>();
        if (persistToPostgis) {
            warehouseRepo.clearAllTerritoryBoundaries();
            for (Map.Entry<String, Object> entry : whBoundaries.entrySet()) {
                Long whId = Long.parseLong(entry.getKey());
                String geojson = GeoJsonHelper.toJsonString(entry.getValue());
                warehouseRepo.updateTerritoryBoundary(whId, geojson);
                persistedWarehouses.add(whId);
            }
        }

        List<Map<String, Object>> noiseOrders = noiseIds.stream()
                .map(orderLookup::get)
                .filter(Objects::nonNull)
                .toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("type", "FeatureCollection");
        result.put("features", features);
        result.put("noiseIds", noiseIds);
        result.put("noiseOrders", noiseOrders);
        result.put("allOrdersAnalyzed", orderLookup.values());
        result.put("totalOrdersAnalyzed", orderPoints.size());
        result.put("clusterCount", features.size());
        result.put("noiseCount", noiseIds.size());
        result.put("computeMs", body.getOrDefault("compute_ms", 0.0));
        result.put("persistedWarehouses", persistedWarehouses);
        result.put("params", Map.of(
                "epsKm", epsKm,
                "minSamples", minSamples,
                "hullRatio", hullRatio,
                "windowMinutes", windowMinutes
        ));
        return result;
    }

    @Transactional
    public Map<String, Object> resetBoundaries() {
        int cleared = warehouseRepo.clearAllTerritoryBoundaries();
        return Map.of("clearedWarehouses", cleared);
    }
}