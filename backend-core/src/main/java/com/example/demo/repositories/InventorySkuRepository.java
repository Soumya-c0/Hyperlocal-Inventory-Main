package com.example.demo.repositories;

import com.example.demo.models.InventorySku;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface InventorySkuRepository extends JpaRepository<InventorySku, Long> {

    List<InventorySku> findByWarehouseWarehouseIdOrderBySkuIdAsc(Long warehouseId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE InventorySku s SET s.stockLevel = s.stockLevel - :qty WHERE s.skuId = :skuId AND s.stockLevel >= :qty")
    int decrementStockIfAvailable(@Param("skuId") Long skuId, @Param("qty") int qty);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE InventorySku s SET s.stockLevel = s.stockLevel + :qty WHERE s.skuId = :skuId")
    int incrementStock(@Param("skuId") Long skuId, @Param("qty") int qty);
}