package com.example.demo.repositories;

import com.example.demo.models.CarbonLedger;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;

@Repository
public interface CarbonLedgerRepository extends JpaRepository<CarbonLedger, Long> {

    @Query("SELECT COALESCE(SUM(COALESCE(c.originalRouteCo2Grams, 0) - COALESCE(c.optimizedRouteCo2Grams, 0)), 0) FROM CarbonLedger c")
    BigDecimal getTotalSavedGrams();

    @Query("SELECT COALESCE(SUM(COALESCE(c.originalRouteCo2Grams, 0) - COALESCE(c.optimizedRouteCo2Grams, 0)), 0) " +
           "FROM CarbonLedger c WHERE c.activeOrder.inventorySku.warehouse.warehouseId = :warehouseId")
    BigDecimal getTotalSavedGramsByWarehouse(@Param("warehouseId") Long warehouseId);

    long countByActiveOrderInventorySkuWarehouseWarehouseId(Long warehouseId);

    List<CarbonLedger> findAllByOrderByRecordedAtDesc();

    List<CarbonLedger> findByActiveOrderInventorySkuWarehouseWarehouseIdOrderByRecordedAtDesc(Long warehouseId);
}