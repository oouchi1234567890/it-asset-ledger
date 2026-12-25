PRAGMA foreign_keys = ON;

-- Operational status is deliberately separate from the generic ledger lifecycle.
-- A returned PC remains in the ledger and none of its license relations are released.
ALTER TABLE servers ADD COLUMN usage_status TEXT NOT NULL DEFAULT 'in_use'
  CHECK (usage_status IN ('in_use','returned','disposed'));
ALTER TABLE servers ADD COLUMN status_effective_date TEXT
  CHECK (status_effective_date IS NULL OR status_effective_date GLOB '????-??-??');
ALTER TABLE servers ADD COLUMN status_reason TEXT;
ALTER TABLE servers ADD COLUMN status_changed_by TEXT;

UPDATE servers
SET usage_status = CASE WHEN is_disposed=1 THEN 'disposed' ELSE 'in_use' END,
    status_effective_date = CASE WHEN is_disposed=1 THEN disposed_date ELSE NULL END,
    status_reason = CASE WHEN is_disposed=1 THEN disposal_reason ELSE NULL END,
    status_changed_by = CASE WHEN is_disposed=1 THEN disposed_by ELSE NULL END;

CREATE INDEX idx_servers_usage_status ON servers(hardware_kind,usage_status,asset_code);

CREATE TRIGGER trg_servers_usage_status_insert
BEFORE INSERT ON servers WHEN
  (NEW.usage_status='disposed' AND NEW.is_disposed<>1) OR
  (NEW.usage_status<>'disposed' AND NEW.is_disposed<>0) OR
  (NEW.usage_status='returned' AND NEW.hardware_kind<>'pc') OR
  (NEW.usage_status<>'in_use' AND (NEW.status_effective_date IS NULL OR length(trim(NEW.status_reason))=0 OR length(trim(NEW.status_changed_by))=0))
BEGIN SELECT RAISE(ABORT,'hardware_usage_status_inconsistent'); END;

CREATE TRIGGER trg_servers_usage_status_update
BEFORE UPDATE ON servers WHEN
  (NEW.usage_status='disposed' AND NEW.is_disposed<>1) OR
  (NEW.usage_status<>'disposed' AND NEW.is_disposed<>0) OR
  (NEW.usage_status='returned' AND NEW.hardware_kind<>'pc') OR
  (NEW.usage_status<>'in_use' AND (NEW.status_effective_date IS NULL OR length(trim(NEW.status_reason))=0 OR length(trim(NEW.status_changed_by))=0))
BEGIN SELECT RAISE(ABORT,'hardware_usage_status_inconsistent'); END;

DROP TRIGGER trg_hardware_update_history;
CREATE TRIGGER trg_hardware_update_history AFTER UPDATE ON servers
BEGIN
  INSERT INTO hardware_change_history(id,hardware_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(
    lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),
    NEW.id,
    CASE WHEN OLD.is_disposed=0 AND NEW.is_disposed=1 THEN 'dispose' ELSE 'update' END,
    json_object(
      'assetCode',NEW.asset_code,'hardwareKind',NEW.hardware_kind,'displayName',NEW.server_name,
      'beforeVersion',OLD.version,'afterVersion',NEW.version,
      'beforeDisposed',OLD.is_disposed,'afterDisposed',NEW.is_disposed,
      'beforeUsageStatus',OLD.usage_status,'afterUsageStatus',NEW.usage_status,
      'statusEffectiveDate',NEW.status_effective_date,'statusReason',NEW.status_reason,
      'disposedDate',NEW.disposed_date,'disposalReason',NEW.disposal_reason
    ),
    NEW.last_changed_by,
    NEW.updated_at
  );
END;
