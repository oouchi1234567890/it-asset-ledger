PRAGMA foreign_keys = OFF;

ALTER TABLE asset_lifecycle_events RENAME TO asset_lifecycle_events_before_oci;

CREATE TABLE asset_lifecycle_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('license','hardware','aws_account','aws_resource','aws_commitment','azure_arc_sql','oracle_cloud_subscription')),
  entity_id TEXT NOT NULL,
  lifecycle_status TEXT NOT NULL CHECK (lifecycle_status IN ('ended','cancelled','disposed','inactive')),
  effective_date TEXT NOT NULL CHECK (effective_date GLOB '????-??-??'),
  reason TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'retire' CHECK (event_type IN ('retire','reopen','correction')),
  previous_status TEXT,
  next_status TEXT,
  corrected_event_id TEXT REFERENCES asset_lifecycle_events(id) ON DELETE RESTRICT
);

INSERT INTO asset_lifecycle_events (
  id,entity_type,entity_id,lifecycle_status,effective_date,reason,actor_name,idempotency_key,created_at,
  event_type,previous_status,next_status,corrected_event_id
)
SELECT
  id,entity_type,entity_id,lifecycle_status,effective_date,reason,actor_name,idempotency_key,created_at,
  event_type,previous_status,next_status,corrected_event_id
FROM asset_lifecycle_events_before_oci;

DROP TABLE asset_lifecycle_events_before_oci;

CREATE INDEX idx_asset_lifecycle_entity ON asset_lifecycle_events(entity_type,entity_id,created_at DESC);
CREATE INDEX idx_asset_lifecycle_correction ON asset_lifecycle_events(corrected_event_id,created_at DESC);

CREATE TRIGGER trg_revision_asset_lifecycle_insert
AFTER INSERT ON asset_lifecycle_events
WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN
  UPDATE system_state
  SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE id=1;
END;

CREATE TRIGGER lifecycle_retire_status_defaults
AFTER INSERT ON asset_lifecycle_events
WHEN NEW.event_type='retire' AND (NEW.previous_status IS NULL OR NEW.next_status IS NULL)
BEGIN
  UPDATE asset_lifecycle_events
  SET previous_status=COALESCE(previous_status,'active'),
      next_status=COALESCE(next_status,lifecycle_status)
  WHERE id=NEW.id;
END;

PRAGMA foreign_keys = ON;
