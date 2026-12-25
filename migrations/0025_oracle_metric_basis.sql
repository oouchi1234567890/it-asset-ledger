PRAGMA foreign_keys = ON;

-- Record the provenance of a selected Oracle metric without reinterpreting old unknown rows.
ALTER TABLE license_holdings ADD COLUMN oracle_metric_basis TEXT
  CHECK (oracle_metric_basis IS NULL OR oracle_metric_basis IN ('demo_fixture', 'contract_recorded'));

-- Exactly the known, evidence-marked 2026-10-13 fixtures receive the DEMO provenance.
UPDATE license_holdings SET oracle_metric_basis = 'demo_fixture'
 WHERE oracle_metric IN ('processor', 'nup')
   AND source_contract_number GLOB 'DEMO-ORACLE-20261013-[PN][0-9][0-9]'
   AND UPPER(COALESCE(evidence_reference, '')) LIKE '%DEMO%';

CREATE TRIGGER oracle_metric_basis_insert_guard
BEFORE INSERT ON license_holdings
WHEN (NEW.oracle_metric IS NOT NULL AND NEW.oracle_metric_basis IS NULL)
  OR (NEW.oracle_metric_basis IS NOT NULL AND (
    NEW.oracle_metric IS NULL OR LOWER(TRIM(NEW.manufacturer)) <> 'oracle'
    OR NEW.purchase_unit <> 'license' OR NEW.calculation_unit <> 'other'
    OR NEW.quantity_normalization_mode <> 'product_rule' OR NEW.consumption_mode <> 'none'
    OR NEW.conversion_factor IS NOT 1
    OR (NEW.oracle_metric_basis = 'demo_fixture' AND UPPER(COALESCE(NEW.evidence_reference, '')) NOT LIKE '%DEMO%' AND COALESCE(NEW.evidence_reference, '') NOT LIKE '%デモ%' AND COALESCE(NEW.evidence_reference, '') NOT LIKE '%架空%')
    OR (NEW.oracle_metric_basis = 'contract_recorded' AND (UPPER(COALESCE(NEW.evidence_reference, '')) LIKE '%DEMO%' OR COALESCE(NEW.evidence_reference, '') LIKE '%デモ%' OR COALESCE(NEW.evidence_reference, '') LIKE '%架空%' OR UPPER(COALESCE(NEW.source_contract_number, '')) LIKE '%DEMO%' OR COALESCE(NEW.source_contract_number, '') LIKE '%デモ%' OR COALESCE(NEW.source_contract_number, '') LIKE '%架空%'))
  ))
BEGIN SELECT RAISE(ABORT, 'ORACLE_METRIC_BASIS_INVALID'); END;

CREATE TRIGGER oracle_metric_basis_update_guard
BEFORE UPDATE ON license_holdings
WHEN (NEW.oracle_metric IS NOT NULL AND NEW.oracle_metric_basis IS NULL)
  OR (NEW.oracle_metric_basis IS NOT NULL AND (
    NEW.oracle_metric IS NULL OR LOWER(TRIM(NEW.manufacturer)) <> 'oracle'
    OR NEW.purchase_unit <> 'license' OR NEW.calculation_unit <> 'other'
    OR NEW.quantity_normalization_mode <> 'product_rule' OR NEW.consumption_mode <> 'none'
    OR NEW.conversion_factor IS NOT 1
    OR (NEW.oracle_metric_basis = 'demo_fixture' AND UPPER(COALESCE(NEW.evidence_reference, '')) NOT LIKE '%DEMO%' AND COALESCE(NEW.evidence_reference, '') NOT LIKE '%デモ%' AND COALESCE(NEW.evidence_reference, '') NOT LIKE '%架空%')
    OR (NEW.oracle_metric_basis = 'contract_recorded' AND (UPPER(COALESCE(NEW.evidence_reference, '')) LIKE '%DEMO%' OR COALESCE(NEW.evidence_reference, '') LIKE '%デモ%' OR COALESCE(NEW.evidence_reference, '') LIKE '%架空%' OR UPPER(COALESCE(NEW.source_contract_number, '')) LIKE '%DEMO%' OR COALESCE(NEW.source_contract_number, '') LIKE '%デモ%' OR COALESCE(NEW.source_contract_number, '') LIKE '%架空%'))
  ))
  OR (OLD.oracle_metric_basis IS NOT NULL AND NEW.oracle_metric_basis IS NOT OLD.oracle_metric_basis)
  OR (OLD.oracle_metric_basis = 'demo_fixture' AND NEW.oracle_metric IS NOT OLD.oracle_metric)
BEGIN SELECT RAISE(ABORT, 'ORACLE_METRIC_BASIS_INVALID'); END;

CREATE INDEX idx_license_oracle_metric_basis
  ON license_holdings(manufacturer, oracle_metric, oracle_metric_basis);
