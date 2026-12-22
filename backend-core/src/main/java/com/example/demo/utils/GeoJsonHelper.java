package com.example.demo.utils;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.locationtech.jts.geom.*;

import java.util.*;

public final class GeoJsonHelper {

    private static final GeometryFactory GEOMETRY_FACTORY =
            new GeometryFactory(new PrecisionModel(), 4326);
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private GeoJsonHelper() {}

    // PostGIS / JTS uses (x = lon, y = lat)
    public static Point createPoint(double lat, double lon) {
        return GEOMETRY_FACTORY.createPoint(new Coordinate(lon, lat));
    }

    public static Map<String, Object> polygonToGeoJson(Polygon polygon) {
        if (polygon == null || polygon.isEmpty()) {
            return null;
        }
        List<List<List<Double>>> rings = new ArrayList<>();
        rings.add(ringCoords(polygon.getExteriorRing()));
        for (int i = 0; i < polygon.getNumInteriorRing(); i++) {
            rings.add(ringCoords(polygon.getInteriorRingN(i)));
        }
        Map<String, Object> geo = new LinkedHashMap<>();
        geo.put("type", "Polygon");
        geo.put("coordinates", rings);
        return geo;
    }

    public static String toJsonString(Object obj) {
        try {
            return OBJECT_MAPPER.writeValueAsString(obj);
        } catch (JsonProcessingException e) {
            throw new RuntimeException("Failed to serialize GeoJSON", e);
        }
    }

    private static List<List<Double>> ringCoords(LineString ring) {
        Coordinate[] coords = ring.getCoordinates();
        List<List<Double>> result = new ArrayList<>(coords.length);
        for (Coordinate c : coords) {
            result.add(List.of(c.getX(), c.getY()));
        }
        return result;
    }
}