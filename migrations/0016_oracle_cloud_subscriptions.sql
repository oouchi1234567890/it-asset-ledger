PRAGMA foreign_keys = ON;

CREATE TABLE oracle_cloud_subscriptions (
  id TEXT PRIMARY KEY,
  management_code TEXT NOT NULL UNIQUE,
  subscription_reference TEXT,
  display_name TEXT NOT NULL,
  service_category TEXT NOT NULL CHECK(service_category IN ('infrastructure','applications','mixed','unknown')),
  contract_model TEXT NOT NULL CHECK(contract_model IN ('payg','annual_universal_credits','monthly_universal_credits','non_metered','muc','other','unknown')),
  license_model TEXT NOT NULL CHECK(license_model IN ('byol','license_included','service_specific_mixed','not_applicable','unknown')),
  subscription_status TEXT NOT NULL CHECK(subscription_status IN ('planned','active','ended','cancelled','unknown')),
  start_date TEXT,
  end_date TEXT,
  commitment_period TEXT,
  billing_frequency TEXT NOT NULL CHECK(billing_frequency IN ('monthly','annual','other','unknown')),
  renewal_method TEXT NOT NULL CHECK(renewal_method IN ('automatic','manual','none','unknown')),
  next_payment_due_date TEXT,
  contract_currency TEXT,
  contract_total TEXT,
  muc_primary_reference TEXT,
  on_prem_license_reference TEXT,
  evidence_reference TEXT,
  verification_status TEXT NOT NULL CHECK(verification_status IN ('needs_review','confirmed')),
  notes TEXT,
  manager_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
  CHECK(end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE INDEX idx_oracle_cloud_subscription_state ON oracle_cloud_subscriptions(subscription_status, end_date, updated_at);

CREATE TABLE oracle_cloud_usage_lines (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES oracle_cloud_subscriptions(id) ON DELETE RESTRICT,
  line_name TEXT NOT NULL,
  service_name TEXT NOT NULL,
  usage_quantity TEXT,
  usage_unit TEXT NOT NULL CHECK(usage_unit IN ('ocpu_hour','ecpu_hour','vcpu_hour','gb_month','request','other')),
  unit_price TEXT,
  currency TEXT,
  tax_basis TEXT NOT NULL CHECK(tax_basis IN ('tax_excluded','tax_included','unknown')),
  price_region TEXT,
  period_label TEXT,
  price_url TEXT,
  price_checked_date TEXT,
  assumption_text TEXT,
  evidence_reference TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_oracle_cloud_usage_subscription ON oracle_cloud_usage_lines(subscription_id, created_at);

CREATE TRIGGER oracle_cloud_subscription_revision_insert AFTER INSERT ON oracle_cloud_subscriptions BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER oracle_cloud_subscription_revision_update AFTER UPDATE ON oracle_cloud_subscriptions BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER oracle_cloud_usage_revision_insert AFTER INSERT ON oracle_cloud_usage_lines BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
