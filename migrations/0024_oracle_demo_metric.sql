PRAGMA foreign_keys = ON;

-- Additive: old holdings remain NULL. Never infer a metric from product text or legacy units.
ALTER TABLE license_holdings ADD COLUMN oracle_metric TEXT CHECK (oracle_metric IS NULL OR oracle_metric IN ('processor','nup'));
CREATE INDEX idx_license_oracle_metric ON license_holdings(manufacturer,oracle_metric,record_status);
