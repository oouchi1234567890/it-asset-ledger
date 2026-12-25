PRAGMA foreign_keys = ON;

CREATE TABLE license_cost_terms (
  id TEXT PRIMARY KEY,
  management_code TEXT NOT NULL UNIQUE,
  manufacturer TEXT NOT NULL,
  product_name TEXT NOT NULL,
  product_version TEXT,
  edition_plan TEXT,
  owner_organization TEXT NOT NULL,
  allowed_environment TEXT,
  calculation_unit TEXT NOT NULL CHECK(calculation_unit IN ('core','user','device','server','other')),
  currency TEXT NOT NULL CHECK(currency='JPY'),
  price_unit TEXT NOT NULL CHECK(price_unit IN ('entitlement','pack')),
  pack_size INTEGER CHECK(pack_size IS NULL OR pack_size>0),
  minimum_purchase_quantity INTEGER CHECK(minimum_purchase_quantity IS NULL OR minimum_purchase_quantity>0),
  initial_price_ex_tax INTEGER CHECK(initial_price_ex_tax IS NULL OR initial_price_ex_tax>=0),
  recurring_price_ex_tax INTEGER CHECK(recurring_price_ex_tax IS NULL OR recurring_price_ex_tax>=0),
  recurring_period TEXT NOT NULL CHECK(recurring_period IN ('none','monthly','annual')),
  tax_rate_bps INTEGER CHECK(tax_rate_bps IS NULL OR (tax_rate_bps>=0 AND tax_rate_bps<=10000)),
  valid_from TEXT NOT NULL CHECK(valid_from GLOB '????-??-??'),
  valid_to TEXT NOT NULL CHECK(valid_to GLOB '????-??-??'),
  source_type TEXT NOT NULL CHECK(source_type IN ('actual_contract','quote','assumption','demo')),
  evidence_reference TEXT,
  verification_status TEXT NOT NULL CHECK(verification_status IN ('needs_review','confirmed')),
  notes TEXT,
  manager_name TEXT NOT NULL,
  record_status TEXT NOT NULL CHECK(record_status IN ('active','ended','cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
  CHECK(valid_to>=valid_from),
  CHECK((price_unit='entitlement' AND pack_size IS NULL) OR (price_unit='pack' AND pack_size IS NOT NULL)),
  CHECK(verification_status<>'confirmed' OR (evidence_reference IS NOT NULL AND length(trim(evidence_reference))>0 AND tax_rate_bps IS NOT NULL AND (initial_price_ex_tax IS NOT NULL OR recurring_price_ex_tax IS NOT NULL)))
);

CREATE TABLE license_contract_constraints (
  id TEXT PRIMARY KEY,
  cost_term_id TEXT NOT NULL UNIQUE REFERENCES license_cost_terms(id) ON DELETE RESTRICT,
  reduction_timing TEXT NOT NULL CHECK(reduction_timing IN ('immediate','fixed_date','renewal','not_allowed','unknown')),
  earliest_reduction_date TEXT CHECK(earliest_reduction_date IS NULL OR earliest_reduction_date GLOB '????-??-??'),
  cancellation_deadline TEXT CHECK(cancellation_deadline IS NULL OR cancellation_deadline GLOB '????-??-??'),
  minimum_retained_quantity INTEGER CHECK(minimum_retained_quantity IS NULL OR minimum_retained_quantity>=0),
  complex_pricing INTEGER NOT NULL DEFAULT 0 CHECK(complex_pricing IN (0,1)),
  prepaid_through_date TEXT CHECK(prepaid_through_date IS NULL OR prepaid_through_date GLOB '????-??-??'),
  early_termination_fee_ex_tax INTEGER CHECK(early_termination_fee_ex_tax IS NULL OR early_termination_fee_ex_tax>=0),
  verification_status TEXT NOT NULL CHECK(verification_status IN ('needs_review','confirmed')),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version>0)
);

CREATE TABLE license_payment_events (
  id TEXT PRIMARY KEY,
  cost_term_id TEXT NOT NULL REFERENCES license_cost_terms(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK(event_type IN ('prepaid','scheduled')),
  payment_date TEXT NOT NULL CHECK(payment_date GLOB '????-??-??'),
  coverage_start TEXT CHECK(coverage_start IS NULL OR coverage_start GLOB '????-??-??'),
  coverage_end TEXT CHECK(coverage_end IS NULL OR coverage_end GLOB '????-??-??'),
  amount_ex_tax INTEGER NOT NULL CHECK(amount_ex_tax>=0),
  tax_rate_bps INTEGER CHECK(tax_rate_bps IS NULL OR (tax_rate_bps>=0 AND tax_rate_bps<=10000)),
  evidence_reference TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  CHECK(coverage_end IS NULL OR coverage_start IS NULL OR coverage_end>=coverage_start)
);

CREATE TABLE license_cost_history (
  id TEXT PRIMARY KEY,
  cost_term_id TEXT NOT NULL REFERENCES license_cost_terms(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK(operation IN ('create','update','payment_add')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX idx_license_cost_pool ON license_cost_terms(manufacturer,product_name,edition_plan,owner_organization,calculation_unit,valid_from,valid_to);
CREATE INDEX idx_license_payment_term ON license_payment_events(cost_term_id,payment_date);
CREATE INDEX idx_license_cost_history_term ON license_cost_history(cost_term_id,occurred_at);

CREATE TRIGGER license_cost_revision_insert AFTER INSERT ON license_cost_terms BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER license_cost_revision_update AFTER UPDATE ON license_cost_terms BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER license_constraint_revision_insert AFTER INSERT ON license_contract_constraints BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER license_constraint_revision_update AFTER UPDATE ON license_contract_constraints BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER license_payment_revision_insert AFTER INSERT ON license_payment_events BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
