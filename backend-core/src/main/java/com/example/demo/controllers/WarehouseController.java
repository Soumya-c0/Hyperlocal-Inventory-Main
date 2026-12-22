package com.example.demo.controllers;

import com.example.demo.services.WarehouseService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/warehouses")
@CrossOrigin(origins = "*")
public class WarehouseController {

    private final WarehouseService warehouseService;

    public WarehouseController(WarehouseService warehouseService) {
        this.warehouseService = warehouseService;
    }

    @GetMapping
    public List<Map<String, Object>> getAllWarehouses() {
        return warehouseService.listWarehouseSummaries();
    }

    @GetMapping("/{warehouseId}/dashboard")
    public Map<String, Object> getWarehouseDashboard(@PathVariable Long warehouseId) {
        return warehouseService.getWarehouseDashboard(warehouseId);
    }

    @PostMapping("/{warehouseId}/inventory/{skuId}/restock")
    public Map<String, Object> restockSku(
            @PathVariable Long warehouseId,
            @PathVariable Long skuId,
            @RequestBody(required = false) Map<String, Integer> body) {
        int amount = body != null && body.get("amount") != null ? body.get("amount") : 10;
        return warehouseService.restockSku(warehouseId, skuId, amount);
    }
}