package com.example.demo.controllers;

import com.example.demo.services.EmissionsLedgerService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/ledger")
@CrossOrigin(origins = "*")
public class EmissionsLedgerController {

    private final EmissionsLedgerService ledgerService;

    public EmissionsLedgerController(EmissionsLedgerService ledgerService) {
        this.ledgerService = ledgerService;
    }

    @PostMapping("/record-delivery")
    public Map<String, Object> recordDelivery(@RequestBody Map<String, Object> payload) {
        Long orderId = payload.get("orderId") instanceof Number n ? n.longValue() : null;
        Double orig = payload.get("originalCo2G") instanceof Number n ? n.doubleValue() : null;
        Double opt = payload.get("optimizedCo2G") instanceof Number n ? n.doubleValue() : null;
        Double savedG = payload.get("emissionsSavedG") instanceof Number n ? n.doubleValue() : null;
        return ledgerService.recordDelivery(orderId, orig, opt, savedG);
    }

    @GetMapping("/total-saved")
    public Map<String, Double> getTotalSaved(@RequestParam(required = false) Long warehouseId) {
        return Map.of("totalEmissionsSavedG", ledgerService.getTotalEmissionsSaved(warehouseId));
    }

    @PostMapping("/reset")
    public Map<String, Double> reset() {
        ledgerService.reset();
        return Map.of("totalEmissionsSavedG", 0.0);
    }
}