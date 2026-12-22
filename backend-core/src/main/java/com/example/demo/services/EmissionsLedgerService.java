package com.example.demo.services;

import com.example.demo.models.ActiveOrder;
import com.example.demo.models.CarbonLedger;
import com.example.demo.repositories.ActiveOrderRepository;
import com.example.demo.repositories.CarbonLedgerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class EmissionsLedgerService {

    private final CarbonLedgerRepository ledgerRepo;
    private final ActiveOrderRepository orderRepo;

    public EmissionsLedgerService(CarbonLedgerRepository ledgerRepo, ActiveOrderRepository orderRepo) {
        this.ledgerRepo = ledgerRepo;
        this.orderRepo = orderRepo;
    }

    @Transactional
    public Map<String, Object> recordDelivery(Long orderId, Double originalCo2G, Double optimizedCo2G, Double emissionsSavedG) {
        double orig = originalCo2G != null ? originalCo2G : (emissionsSavedG != null ? emissionsSavedG : 0.0);
        double opt = optimizedCo2G != null ? optimizedCo2G : 0.0;

        CarbonLedger entry = new CarbonLedger();
        Long warehouseId = null;

        if (orderId != null) {
            ActiveOrder order = orderRepo.findById(orderId)
                    .orElseThrow(() -> new IllegalArgumentException("Order not found: " + orderId));
            order.setStatus("DELIVERED");
            orderRepo.save(order);
            entry.setActiveOrder(order);
            if (order.getInventorySku() != null && order.getInventorySku().getWarehouse() != null) {
                warehouseId = order.getInventorySku().getWarehouse().getWarehouseId();
            }
        }

        entry.setOriginalRouteCo2Grams(BigDecimal.valueOf(Math.max(0.0, orig)));
        entry.setOptimizedRouteCo2Grams(BigDecimal.valueOf(Math.max(0.0, opt)));
        ledgerRepo.save(entry);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalEmissionsSavedG", getTotalEmissionsSaved(null));
        if (warehouseId != null) {
            result.put("warehouseId", warehouseId);
            result.put("warehouseEmissionsSavedG", getTotalEmissionsSaved(warehouseId));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public double getTotalEmissionsSaved(Long warehouseId) {
        BigDecimal sum = warehouseId == null
                ? ledgerRepo.getTotalSavedGrams()
                : ledgerRepo.getTotalSavedGramsByWarehouse(warehouseId);
        return sum != null ? Math.max(0.0, sum.doubleValue()) : 0.0;
    }

    @Transactional
    public void reset() {
        ledgerRepo.deleteAllInBatch();
    }
}