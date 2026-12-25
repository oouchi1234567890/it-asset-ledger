PRAGMA foreign_keys = ON;

CREATE TABLE aws_accounts (
  id TEXT PRIMARY KEY, management_code TEXT NOT NULL UNIQUE, display_id TEXT, display_name TEXT NOT NULL,
  owner_organization TEXT NOT NULL, environment TEXT NOT NULL, notes TEXT,
  record_status TEXT NOT NULL CHECK (record_status IN ('active','ended','cancelled')), manager_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0)
);

CREATE TABLE aws_resources (
  id TEXT PRIMARY KEY, management_code TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL REFERENCES aws_accounts(id) ON DELETE RESTRICT,
  service TEXT NOT NULL CHECK (service IN ('ec2','ebs','vpc','storage_gateway','other')), resource_type TEXT NOT NULL,
  resource_name TEXT NOT NULL, provider_resource_id TEXT, arn TEXT, region TEXT, availability_zone TEXT,
  lifecycle_state TEXT NOT NULL, owner_organization TEXT NOT NULL, environment TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '{}', attributes_json TEXT NOT NULL DEFAULT '{}', vcpu_count INTEGER CHECK (vcpu_count IS NULL OR vcpu_count > 0),
  start_date TEXT CHECK (start_date IS NULL OR start_date GLOB '????-??-??'), retirement_date TEXT CHECK (retirement_date IS NULL OR retirement_date GLOB '????-??-??'),
  verified_date TEXT CHECK (verified_date IS NULL OR verified_date GLOB '????-??-??'), verification_status TEXT NOT NULL CHECK (verification_status IN ('needs_review','confirmed')),
  evidence_reference TEXT, notes TEXT, record_status TEXT NOT NULL CHECK (record_status IN ('active','ended','cancelled')), manager_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK (retirement_date IS NULL OR start_date IS NULL OR retirement_date >= start_date)
);
CREATE INDEX idx_aws_resources_account ON aws_resources(account_id, service, resource_type);
CREATE INDEX idx_aws_resources_region ON aws_resources(region, availability_zone);

CREATE TABLE aws_resource_relations (
  id TEXT PRIMARY KEY, from_resource_id TEXT NOT NULL REFERENCES aws_resources(id) ON DELETE RESTRICT,
  to_resource_id TEXT NOT NULL REFERENCES aws_resources(id) ON DELETE RESTRICT, relation_type TEXT NOT NULL,
  notes TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE,
  UNIQUE(from_resource_id, to_resource_id, relation_type), CHECK (from_resource_id <> to_resource_id)
);

CREATE TABLE aws_commitments (
  id TEXT PRIMARY KEY, management_code TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL REFERENCES aws_accounts(id) ON DELETE RESTRICT,
  commitment_type TEXT NOT NULL CHECK (commitment_type IN ('on_demand','reserved_instance','savings_plan','capacity_reservation','other')),
  display_name TEXT NOT NULL, quantity TEXT, quantity_unit TEXT, region TEXT, availability_zone TEXT, operating_system TEXT, tenancy TEXT,
  offering_class TEXT, payment_option TEXT, savings_plan_kind TEXT, instance_family TEXT, hourly_commitment_usd TEXT,
  term_years INTEGER CHECK (term_years IS NULL OR term_years IN (1,3)),
  start_date TEXT CHECK (start_date IS NULL OR start_date GLOB '????-??-??'), end_date TEXT CHECK (end_date IS NULL OR end_date GLOB '????-??-??'),
  review_date TEXT CHECK (review_date IS NULL OR review_date GLOB '????-??-??'), evidence_reference TEXT,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('needs_review','confirmed')), notes TEXT,
  record_status TEXT NOT NULL CHECK (record_status IN ('active','ended','cancelled')), manager_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date), CHECK (commitment_type <> 'on_demand' OR end_date IS NULL)
);
CREATE INDEX idx_aws_commitments_account ON aws_commitments(account_id, commitment_type);
CREATE INDEX idx_aws_commitments_end ON aws_commitments(end_date);

CREATE TABLE aws_commitment_resource_links (
  id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL REFERENCES aws_commitments(id) ON DELETE RESTRICT,
  resource_id TEXT NOT NULL REFERENCES aws_resources(id) ON DELETE RESTRICT,
  link_status TEXT NOT NULL CHECK (link_status IN ('candidate','confirmed','excluded')), notes TEXT,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, UNIQUE(commitment_id, resource_id)
);

CREATE TABLE aws_price_lines (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES aws_accounts(id) ON DELETE RESTRICT,
  resource_id TEXT REFERENCES aws_resources(id) ON DELETE RESTRICT, commitment_id TEXT REFERENCES aws_commitments(id) ON DELETE RESTRICT,
  description TEXT NOT NULL, quantity TEXT, unit TEXT, unit_price TEXT, currency TEXT, price_url TEXT,
  verified_date TEXT CHECK (verified_date IS NULL OR verified_date GLOB '????-??-??'), period_label TEXT, notes TEXT,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE,
  CHECK (resource_id IS NOT NULL OR commitment_id IS NOT NULL)
);

CREATE TABLE aws_resource_change_history (
  id TEXT PRIMARY KEY, resource_id TEXT NOT NULL REFERENCES aws_resources(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('create','update','status_change','link')), snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL, occurred_at TEXT NOT NULL
);
CREATE TABLE aws_commitment_change_history (
  id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL REFERENCES aws_commitments(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('create','update','status_change','link')), snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL, occurred_at TEXT NOT NULL
);

CREATE TRIGGER trg_revision_aws_account_insert AFTER INSERT ON aws_accounts WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_account_update AFTER UPDATE ON aws_accounts WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_resource_insert AFTER INSERT ON aws_resources WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_resource_update AFTER UPDATE ON aws_resources WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_relation_insert AFTER INSERT ON aws_resource_relations WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_commitment_insert AFTER INSERT ON aws_commitments WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_commitment_update AFTER UPDATE ON aws_commitments WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_commitment_link_insert AFTER INSERT ON aws_commitment_resource_links WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_aws_price_insert AFTER INSERT ON aws_price_lines WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
