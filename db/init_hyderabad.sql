CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS area_name VARCHAR(100);
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

ALTER TABLE active_orders ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE carbon_ledger ALTER COLUMN recorded_at SET DEFAULT CURRENT_TIMESTAMP;

-- Seed 9 Greater Hyderabad micro-fulfillment hubs (safe to re-run)
INSERT INTO warehouses (name, area_name, capacity, latitude, longitude)
SELECT v.name, v.area_name, v.capacity, v.lat, v.lon
FROM (VALUES
    ('Gachibowli Hub',      'Gachibowli',      500, 17.4401, 78.3489),
    ('Madhapur HITEC Hub',  'Madhapur',        600, 17.4483, 78.3915),
    ('Kukatpally KPHB Hub', 'Kukatpally',      550, 17.4948, 78.3996),
    ('Banjara Hills Hub',   'Banjara Hills',   450, 17.4156, 78.4347),
    ('Ameerpet Hub',        'Ameerpet',        500, 17.4375, 78.4482),
    ('Secunderabad Hub',    'Secunderabad',    550, 17.4399, 78.4983),
    ('Charminar Hub',       'Old City',        450, 17.3616, 78.4747),
    ('Uppal Hub',           'Uppal',           500, 17.3984, 78.5583),
    ('LB Nagar Hub',        'LB Nagar',        500, 17.3457, 78.5522)
) AS v(name, area_name, capacity, lat, lon)
WHERE NOT EXISTS (
    SELECT 1 FROM warehouses w WHERE w.area_name = v.area_name
);

-- Seed opening inventory SKUs for every Hyderabad hub
INSERT INTO inventory_skus (name, category, weight_kg, stock_level, warehouse_id)
SELECT s.name, s.category, s.weight_kg, s.stock_level, w.warehouse_id
FROM warehouses w
CROSS JOIN (VALUES
    ('Fresh Produce Crate',   'Groceries',   4.50, 45),
    ('Dairy Essentials Pack', 'Dairy',       3.20, 38),
    ('Mineral Water 12-Pack', 'Beverages',  12.00, 26),
    ('Industrial Router AX',  'Electronics', 2.50, 20),
    ('Pantry Staples Box',    'Groceries',   6.80, 30)
) AS s(name, category, weight_kg, stock_level)
WHERE w.area_name IN (
    'Gachibowli','Madhapur','Kukatpally','Banjara Hills',
    'Ameerpet','Secunderabad','Charminar','Uppal','LB Nagar'
)
AND NOT EXISTS (
    SELECT 1 FROM inventory_skus i
    WHERE i.warehouse_id = w.warehouse_id AND i.name = s.name
);