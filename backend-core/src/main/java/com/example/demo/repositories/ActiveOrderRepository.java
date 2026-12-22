package com.example.demo.repositories;

import com.example.demo.models.ActiveOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ActiveOrderRepository extends JpaRepository<ActiveOrder, Long> {

    List<ActiveOrder> findAllByOrderByCreatedAtDesc();

    List<ActiveOrder> findByInventorySkuWarehouseWarehouseIdOrderByCreatedAtDesc(Long warehouseId);

    List<ActiveOrder> findByDeliveryLocationIsNotNullOrderByCreatedAtDesc();

    List<ActiveOrder> findByStatusInAndDeliveryLocationIsNotNullOrderByCreatedAtDesc(List<String> statuses);

    long countByInventorySkuWarehouseWarehouseIdAndStatusIn(Long warehouseId, List<String> statuses);
}