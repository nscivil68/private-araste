-- 0001_init: MySQL-compatible identity, booking, billing and platform tables.
CREATE TABLE IF NOT EXISTS identity_users (
  id VARCHAR(191) PRIMARY KEY,
  mobile VARCHAR(15) NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  gender VARCHAR(16) NULL,
  city_id INT NULL,
  roles JSON NOT NULL,
  profile_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(16) NOT NULL DEFAULT 'active',
  points_balance INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  data JSON NOT NULL,
  INDEX users_status_idx (status)
);

CREATE TABLE IF NOT EXISTS identity_user_security (
  user_id VARCHAR(191) PRIMARY KEY,
  totp_secret_enc TEXT NULL,
  totp_enabled_at DATETIME(3) NULL,
  totp_last_step BIGINT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE IF NOT EXISTS booking_bookings (
  id VARCHAR(191) PRIMARY KEY,
  customer_id VARCHAR(191) NOT NULL,
  provider_id VARCHAR(191) NOT NULL,
  staff_id VARCHAR(191) NULL,
  resource_id VARCHAR(191) NOT NULL,
  service_id VARCHAR(191) NOT NULL,
  starts_at DATETIME(3) NOT NULL,
  ends_at DATETIME(3) NOT NULL,
  status VARCHAR(16) NOT NULL,
  idempotency_key VARCHAR(191) NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  data JSON NOT NULL,
  UNIQUE KEY bookings_idem (customer_id, idempotency_key),
  INDEX bookings_provider_idx (provider_id, starts_at),
  INDEX bookings_customer_idx (customer_id, starts_at),
  INDEX bookings_status_idx (status, created_at),
  INDEX bookings_resource_time_idx (resource_id, starts_at, ends_at, status)
);

CREATE TABLE IF NOT EXISTS billing_payments (
  id VARCHAR(191) PRIMARY KEY,
  purpose VARCHAR(32) NOT NULL,
  user_id VARCHAR(191) NOT NULL,
  amount BIGINT NOT NULL,
  gateway VARCHAR(64) NOT NULL,
  authority VARCHAR(191) NULL,
  gateway_ref VARCHAR(191) NULL,
  status VARCHAR(16) NOT NULL,
  payload JSON NOT NULL,
  created_at DATETIME(3) NOT NULL,
  paid_at DATETIME(3) NULL,
  data JSON NOT NULL,
  UNIQUE KEY payments_gateway_authority (gateway, authority),
  INDEX payments_user_idx (user_id, created_at)
);

CREATE TABLE IF NOT EXISTS platform_audit_logs (
  seq BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id VARCHAR(191) NOT NULL UNIQUE,
  actor_id VARCHAR(191) NULL,
  actor_role VARCHAR(64) NULL,
  action VARCHAR(191) NOT NULL,
  target_type VARCHAR(191) NULL,
  target_id VARCHAR(191) NULL,
  meta JSON NOT NULL,
  request_id VARCHAR(191) NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX audit_actor_idx (actor_id, created_at),
  INDEX audit_target_idx (target_type, target_id)
);

CREATE TABLE IF NOT EXISTS platform_outbox (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  topic VARCHAR(191) NOT NULL,
  payload JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  processed_at DATETIME(3) NULL,
  INDEX outbox_pending_idx (processed_at, id)
);
