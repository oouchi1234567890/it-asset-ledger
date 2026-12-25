PRAGMA foreign_keys = ON;

ALTER TABLE license_holdings ADD COLUMN consumption_mode TEXT NOT NULL DEFAULT 'none'
  CHECK (consumption_mode IN ('none','manual_hardware'));

CREATE TABLE manual_consumption_allocations (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL REFERENCES license_holdings(id) ON DELETE RESTRICT,
  hardware_id TEXT NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  allocated_quantity INTEGER NOT NULL CHECK (allocated_quantity > 0),
  status TEXT NOT NULL CHECK (status IN ('active','released','retired')),
  effective_date TEXT NOT NULL CHECK (effective_date GLOB '????-??-??'),
  ended_date TEXT CHECK (ended_date IS NULL OR ended_date GLOB '????-??-??'),
  end_reason TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  ended_by TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  end_idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK ((status='active' AND ended_date IS NULL AND end_reason IS NULL AND ended_by IS NULL AND end_idempotency_key IS NULL) OR
         (status<>'active' AND ended_date IS NOT NULL AND length(trim(end_reason))>0 AND ended_by IS NOT NULL)),
  CHECK (ended_date IS NULL OR ended_date >= effective_date)
);

CREATE INDEX idx_manual_consumption_license ON manual_consumption_allocations(license_id,status);
CREATE INDEX idx_manual_consumption_hardware ON manual_consumption_allocations(hardware_id,status);
CREATE UNIQUE INDEX idx_manual_consumption_active_target
  ON manual_consumption_allocations(license_id,hardware_id) WHERE status='active';

CREATE TABLE manual_consumption_history (
  id TEXT PRIMARY KEY,
  allocation_id TEXT NOT NULL REFERENCES manual_consumption_allocations(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('allocate','release','retire')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
CREATE INDEX idx_manual_consumption_history ON manual_consumption_history(allocation_id,occurred_at DESC);

CREATE TRIGGER trg_manual_consumption_create_history
AFTER INSERT ON manual_consumption_allocations
WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN
  INSERT INTO manual_consumption_history(id,allocation_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.id,'allocate',json_object('licenseId',NEW.license_id,'hardwareId',NEW.hardware_id,'quantity',NEW.allocated_quantity,'status',NEW.status,'effectiveDate',NEW.effective_date,'version',NEW.version),NEW.created_by,NEW.created_at);
END;

CREATE TRIGGER trg_manual_consumption_end_history
AFTER UPDATE OF status ON manual_consumption_allocations
WHEN OLD.status='active' AND NEW.status<>'active' AND (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN
  INSERT INTO manual_consumption_history(id,allocation_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.id,CASE WHEN NEW.status='retired' THEN 'retire' ELSE 'release' END,json_object('licenseId',NEW.license_id,'hardwareId',NEW.hardware_id,'quantity',NEW.allocated_quantity,'beforeStatus',OLD.status,'afterStatus',NEW.status,'effectiveDate',NEW.effective_date,'endedDate',NEW.ended_date,'endReason',NEW.end_reason,'version',NEW.version),NEW.ended_by,NEW.updated_at);
END;

CREATE TRIGGER trg_revision_manual_consumption_insert
AFTER INSERT ON manual_consumption_allocations
WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;

CREATE TRIGGER trg_revision_manual_consumption_update
AFTER UPDATE ON manual_consumption_allocations
WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;

CREATE TRIGGER trg_manual_consumption_hardware_dispose
AFTER UPDATE OF is_disposed ON servers
WHEN OLD.is_disposed=0 AND NEW.is_disposed=1
BEGIN
  UPDATE manual_consumption_allocations
  SET status='retired',ended_date=NEW.disposed_date,end_reason='hardware_disposed',ended_by=NEW.disposed_by,
      updated_at=NEW.updated_at,version=version+1
  WHERE hardware_id=NEW.id AND status='active';
END;
