CREATE TABLE azure_arc_sql_records (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  resource_kind TEXT NOT NULL CHECK(resource_kind IN ('azure_arc_sql_server','azure_vm','azure_sql_database','other')),
  tenant_reference TEXT,
  subscription_reference TEXT,
  resource_group TEXT,
  azure_resource_reference TEXT,
  target_server_name TEXT NOT NULL,
  edition TEXT NOT NULL CHECK(edition IN ('standard','enterprise','developer','evaluation','express','web','unknown')),
  deployment_scope TEXT NOT NULL CHECK(deployment_scope IN ('virtual_core','physical_core_no_vm','physical_core_unlimited_virtualization','unknown')),
  arc_license_type TEXT NOT NULL CHECK(arc_license_type IN ('PAYG','Paid','LicenseOnly','unknown')),
  entitlement_basis TEXT NOT NULL CHECK(entitlement_basis IN ('payg_subscription','software_assurance','sql_subscription','perpetual','free_edition','other','unknown')),
  linked_license_id TEXT REFERENCES license_holdings(id) ON DELETE RESTRICT,
  sa_start_date TEXT,
  sa_end_date TEXT,
  activation_state TEXT NOT NULL CHECK(activation_state IN ('planned','active','inactive','unknown')),
  billing_quantity REAL,
  billing_unit TEXT CHECK(billing_unit IS NULL OR billing_unit IN ('vcore_hour','physical_core_hour','normalized_core_hour','license_resource_core','other')),
  unit_price REAL,
  currency TEXT,
  estimated_hours REAL,
  estimate_amount REAL,
  estimate_conditions TEXT,
  evidence_reference TEXT,
  verification_status TEXT NOT NULL CHECK(verification_status IN ('needs_review','confirmed')),
  notes TEXT,
  manager_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0)
);
CREATE INDEX idx_azure_arc_sql_kind ON azure_arc_sql_records(resource_kind, arc_license_type, updated_at);
CREATE INDEX idx_azure_arc_sql_link ON azure_arc_sql_records(linked_license_id);
CREATE TRIGGER azure_arc_sql_revision_insert AFTER INSERT ON azure_arc_sql_records BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER azure_arc_sql_revision_update AFTER UPDATE ON azure_arc_sql_records BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
