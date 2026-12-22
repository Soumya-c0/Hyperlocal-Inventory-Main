package com.example.demo.controllers;

import com.example.demo.services.SpatialMorphService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/spatial")
@CrossOrigin(origins = "*")
public class SpatialMorphController {

    private final SpatialMorphService morphService;

    public SpatialMorphController(SpatialMorphService morphService) {
        this.morphService = morphService;
    }

    @PostMapping("/morph")
    @SuppressWarnings("unchecked")
    public Map<String, Object> morphZones(@RequestBody(required = false) Map<String, Object> body) {
        Map<String, Object> req = body != null ? body : Map.of();
        double epsKm = req.get("epsKm") instanceof Number n ? n.doubleValue() : 1.5;
        int minSamples = req.get("minSamples") instanceof Number n ? n.intValue() : 3;
        double hullRatio = req.get("hullRatio") instanceof Number n ? n.doubleValue() : 0.35;
        int windowMinutes = req.get("windowMinutes") instanceof Number n ? n.intValue() : 0;
        boolean includeDelivered = Boolean.TRUE.equals(req.get("includeDelivered"));
        boolean persistToPostgis = !req.containsKey("persistToPostgis") || Boolean.TRUE.equals(req.get("persistToPostgis"));
        List<Map<String, Object>> extraOrders = req.get("extraOrders") instanceof List<?> list
                ? (List<Map<String, Object>>) list
                : List.of();

        return morphService.runMorph(epsKm, minSamples, hullRatio, windowMinutes, includeDelivered, persistToPostgis, extraOrders);
    }

    @PostMapping("/reset-boundaries")
    public Map<String, Object> resetBoundaries() {
        return morphService.resetBoundaries();
    }
}