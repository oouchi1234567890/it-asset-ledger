PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS system_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data_revision INTEGER NOT NULL CHECK (data_revision > 0),
  restore_mode INTEGER NOT NULL DEFAULT 0 CHECK (restore_mode IN (0, 1)),
  updated_at TEXT NOT NULL
);
INSERT OR IGNORE INTO system_state (id, data_revision, restore_mode, updated_at)
VALUES (1, 1, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

CREATE TABLE IF NOT EXISTS restore_previews (
  id TEXT PRIMARY KEY,
  backup_checksum TEXT NOT NULL,
  backup_json TEXT NOT NULL,
  base_revision INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'applied', 'expired')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_restore_previews_status ON restore_previews(status, expires_at);

CREATE TABLE IF NOT EXISTS pre_restore_backups (
  id TEXT PRIMARY KEY,
  restore_operation_id TEXT NOT NULL UNIQUE,
  backup_checksum TEXT NOT NULL,
  backup_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS restore_operations (
  id TEXT PRIMARY KEY,
  preview_id TEXT NOT NULL UNIQUE REFERENCES restore_previews(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  actor_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('applied')),
  applied_revision INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

DROP TRIGGER IF EXISTS trg_license_update_history;
CREATE TRIGGER trg_license_update_history
AFTER UPDATE ON license_holdings
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN
  INSERT INTO license_change_history (id, license_id, operation, changed_fields_json, actor_name, occurred_at)
  VALUES (
    lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
    NEW.id,
    CASE WHEN OLD.verification_status <> NEW.verification_status OR OLD.record_status <> NEW.record_status THEN 'status_change' ELSE 'update' END,
    json_object('beforeVersion', OLD.version, 'afterVersion', NEW.version, 'beforeVerificationStatus', OLD.verification_status, 'afterVerificationStatus', NEW.verification_status, 'beforeRecordStatus', OLD.record_status, 'afterRecordStatus', NEW.record_status, 'beforeCalculatedLicenses', OLD.calculated_licenses, 'afterCalculatedLicenses', NEW.calculated_licenses),
    NEW.last_changed_by, NEW.updated_at
  );
END;

DROP TRIGGER IF EXISTS trg_allocation_create_history;
CREATE TRIGGER trg_allocation_create_history
AFTER INSERT ON allocations
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN
  INSERT INTO allocation_history (id, allocation_id, operation, snapshot_json, actor_name, occurred_at)
  VALUES (
    lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
    NEW.id, 'allocate', json_object('serverId', NEW.server_id, 'licenseId', NEW.license_id, 'quantity', NEW.allocated_quantity, 'status', NEW.status, 'version', NEW.version), NEW.created_by, NEW.created_at
  );
END;

DROP TRIGGER IF EXISTS trg_allocation_release_history;
CREATE TRIGGER trg_allocation_release_history
AFTER UPDATE OF status ON allocations
WHEN OLD.status <> NEW.status AND (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN
  INSERT INTO allocation_history (id, allocation_id, operation, snapshot_json, actor_name, occurred_at)
  VALUES (
    lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
    NEW.id, CASE WHEN NEW.status = 'released' THEN 'release' WHEN NEW.status = 'expired' THEN 'expire' ELSE 'update' END,
    json_object('serverId', NEW.server_id, 'licenseId', NEW.license_id, 'quantity', NEW.allocated_quantity, 'beforeStatus', OLD.status, 'afterStatus', NEW.status, 'version', NEW.version), COALESCE(NEW.released_by, NEW.created_by), NEW.updated_at
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_revision_license_insert AFTER INSERT ON license_holdings
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_license_update AFTER UPDATE ON license_holdings
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_server_insert AFTER INSERT ON servers
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_server_update AFTER UPDATE ON servers
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_cpu_insert AFTER INSERT ON server_cpu
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_cpu_update AFTER UPDATE ON server_cpu
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_allocation_insert AFTER INSERT ON allocations
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_allocation_update AFTER UPDATE ON allocations
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_revision_import_insert AFTER INSERT ON import_runs
WHEN (SELECT restore_mode FROM system_state WHERE id = 1) = 0
BEGIN UPDATE system_state SET data_revision=data_revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
