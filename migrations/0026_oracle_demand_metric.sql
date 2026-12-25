PRAGMA foreign_keys = ON;

-- Explicit Oracle demand metric and provenance. Existing demand rows remain unknown (NULL).
ALTER TABLE license_demands ADD COLUMN oracle_metric TEXT
  CHECK (oracle_metric IS NULL OR oracle_metric IN ('processor','nup'));
ALTER TABLE license_demands ADD COLUMN oracle_metric_basis TEXT
  CHECK (oracle_metric_basis IS NULL OR oracle_metric_basis IN ('demo_fixture','contract_recorded'));

CREATE TRIGGER oracle_demand_metric_insert_guard
BEFORE INSERT ON license_demands
WHEN ((NEW.oracle_metric IS NULL) <> (NEW.oracle_metric_basis IS NULL))
  OR (NEW.oracle_metric IS NOT NULL AND (LOWER(TRIM(NEW.manufacturer)) <> 'oracle' OR NEW.calculation_unit <> 'other'))
  OR (LOWER(TRIM(NEW.manufacturer)) = 'oracle' AND NEW.verification_status = 'confirmed'
      AND (NEW.oracle_metric IS NULL OR NEW.oracle_metric_basis IS NULL
           OR COALESCE(TRIM(NEW.product_version),'') = '' OR COALESCE(TRIM(NEW.edition_plan),'') = ''))
  OR (NEW.oracle_metric_basis = 'demo_fixture' AND UPPER(COALESCE(NEW.evidence_reference,'')) NOT LIKE '%DEMO%'
      AND COALESCE(NEW.evidence_reference,'') NOT LIKE '%デモ%'
      AND COALESCE(NEW.evidence_reference,'') NOT LIKE '%架空%')
  OR (NEW.oracle_metric_basis = 'contract_recorded' AND (UPPER(COALESCE(NEW.evidence_reference,'')) LIKE '%DEMO%'
      OR COALESCE(NEW.evidence_reference,'') LIKE '%デモ%' OR COALESCE(NEW.evidence_reference,'') LIKE '%架空%'))
BEGIN SELECT RAISE(ABORT, 'ORACLE_DEMAND_METRIC_INVALID'); END;

CREATE TRIGGER oracle_demand_metric_update_guard
BEFORE UPDATE ON license_demands
WHEN ((NEW.oracle_metric IS NULL) <> (NEW.oracle_metric_basis IS NULL))
  OR (NEW.oracle_metric IS NOT NULL AND (LOWER(TRIM(NEW.manufacturer)) <> 'oracle' OR NEW.calculation_unit <> 'other'))
  OR (LOWER(TRIM(NEW.manufacturer)) = 'oracle' AND NEW.verification_status = 'confirmed'
      AND (NEW.oracle_metric IS NULL OR NEW.oracle_metric_basis IS NULL
           OR COALESCE(TRIM(NEW.product_version),'') = '' OR COALESCE(TRIM(NEW.edition_plan),'') = ''))
  OR (NEW.oracle_metric_basis = 'demo_fixture' AND UPPER(COALESCE(NEW.evidence_reference,'')) NOT LIKE '%DEMO%'
      AND COALESCE(NEW.evidence_reference,'') NOT LIKE '%デモ%'
      AND COALESCE(NEW.evidence_reference,'') NOT LIKE '%架空%')
  OR (NEW.oracle_metric_basis = 'contract_recorded' AND (UPPER(COALESCE(NEW.evidence_reference,'')) LIKE '%DEMO%'
      OR COALESCE(NEW.evidence_reference,'') LIKE '%デモ%' OR COALESCE(NEW.evidence_reference,'') LIKE '%架空%'))
  OR (OLD.oracle_metric_basis = 'demo_fixture' AND
      (NEW.oracle_metric_basis IS NOT OLD.oracle_metric_basis OR NEW.oracle_metric IS NOT OLD.oracle_metric))
BEGIN SELECT RAISE(ABORT, 'ORACLE_DEMAND_METRIC_INVALID'); END;

CREATE INDEX idx_license_demands_oracle_metric ON license_demands(manufacturer,oracle_metric,oracle_metric_basis);
