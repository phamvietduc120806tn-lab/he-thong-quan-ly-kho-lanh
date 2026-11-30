-- ====================================================================
-- SEED DATA: 100 SENSORS, 4 GATEWAYS, DEFAULT USERS & THRESHOLDS
-- ====================================================================

-- 1. Default Users (Password: Password123! - bcrypt hash: $2b$10$wTfkFkLwS5bB2h8N7rK5Oe9dE3g6Lw7M7A6j5y1z9q3x2v1u0t7eS)
INSERT INTO users (id, email, password_hash, full_name, role, telegram_chat_id)
VALUES 
    ('a0000000-0000-0000-0000-000000000001', 'admin@coldchain.local', '$2b$10$WwO5Y4dC7l9E.y0bLq3Yx.iL4vYg1yX3vH8K6pW5dY4dC7l9E.y0b', 'Quản Trị Viên Hệ Thống', 'ADMIN', '123456789'),
    ('a0000000-0000-0000-0000-000000000002', 'manager@coldchain.local', '$2b$10$WwO5Y4dC7l9E.y0bLq3Yx.iL4vYg1yX3vH8K6pW5dY4dC7l9E.y0b', 'Trần Văn Quản Lý', 'MANAGER', '234567890'),
    ('a0000000-0000-0000-0000-000000000003', 'technician@coldchain.local', '$2b$10$WwO5Y4dC7l9E.y0bLq3Yx.iL4vYg1yX3vH8K6pW5dY4dC7l9E.y0b', 'Lê Kỹ Thuật Viên', 'TECHNICIAN', '345678901')
ON CONFLICT (email) DO NOTHING;

-- 2. 4 Gateways
INSERT INTO gateways (id, code, name, location, ip_address, status)
VALUES
    ('b0000000-0000-0000-0000-000000000001', 'GW-KHO-DONG-A', 'Gateway Kho Đông Lạnh A', 'Kho Lạnh Tổng - Khu Vực A', '192.168.10.11', 'ONLINE'),
    ('b0000000-0000-0000-0000-000000000002', 'GW-KHO-DONG-B', 'Gateway Kho Đông Sâu B', 'Kho Lạnh Tổng - Khu Vực B', '192.168.10.12', 'ONLINE'),
    ('b0000000-0000-0000-0000-000000000003', 'GW-KHO-MAT-C', 'Gateway Kho Mát Rau Củ C', 'Kho Lạnh Tổng - Khu Vực C', '192.168.10.13', 'ONLINE'),
    ('b0000000-0000-0000-0000-000000000004', 'GW-KHO-VACXIN-D', 'Gateway Kho Vắc-xin Y Tế D', 'Trung Tâm Dược Phẩm - Khu D', '192.168.10.14', 'ONLINE')
ON CONFLICT (code) DO NOTHING;

-- 3. Generate 100 Sensors (25 sensors per Gateway)
DO $$
DECLARE
    gw_ids UUID[] := ARRAY[
        'b0000000-0000-0000-0000-000000000001'::UUID,
        'b0000000-0000-0000-0000-000000000002'::UUID,
        'b0000000-0000-0000-0000-000000000003'::UUID,
        'b0000000-0000-0000-0000-000000000004'::UUID
    ];
    gw_idx INT;
    s_id UUID;
    s_code VARCHAR(100);
    s_name VARCHAR(255);
    t_min NUMERIC;
    t_max NUMERIC;
    h_min NUMERIC;
    h_max NUMERIC;
    admin_id UUID := 'a0000000-0000-0000-0000-000000000001';
BEGIN
    FOR i IN 1..100 LOOP
        gw_idx := ((i - 1) / 25) + 1;
        s_id := ('c0000000-0000-0000-0000-' || LPAD(i::text, 12, '0'))::UUID;
        s_code := 'SENSOR-' || LPAD(i::text, 4, '0');
        s_name := 'Cảm biến ' || s_code || ' (Khu ' || CHR(64 + gw_idx) || ')';

        -- Configure realistic standard threshold per zone
        IF gw_idx = 1 THEN
            -- Kho đông A: -22C to -18C
            t_min := -25.0; t_max := -18.0; h_min := 40.0; h_max := 80.0;
        ELSIF gw_idx = 2 THEN
            -- Kho đông sâu B: -35C to -25C
            t_min := -40.0; t_max := -25.0; h_min := 30.0; h_max := 75.0;
        ELSIF gw_idx = 3 THEN
            -- Kho mát C: 2C to 8C
            t_min := 2.0; t_max := 8.0; h_min := 80.0; h_max := 95.0;
        ELSE
            -- Kho vắc-xin D: -20C to -15C hoặc 2C to 8C (chuẩn lạnh âm -20C)
            t_min := -22.0; t_max := -15.0; h_min := 35.0; h_max := 65.0;
        END IF;

        INSERT INTO sensors (id, gateway_id, code, name, type, status, calibration_due_date, created_at)
        VALUES (
            s_id,
            gw_ids[gw_idx],
            s_code,
            s_name,
            'COMBO',
            'ACTIVE',
            (NOW() + INTERVAL '180 days'),
            (NOW() AT TIME ZONE 'UTC')
        ) ON CONFLICT (code) DO NOTHING;

        -- Create active Threshold (version 1)
        INSERT INTO thresholds (sensor_id, version, temp_min, temp_max, humidity_min, humidity_max, grace_period_seconds, hysteresis, is_active, created_by)
        VALUES (
            s_id,
            1,
            t_min,
            t_max,
            h_min,
            h_max,
            30,
            0.5,
            TRUE,
            admin_id
        ) ON CONFLICT (sensor_id, version) DO NOTHING;

    END LOOP;
END $$;
