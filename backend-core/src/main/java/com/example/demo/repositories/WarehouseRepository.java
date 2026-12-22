package com.example.demo.repositories;

import com.example.demo.models.Warehouse;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WarehouseRepository extends JpaRepository<Warehouse, Long> {

    List<Warehouse> findAllByOrderByWarehouseIdAsc();

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "UPDATE warehouses SET territory_boundary = ST_SetSRID(ST_GeomFromGeoJSON(CAST(:geojson AS text)), 4326) WHERE warehouse_id = :warehouseId",
            nativeQuery = true)
    int updateTerritoryBoundary(@Param("warehouseId") Long warehouseId, @Param("geojson") String geojson);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "UPDATE warehouses SET territory_boundary = NULL", nativeQuery = true)
    int clearAllTerritoryBoundaries();
}