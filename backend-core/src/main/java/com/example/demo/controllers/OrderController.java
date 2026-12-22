package com.example.demo.controllers;

import com.example.demo.services.OrderService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/orders")
@CrossOrigin(origins = "*")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public List<Map<String, Object>> listOrders(
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) String status) {
        return orderService.listOrders(warehouseId, status);
    }

    @PostMapping("/create/{skuId}")
    public Map<String, Object> createNewOrder(
            @PathVariable Long skuId,
            @RequestBody(required = false) Map<String, Object> body) {
        Double lat = body != null && body.get("lat") instanceof Number n ? n.doubleValue() : null;
        Double lon = body != null && body.get("lon") instanceof Number n ? n.doubleValue() : null;
        int qty = body != null && body.get("quantity") instanceof Number n ? n.intValue() : 1;
        return orderService.createOrder(skuId, lat, lon, qty);
    }

    @PostMapping("/simulate-surge")
    public List<Map<String, Object>> simulateSurge(@RequestBody Map<String, Object> body) {
        double lat = ((Number) body.get("lat")).doubleValue();
        double lon = ((Number) body.get("lon")).doubleValue();
        int count = body.get("count") instanceof Number n ? n.intValue() : 5;
        Long warehouseId = body.get("warehouseId") instanceof Number n ? n.longValue() : null;
        return orderService.simulateSurge(lat, lon, count, warehouseId);
    }

    @PostMapping("/{orderId}/dispatch")
    public Map<String, Object> dispatchOrder(
            @PathVariable Long orderId,
            @RequestParam double gradient,
            @RequestParam(defaultValue = "2.5") double distanceKm) {
        return orderService.dispatchOrderAndLogCarbon(orderId, gradient, distanceKm);
    }
}