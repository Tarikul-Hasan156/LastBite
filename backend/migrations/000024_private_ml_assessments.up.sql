-- Additive prototype metadata. Existing rows remain historical, never public.
ALTER TABLE ml_reports
 ADD generation BIGINT UNSIGNED NULL,
 ADD produce VARCHAR(24) NULL,
 ADD image_sha BINARY(32) NULL,
 ADD is_current BOOLEAN NOT NULL DEFAULT FALSE,
 ADD p_rotten DOUBLE NULL,
 ADD raw_confidence DOUBLE NULL,
 ADD notice VARCHAR(160) NULL,
 ADD attempts INT UNSIGNED NOT NULL DEFAULT 0,
 ADD next_attempt_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 ADD lease_until DATETIME(3) NULL,
 ADD work_token VARCHAR(64) NULL,
 ADD UNIQUE KEY uq_ml_generation(post_id,image_id,model_version,generation),
 ADD KEY idx_ml_dispatch(status,is_current,next_attempt_at,lease_until),
 ADD CONSTRAINT chk_ml_probability CHECK(p_rotten IS NULL OR p_rotten BETWEEN 0 AND 1),
 ADD CONSTRAINT chk_ml_raw_confidence CHECK(raw_confidence IS NULL OR raw_confidence BETWEEN 0 AND 1);
