-- ====================================================================
-- COLD CHAIN MONITORING SYSTEM - DATABASE INITIALIZATION SCHEMA
-- TimescaleDB (PostgreSQL 16)
-- All timestamps are TIMESTAMPTZ (UTC)
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS "timescaledb" CASCADE;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TimescaleDB extension not available, running on standard PostgreSQL.';
END $$;

-- --------------------------------------------------------------------
-- 1. USERS TABLE & ROLES
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('ADMIN', 'MANAGER', 'TECHNICIAN')),
    telegram_chat_id VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

-- --------------------------------------------------------------------
-- 2. GATEWAYS TABLE
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gateways (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    ip_address VARCHAR(45),
    status VARCHAR(50) NOT NULL DEFAULT 'ONLINE' CHECK (status IN ('ONLINE', 'OFFLINE', 'WARNING')),
    last_heartbeat TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

-- --------------------------------------------------------------------
-- 3. SENSORS TABLE
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sensors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    gateway_id UUID REFERENCES gateways(id) ON DELETE SET NULL,
    code VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'COMBO' CHECK (type IN ('TEMPERATURE', 'HUMIDITY', 'COMBO')),
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'LOST_SIGNAL')),
    calibration_due_date TIMESTAMPTZ,
    last_reading_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

-- --------------------------------------------------------------------
-- 4. READINGS HYPERTABLE (TIMESERIES)
-- Composite Primary Key (sensor_id, measured_at) ensures idempotency
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS readings (
    sensor_id UUID NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
    measured_at TIMESTAMPTZ NOT NULL,
    temperature NUMERIC(5, 2) NOT NULL,
    humidity NUMERIC(5, 2) NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    is_backfill BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (sensor_id, measured_at)
);

-- Convert to Hypertable with 1-day chunks if TimescaleDB is present
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'timescaledb') THEN
        PERFORM create_hypertable(
            'readings', 
            'measured_at', 
            chunk_time_interval => INTERVAL '1 day',
            if_not_exists => TRUE
        );
        BEGIN
            EXECUTE 'ALTER TABLE readings SET (timescaledb.compress, timescaledb.compress_segmentby = ''sensor_id'', timescaledb.compress_orderby = ''measured_at DESC'')';
            PERFORM add_compression_policy('readings', INTERVAL '7 days', if_not_exists => TRUE);
            PERFORM add_retention_policy('readings', INTERVAL '730 days', if_not_exists => TRUE);
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Could not enable TimescaleDB compression: %', SQLERRM;
        END;
    ELSE
        RAISE NOTICE 'TimescaleDB not detected: using standard PostgreSQL index for readings.';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Skipping TimescaleDB hypertable setup: %', SQLERRM;
END $$;

CREATE INDEX IF NOT EXISTS idx_readings_measured_at ON readings (sensor_id, measured_at DESC);

-- Index on received_at for audit and latency measurements
CREATE INDEX IF NOT EXISTS idx_readings_received_at ON readings (received_at DESC);

-- --------------------------------------------------------------------
-- 5. THRESHOLDS TABLE (VERSIONED)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS thresholds (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sensor_id UUID NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 1,
    temp_min NUMERIC(5, 2) NOT NULL,
    temp_max NUMERIC(5, 2) NOT NULL,
    humidity_min NUMERIC(5, 2) NOT NULL,
    humidity_max NUMERIC(5, 2) NOT NULL,
    grace_period_seconds INTEGER NOT NULL DEFAULT 0,
    hysteresis NUMERIC(4, 2) NOT NULL DEFAULT 0.5,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    CONSTRAINT uq_sensor_version UNIQUE (sensor_id, version)
);

CREATE INDEX IF NOT EXISTS idx_thresholds_sensor_active ON thresholds (sensor_id, is_active);

-- --------------------------------------------------------------------
-- 6. ALERTS & ACTIONS TABLE
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sensor_id UUID NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
    alert_type VARCHAR(50) NOT NULL CHECK (alert_type IN ('TEMP_HIGH', 'TEMP_LOW', 'HUMIDITY_HIGH', 'HUMIDITY_LOW', 'SIGNAL_LOST')),
    severity VARCHAR(50) NOT NULL DEFAULT 'CRITICAL' CHECK (severity IN ('WARNING', 'CRITICAL')),
    status VARCHAR(50) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    trigger_value NUMERIC(5, 2) NOT NULL,
    threshold_value NUMERIC(5, 2) NOT NULL,
    raised_at TIMESTAMPTZ NOT NULL,
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    is_escalated BOOLEAN NOT NULL DEFAULT FALSE,
    escalated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

CREATE INDEX IF NOT EXISTS idx_alerts_open ON alerts (sensor_id, status) WHERE status = 'OPEN';
CREATE INDEX IF NOT EXISTS idx_alerts_raised_at ON alerts (raised_at DESC);

