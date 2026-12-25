CREATE TABLE microsoft_license_profiles (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL UNIQUE REFERENCES license_holdings(id) ON DELETE RESTRICT,
  product_category TEXT NOT NULL CHECK (product_category IN ('client_os','server_os','office_perpetual','microsoft_365','server_product','sql_server','other')),
  product_family TEXT NOT NULL CHECK (product_family IN ('windows_client','office_ltsc','microsoft_365','windows_server','sql_server','exchange_server','sharepoint_server','system_center','project','visio','custom')),
  license_model TEXT NOT NULL CHECK (license_model IN ('per_core','server_plus_cal','user_cal','device_cal','per_user_subscription','per_device','per_server','other','unknown')),
  assignment_scope TEXT NOT NULL CHECK (assignment_scope IN ('core','server','user','device','tenant','not_applicable','unknown')),
  microsoft_365_plan TEXT,
  transfer_restriction TEXT NOT NULL CHECK (transfer_restriction IN ('oem_bound','volume','retail','not_applicable','unknown')),
  software_assurance TEXT NOT NULL CHECK (software_assurance IN ('active','inactive','not_applicable','unknown')),
  virtualization_rights TEXT NOT NULL CHECK (virtualization_rights IN ('confirmed','not_applicable','unknown')),
  requirement_quantity INTEGER CHECK (requirement_quantity IS NULL OR requirement_quantity > 0),
  requirement_unit TEXT CHECK (requirement_unit IS NULL OR requirement_unit IN ('core','user','device','server','other')),
  requirement_status TEXT NOT NULL CHECK (requirement_status IN ('needs_review','confirmed')),
  cal_dependency TEXT NOT NULL CHECK (cal_dependency IN ('none','base_cal','additive_cal','unknown')),
  dependency_notes TEXT,
  condition_notes TEXT,
  manager_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0)
);

CREATE INDEX idx_microsoft_profiles_category ON microsoft_license_profiles(product_category, license_model);

CREATE TRIGGER trg_revision_microsoft_profile_insert AFTER INSERT ON microsoft_license_profiles
WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;

CREATE TRIGGER trg_revision_microsoft_profile_update AFTER UPDATE ON microsoft_license_profiles
WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
