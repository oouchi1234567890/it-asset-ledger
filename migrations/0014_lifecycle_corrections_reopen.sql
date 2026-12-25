ALTER TABLE asset_lifecycle_events ADD COLUMN event_type TEXT NOT NULL DEFAULT 'retire' CHECK (event_type IN ('retire','reopen','correction'));
ALTER TABLE asset_lifecycle_events ADD COLUMN previous_status TEXT;
ALTER TABLE asset_lifecycle_events ADD COLUMN next_status TEXT;
ALTER TABLE asset_lifecycle_events ADD COLUMN corrected_event_id TEXT REFERENCES asset_lifecycle_events(id) ON DELETE RESTRICT;

UPDATE asset_lifecycle_events
SET previous_status = CASE WHEN entity_type = 'azure_arc_sql' THEN 'active' ELSE 'active' END,
    next_status = lifecycle_status
WHERE previous_status IS NULL OR next_status IS NULL;

CREATE INDEX idx_asset_lifecycle_correction ON asset_lifecycle_events(corrected_event_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS lifecycle_retire_status_defaults
AFTER INSERT ON asset_lifecycle_events
WHEN NEW.event_type = 'retire' AND (NEW.previous_status IS NULL OR NEW.next_status IS NULL)
BEGIN
  UPDATE asset_lifecycle_events
  SET previous_status = COALESCE(previous_status, 'active'),
      next_status = COALESCE(next_status, lifecycle_status)
  WHERE id = NEW.id;
END;
