PRAGMA foreign_keys = ON;

CREATE TABLE license_reuse_assessments (
  id TEXT PRIMARY KEY,
  management_code TEXT NOT NULL UNIQUE,
  license_id TEXT NOT NULL UNIQUE REFERENCES license_holdings(id) ON DELETE RESTRICT,
  assessed_quantity INTEGER NOT NULL CHECK(assessed_quantity > 0),
  decision TEXT NOT NULL CHECK(decision IN ('allowed','prohibited','conditional','unknown')),
  destination_scope TEXT NOT NULL DEFAULT 'same_pool' CHECK(destination_scope='same_pool'),
  release_requirement TEXT NOT NULL CHECK(release_requirement IN ('release_required','concurrent_allowed','concurrent_limited','unknown')),
  concurrent_limit INTEGER CHECK(concurrent_limit IS NULL OR concurrent_limit > 0),
  waiting_period_days INTEGER CHECK(waiting_period_days IS NULL OR waiting_period_days >= 0),
  earliest_reuse_date TEXT CHECK(earliest_reuse_date IS NULL OR earliest_reuse_date GLOB '????-??-??'),
  evidence_reference TEXT,
  evidence_valid_from TEXT CHECK(evidence_valid_from IS NULL OR evidence_valid_from GLOB '????-??-??'),
  evidence_valid_to TEXT CHECK(evidence_valid_to IS NULL OR evidence_valid_to GLOB '????-??-??'),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('needs_review','confirmed')),
  notes TEXT,
  manager_name TEXT NOT NULL,
  record_status TEXT NOT NULL CHECK(record_status IN ('active','ended','cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
  CHECK(evidence_valid_to IS NULL OR evidence_valid_from IS NULL OR evidence_valid_to >= evidence_valid_from),
  CHECK((release_requirement='concurrent_limited' AND concurrent_limit IS NOT NULL) OR (release_requirement<>'concurrent_limited' AND concurrent_limit IS NULL)),
  CHECK(verification_status<>'confirmed' OR (
    decision<>'unknown' AND evidence_reference IS NOT NULL AND length(trim(evidence_reference))>0
    AND evidence_valid_from IS NOT NULL AND evidence_valid_to IS NOT NULL
    AND (decision='prohibited' OR (release_requirement<>'unknown' AND waiting_period_days IS NOT NULL))
    AND (waiting_period_days IS NULL OR waiting_period_days=0 OR earliest_reuse_date IS NOT NULL)
    AND (decision<>'conditional' OR (notes IS NOT NULL AND length(trim(notes))>0))
  ))
);

CREATE TABLE license_reuse_assessment_history (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES license_reuse_assessments(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK(operation IN ('create','update')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX idx_reuse_assessment_status ON license_reuse_assessments(record_status,verification_status,evidence_valid_from,evidence_valid_to);
CREATE INDEX idx_reuse_assessment_history ON license_reuse_assessment_history(assessment_id,occurred_at DESC);

CREATE TRIGGER trg_reuse_assessment_no_delete
BEFORE DELETE ON license_reuse_assessments
BEGIN SELECT RAISE(ABORT,'REUSE_ASSESSMENT_DELETE_FORBIDDEN'); END;

CREATE TRIGGER trg_reuse_assessment_history_no_delete
BEFORE DELETE ON license_reuse_assessment_history
BEGIN SELECT RAISE(ABORT,'REUSE_ASSESSMENT_HISTORY_IMMUTABLE'); END;

CREATE TRIGGER trg_reuse_assessment_revision_insert AFTER INSERT ON license_reuse_assessments
BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;

CREATE TRIGGER trg_reuse_assessment_revision_update AFTER UPDATE ON license_reuse_assessments
BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
