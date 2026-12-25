PRAGMA foreign_keys = ON;

CREATE TABLE asset_lifecycle_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('license','hardware','aws_account','aws_resource','aws_commitment','azure_arc_sql')),
  entity_id TEXT NOT NULL,
  lifecycle_status TEXT NOT NULL CHECK (lifecycle_status IN ('ended','cancelled','disposed','inactive')),
  effective_date TEXT NOT NULL CHECK (effective_date GLOB '????-??-??'),
  reason TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_asset_lifecycle_entity ON asset_lifecycle_events(entity_type,entity_id,created_at DESC);
CREATE TRIGGER trg_revision_asset_lifecycle_insert AFTER INSERT ON asset_lifecycle_events WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;

