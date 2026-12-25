PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS license_holdings (
  id TEXT PRIMARY KEY,
  management_code TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  source_contract_number TEXT,
  manufacturer TEXT NOT NULL,
  product_name TEXT NOT NULL,
  product_version TEXT,
  edition_plan TEXT,
  contract_type TEXT NOT NULL CHECK (contract_type IN ('perpetual', 'subscription', 'unknown')),
  purchase_quantity INTEGER NOT NULL CHECK (purchase_quantity > 0),
  purchase_unit TEXT NOT NULL CHECK (purchase_unit IN ('2core_pack', 'license', 'user', 'device', 'server', 'other')),
  conversion_factor INTEGER CHECK (conversion_factor IS NULL OR conversion_factor > 0),
  calculated_licenses INTEGER CHECK (calculated_licenses IS NULL OR calculated_licenses > 0),
  calculation_unit TEXT NOT NULL CHECK (calculation_unit IN ('core', 'user', 'device', 'server', 'other')),
  vendor TEXT,
  purchase_date TEXT CHECK (purchase_date IS NULL OR purchase_date GLOB '????-??-??'),
  start_date TEXT CHECK (start_date IS NULL OR start_date GLOB '????-??-??'),
  end_date TEXT CHECK (end_date IS NULL OR end_date GLOB '????-??-??'),
  renewal_option TEXT NOT NULL CHECK (renewal_option IN ('yes', 'no', 'unknown', 'not_applicable')),
  next_renewal_date TEXT CHECK (next_renewal_date IS NULL OR next_renewal_date GLOB '????-??-??'),
  cancellation_deadline TEXT CHECK (cancellation_deadline IS NULL OR cancellation_deadline GLOB '????-??-??'),
  owner_organization TEXT NOT NULL,
  allowed_environment TEXT,
  evidence_reference TEXT,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('needs_review', 'confirmed')),
  open_questions TEXT,
  verified_by TEXT,
  verified_at TEXT,
  manager_name TEXT NOT NULL,
  department TEXT NOT NULL,
  record_status TEXT NOT NULL CHECK (record_status IN ('active', 'ended', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK ((conversion_factor IS NULL AND calculated_licenses IS NULL) OR
         (conversion_factor IS NOT NULL AND calculated_licenses = purchase_quantity * conversion_factor)),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
  CHECK (verification_status <> 'confirmed' OR
         (conversion_factor IS NOT NULL AND calculated_licenses IS NOT NULL AND
          length(trim(allowed_environment)) > 0 AND length(trim(evidence_reference)) > 0 AND
          verified_by IS NOT NULL AND verified_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_license_holdings_updated ON license_holdings(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_license_holdings_product ON license_holdings(manufacturer, product_name, product_version);
CREATE INDEX IF NOT EXISTS idx_license_holdings_status ON license_holdings(record_status, verification_status);

CREATE TABLE IF NOT EXISTS servers (
  id TEXT PRIMARY KEY,
  management_code TEXT NOT NULL UNIQUE,
  server_name TEXT NOT NULL,
  owner_organization TEXT NOT NULL,
  environment TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0)
);

CREATE TABLE IF NOT EXISTS server_cpu (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  socket_index INTEGER NOT NULL CHECK (socket_index > 0),
  physical_cores INTEGER NOT NULL CHECK (physical_cores > 0),
  UNIQUE (server_id, socket_index)
);

CREATE TABLE IF NOT EXISTS allocations (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL REFERENCES license_holdings(id) ON DELETE RESTRICT,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  allocated_quantity INTEGER NOT NULL CHECK (allocated_quantity > 0),
  status TEXT NOT NULL CHECK (status IN ('active', 'released', 'expired')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0)
);

CREATE INDEX IF NOT EXISTS idx_allocations_license ON allocations(license_id, status);
CREATE INDEX IF NOT EXISTS idx_allocations_server ON allocations(server_id, status);

CREATE TABLE IF NOT EXISTS license_change_history (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL REFERENCES license_holdings(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('create', 'update', 'status_change')),
  changed_fields_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_license_history_license ON license_change_history(license_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS allocation_history (
  id TEXT PRIMARY KEY,
  allocation_id TEXT NOT NULL REFERENCES allocations(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('allocate', 'release', 'expire', 'update')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_runs (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('csv', 'json')),
  status TEXT NOT NULL CHECK (status IN ('validated', 'applied', 'rejected')),
  summary_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
