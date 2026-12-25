PRAGMA foreign_keys = ON;

ALTER TABLE servers ADD COLUMN asset_code TEXT;
ALTER TABLE servers ADD COLUMN hardware_kind TEXT NOT NULL DEFAULT 'server'
  CHECK (hardware_kind IN ('server','pc'));
ALTER TABLE servers ADD COLUMN is_disposed INTEGER NOT NULL DEFAULT 0
  CHECK (is_disposed IN (0,1));
ALTER TABLE servers ADD COLUMN disposed_date TEXT
  CHECK (disposed_date IS NULL OR disposed_date GLOB '????-??-??');
ALTER TABLE servers ADD COLUMN disposal_reason TEXT;
ALTER TABLE servers ADD COLUMN disposed_by TEXT;
ALTER TABLE servers ADD COLUMN last_changed_by TEXT NOT NULL DEFAULT 'migration';

UPDATE servers SET asset_code = management_code WHERE asset_code IS NULL;
CREATE UNIQUE INDEX idx_servers_asset_code ON servers(asset_code);
CREATE INDEX idx_servers_hardware_lifecycle ON servers(hardware_kind,is_disposed,record_status);

CREATE TRIGGER trg_servers_asset_code_required_insert
BEFORE INSERT ON servers WHEN NEW.asset_code IS NULL OR length(trim(NEW.asset_code))=0
BEGIN SELECT RAISE(ABORT,'asset_code_required'); END;
CREATE TRIGGER trg_servers_asset_code_required_update
BEFORE UPDATE OF asset_code ON servers WHEN NEW.asset_code IS NULL OR length(trim(NEW.asset_code))=0
BEGIN SELECT RAISE(ABORT,'asset_code_required'); END;
CREATE TRIGGER trg_servers_disposal_consistency_insert
BEFORE INSERT ON servers WHEN (NEW.is_disposed=1 AND (NEW.disposed_date IS NULL OR length(trim(NEW.disposal_reason))=0 OR NEW.record_status<>'ended')) OR (NEW.is_disposed=0 AND (NEW.disposed_date IS NOT NULL OR NEW.disposal_reason IS NOT NULL OR NEW.disposed_by IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'hardware_disposal_inconsistent'); END;
CREATE TRIGGER trg_servers_disposal_consistency_update
BEFORE UPDATE ON servers WHEN (NEW.is_disposed=1 AND (NEW.disposed_date IS NULL OR length(trim(NEW.disposal_reason))=0 OR NEW.record_status<>'ended')) OR (NEW.is_disposed=0 AND (NEW.disposed_date IS NOT NULL OR NEW.disposal_reason IS NOT NULL OR NEW.disposed_by IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'hardware_disposal_inconsistent'); END;

CREATE TABLE hardware_license_links (
  id TEXT PRIMARY KEY,
  hardware_id TEXT NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  license_id TEXT NOT NULL REFERENCES license_holdings(id) ON DELETE RESTRICT,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('reference','consumption')),
  allocated_quantity INTEGER CHECK (allocated_quantity IS NULL OR allocated_quantity > 0),
  acquisition_type TEXT NOT NULL CHECK (acquisition_type IN ('oem','preinstalled','dsp','retail','volume','subscription','other','unknown')),
  transfer_condition TEXT NOT NULL CHECK (transfer_condition IN ('prohibited','conditional','allowed','unknown')),
  status TEXT NOT NULL CHECK (status IN ('active','retired','released')),
  notes TEXT,
  retirement_reason TEXT,
  retired_at TEXT,
  created_by TEXT NOT NULL,
  released_by TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK ((relation_type='reference' AND allocated_quantity IS NULL) OR (relation_type='consumption' AND allocated_quantity IS NOT NULL))
);
CREATE INDEX idx_hardware_license_links_hardware ON hardware_license_links(hardware_id,status);
CREATE INDEX idx_hardware_license_links_license ON hardware_license_links(license_id,status);

CREATE TABLE hardware_change_history (
  id TEXT PRIMARY KEY,
  hardware_id TEXT NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('create','update','dispose')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
CREATE INDEX idx_hardware_history_hardware ON hardware_change_history(hardware_id,occurred_at DESC);

CREATE TABLE hardware_license_link_history (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL REFERENCES hardware_license_links(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('create','update','retire','release')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
CREATE INDEX idx_hardware_link_history_link ON hardware_license_link_history(link_id,occurred_at DESC);

CREATE TRIGGER trg_hardware_update_history AFTER UPDATE ON servers
BEGIN
  INSERT INTO hardware_change_history(id,hardware_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.id,CASE WHEN OLD.is_disposed=0 AND NEW.is_disposed=1 THEN 'dispose' ELSE 'update' END,json_object('assetCode',NEW.asset_code,'hardwareKind',NEW.hardware_kind,'displayName',NEW.server_name,'beforeVersion',OLD.version,'afterVersion',NEW.version,'beforeDisposed',OLD.is_disposed,'afterDisposed',NEW.is_disposed,'disposedDate',NEW.disposed_date,'disposalReason',NEW.disposal_reason),NEW.last_changed_by,NEW.updated_at);
END;
CREATE TRIGGER trg_hardware_link_create_history AFTER INSERT ON hardware_license_links
BEGIN
  INSERT INTO hardware_license_link_history(id,link_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.id,'create',json_object('hardwareId',NEW.hardware_id,'licenseId',NEW.license_id,'relationType',NEW.relation_type,'quantity',NEW.allocated_quantity,'acquisitionType',NEW.acquisition_type,'transferCondition',NEW.transfer_condition,'status',NEW.status),NEW.created_by,NEW.created_at);
END;
CREATE TRIGGER trg_hardware_link_update_history AFTER UPDATE ON hardware_license_links
BEGIN
  INSERT INTO hardware_license_link_history(id,link_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.id,CASE WHEN NEW.status='retired' AND OLD.status<>'retired' THEN 'retire' WHEN NEW.status='released' AND OLD.status<>'released' THEN 'release' ELSE 'update' END,json_object('beforeStatus',OLD.status,'afterStatus',NEW.status,'quantity',NEW.allocated_quantity,'retirementReason',NEW.retirement_reason,'version',NEW.version),COALESCE(NEW.released_by,NEW.created_by),NEW.updated_at);
END;

CREATE TRIGGER trg_revision_hardware_link_insert AFTER INSERT ON hardware_license_links WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_hardware_link_update AFTER UPDATE ON hardware_license_links WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;

