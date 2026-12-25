CREATE TABLE IF NOT EXISTS license_demands (
  id TEXT PRIMARY KEY,
  management_code TEXT NOT NULL UNIQUE,
  demand_name TEXT NOT NULL,
  manufacturer TEXT NOT NULL,
  product_name TEXT NOT NULL,
  product_version TEXT,
  edition_plan TEXT,
  owner_organization TEXT NOT NULL,
  allowed_environment TEXT,
  calculation_unit TEXT NOT NULL CHECK (calculation_unit IN ('core','user','device','server','other')),
  required_quantity INTEGER CHECK (required_quantity IS NULL OR required_quantity >= 0),
  start_date TEXT CHECK (start_date IS NULL OR start_date GLOB '????-??-??'),
  end_date TEXT CHECK (end_date IS NULL OR end_date GLOB '????-??-??'),
  evidence_reference TEXT,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('needs_review','confirmed')),
  notes TEXT,
  manager_name TEXT NOT NULL,
  record_status TEXT NOT NULL CHECK (record_status IN ('active','ended','cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS license_demand_history (
  id TEXT PRIMARY KEY,
  demand_id TEXT NOT NULL REFERENCES license_demands(id),
  operation TEXT NOT NULL CHECK (operation IN ('create','update')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_license_demands_pool ON license_demands(manufacturer,product_name,edition_plan,owner_organization,calculation_unit,start_date,end_date);
CREATE INDEX IF NOT EXISTS idx_license_demand_history_parent ON license_demand_history(demand_id,occurred_at);

CREATE TRIGGER IF NOT EXISTS trg_license_demand_revision_insert AFTER INSERT ON license_demands BEGIN UPDATE system_state SET data_revision=data_revision+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS trg_license_demand_revision_update AFTER UPDATE ON license_demands BEGIN UPDATE system_state SET data_revision=data_revision+1 WHERE id=1; END;
