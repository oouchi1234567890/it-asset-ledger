PRAGMA foreign_keys = ON;

ALTER TABLE license_holdings ADD COLUMN last_changed_by TEXT NOT NULL DEFAULT 'migration';

ALTER TABLE servers ADD COLUMN idempotency_key TEXT;
ALTER TABLE servers ADD COLUMN record_status TEXT NOT NULL DEFAULT 'active'
  CHECK (record_status IN ('active', 'ended', 'cancelled'));
CREATE UNIQUE INDEX IF NOT EXISTS idx_servers_idempotency ON servers(idempotency_key) WHERE idempotency_key IS NOT NULL;

ALTER TABLE allocations ADD COLUMN idempotency_key TEXT;
ALTER TABLE allocations ADD COLUMN released_at TEXT;
ALTER TABLE allocations ADD COLUMN created_by TEXT NOT NULL DEFAULT 'migration';
ALTER TABLE allocations ADD COLUMN released_by TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_allocations_idempotency ON allocations(idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS server_change_history (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('create', 'update', 'status_change')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_server_history_server ON server_change_history(server_id, occurred_at DESC);

CREATE TRIGGER IF NOT EXISTS trg_license_update_history
AFTER UPDATE ON license_holdings
BEGIN
  INSERT INTO license_change_history (id, license_id, operation, changed_fields_json, actor_name, occurred_at)
  VALUES (
    lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
    NEW.id,
    CASE WHEN OLD.verification_status <> NEW.verification_status OR OLD.record_status <> NEW.record_status THEN 'status_change' ELSE 'update' END,
    json_object(
      'beforeVersion', OLD.version, 'afterVersion', NEW.version,
      'beforeVerificationStatus', OLD.verification_status, 'afterVerificationStatus', NEW.verification_status,
      'beforeRecordStatus', OLD.record_status, 'afterRecordStatus', NEW.record_status,
      'beforeCalculatedLicenses', OLD.calculated_licenses, 'afterCalculatedLicenses', NEW.calculated_licenses
    ),
    NEW.last_changed_by,
    NEW.updated_at
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_allocation_create_history
AFTER INSERT ON allocations
BEGIN
  INSERT INTO allocation_history (id, allocation_id, operation, snapshot_json, actor_name, occurred_at)
  VALUES (
    lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
    NEW.id, 'allocate',
    json_object('serverId', NEW.server_id, 'licenseId', NEW.license_id, 'quantity', NEW.allocated_quantity, 'status', NEW.status, 'version', NEW.version),
    NEW.created_by, NEW.created_at
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_allocation_release_history
AFTER UPDATE OF status ON allocations
WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO allocation_history (id, allocation_id, operation, snapshot_json, actor_name, occurred_at)
  VALUES (
    lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))),
    NEW.id,
    CASE WHEN NEW.status = 'released' THEN 'release' WHEN NEW.status = 'expired' THEN 'expire' ELSE 'update' END,
    json_object('serverId', NEW.server_id, 'licenseId', NEW.license_id, 'quantity', NEW.allocated_quantity, 'beforeStatus', OLD.status, 'afterStatus', NEW.status, 'version', NEW.version),
    COALESCE(NEW.released_by, NEW.created_by), NEW.updated_at
  );
END;