CREATE TABLE IF NOT EXISTS alert_actions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    alert_id UUID NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL CHECK (action IN ('ACKNOWLEDGE', 'RESOLVE', 'ESCALATE', 'ADD_NOTE')),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

-- --------------------------------------------------------------------
-- 7. NOTIFICATIONS TABLE
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    alert_id UUID NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
    channel VARCHAR(50) NOT NULL CHECK (channel IN ('EMAIL', 'TELEGRAM', 'WEB')),
    recipient VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
    retry_count INTEGER NOT NULL DEFAULT 0,
    dispatched_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    sent_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

CREATE INDEX IF NOT EXISTS idx_notifications_alert_id ON notifications (alert_id);

-- --------------------------------------------------------------------
-- 8. AUDIT LOG TABLE (STRICTLY APPEND-ONLY / INSERT-ONLY)
-- Block UPDATE and DELETE by Trigger & Permissions
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    entity_name VARCHAR(100) NOT NULL,
    entity_id VARCHAR(100) NOT NULL,
    old_values JSONB,
    new_values JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log (entity_name, entity_id);

-- Trigger function to prohibit any UPDATE or DELETE on audit_log
CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'PERMISSION DENIED: audit_log table is strictly INSERT-only. No UPDATE or DELETE allowed.'
        USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_no_update_delete ON audit_log;
CREATE TRIGGER trg_audit_log_no_update_delete
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_log_modification();

-- Revoke UPDATE and DELETE permissions from PUBLIC
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM PUBLIC;


-- --------------------------------------------------------------------
-- 9. OUTBOX EVENTS TABLE (TRANSACTIONAL OUTBOX PATTERN)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS outbox_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_type VARCHAR(100) NOT NULL,
    routing_key VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PUBLISHED', 'FAILED')),
    retry_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_events (status, created_at) WHERE status = 'PENDING';


-- --------------------------------------------------------------------
-- 10. CONTINUOUS AGGREGATES (DAILY & MONTHLY SUMMARY)
-- Timezone boundary: Asia/Ho_Chi_Minh, Storage: UTC
-- Auto-refreshes historical buckets when backfill data arrives
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'timescaledb') THEN
        EXECUTE $cagg$
            CREATE MATERIALIZED VIEW IF NOT EXISTS readings_daily_summary
            WITH (timescaledb.continuous) AS
            SELECT
                sensor_id,
                time_bucket('1 day', measured_at, 'Asia/Ho_Chi_Minh') AS bucket_day,
                MIN(temperature) AS min_temp,
                MAX(temperature) AS max_temp,
                ROUND(AVG(temperature), 2) AS avg_temp,
                MIN(humidity) AS min_hum,
                MAX(humidity) AS max_hum,
                ROUND(AVG(humidity), 2) AS avg_hum,
                COUNT(*) AS sample_count,
                ROUND(GREATEST(0.0, (1.0 - (COUNT(*)::numeric / 2880.0)) * 100.0), 2) AS missing_ratio_pct,
                COUNT(*) FILTER (WHERE temperature > 8.0 OR temperature < -25.0) * 30 AS excursion_seconds
            FROM readings
            GROUP BY sensor_id, bucket_day
            WITH NO DATA;
        $cagg$;

        BEGIN
            PERFORM add_continuous_aggregate_policy(
                'readings_daily_summary',
                start_offset => INTERVAL '30 days',
                end_offset => INTERVAL '1 hour',
                schedule_interval => INTERVAL '1 hour',
                if_not_exists => TRUE
            );
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Could not add continuous aggregate policy: %', SQLERRM;
        END;
    ELSE
        EXECUTE $cagg$
            CREATE MATERIALIZED VIEW IF NOT EXISTS readings_daily_summary AS
            SELECT
                sensor_id,
                date_trunc('day', measured_at AT TIME ZONE 'Asia/Ho_Chi_Minh') AS bucket_day,
                MIN(temperature) AS min_temp,
                MAX(temperature) AS max_temp,
                ROUND(AVG(temperature), 2) AS avg_temp,
                MIN(humidity) AS min_hum,
                MAX(humidity) AS max_hum,
                ROUND(AVG(humidity), 2) AS avg_hum,
                COUNT(*) AS sample_count,
                ROUND(GREATEST(0.0, (1.0 - (COUNT(*)::numeric / 2880.0)) * 100.0), 2) AS missing_ratio_pct,
                COUNT(*) FILTER (WHERE temperature > 8.0 OR temperature < -25.0) * 30 AS excursion_seconds
            FROM readings
            GROUP BY sensor_id, date_trunc('day', measured_at AT TIME ZONE 'Asia/Ho_Chi_Minh')
            WITH NO DATA;
        $cagg$;
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Skipping continuous aggregate view: %', SQLERRM;
END $$;
