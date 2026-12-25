-- Ended/cancelled assets stay in history but cannot receive new active child records or links.

CREATE TRIGGER IF NOT EXISTS hardware_link_requires_active_license_insert
BEFORE INSERT ON hardware_license_links
WHEN NOT EXISTS (
  SELECT 1 FROM license_holdings
  WHERE id = NEW.license_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'LICENSE_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS hardware_link_requires_active_license_update
BEFORE UPDATE OF license_id, status ON hardware_license_links
WHEN NEW.status = 'active' AND NOT EXISTS (
  SELECT 1 FROM license_holdings
  WHERE id = NEW.license_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'LICENSE_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS microsoft_profile_requires_active_license_insert
BEFORE INSERT ON microsoft_license_profiles
WHEN NOT EXISTS (
  SELECT 1 FROM license_holdings
  WHERE id = NEW.license_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'LICENSE_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS microsoft_profile_requires_active_license_update
BEFORE UPDATE ON microsoft_license_profiles
WHEN NOT EXISTS (
  SELECT 1 FROM license_holdings
  WHERE id = NEW.license_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'LICENSE_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS azure_reference_requires_active_license_insert
BEFORE INSERT ON azure_arc_sql_records
WHEN NEW.linked_license_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM license_holdings
  WHERE id = NEW.linked_license_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'LICENSE_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS azure_reference_requires_active_license_update
BEFORE UPDATE OF linked_license_id ON azure_arc_sql_records
WHEN NEW.linked_license_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM license_holdings
  WHERE id = NEW.linked_license_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'LICENSE_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_resource_requires_active_account_insert
BEFORE INSERT ON aws_resources
WHEN NOT EXISTS (
  SELECT 1 FROM aws_accounts
  WHERE id = NEW.account_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'AWS_ACCOUNT_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_resource_requires_active_account_update
BEFORE UPDATE OF account_id ON aws_resources
WHEN NOT EXISTS (
  SELECT 1 FROM aws_accounts
  WHERE id = NEW.account_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'AWS_ACCOUNT_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_commitment_requires_active_account_insert
BEFORE INSERT ON aws_commitments
WHEN NOT EXISTS (
  SELECT 1 FROM aws_accounts
  WHERE id = NEW.account_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'AWS_ACCOUNT_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_commitment_requires_active_account_update
BEFORE UPDATE OF account_id ON aws_commitments
WHEN NOT EXISTS (
  SELECT 1 FROM aws_accounts
  WHERE id = NEW.account_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'AWS_ACCOUNT_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_relation_requires_active_resources
BEFORE INSERT ON aws_resource_relations
WHEN (
  SELECT COUNT(*) FROM aws_resources
  WHERE id IN (NEW.from_resource_id, NEW.to_resource_id)
    AND record_status = 'active'
) <> 2
BEGIN
  SELECT RAISE(ABORT, 'AWS_RESOURCE_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_commitment_link_requires_active_assets
BEFORE INSERT ON aws_commitment_resource_links
WHEN NOT EXISTS (
  SELECT 1 FROM aws_commitments
  WHERE id = NEW.commitment_id AND record_status = 'active'
) OR NOT EXISTS (
  SELECT 1 FROM aws_resources
  WHERE id = NEW.resource_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'AWS_ASSET_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_price_line_requires_active_account
BEFORE INSERT ON aws_price_lines
WHEN NOT EXISTS (
  SELECT 1 FROM aws_accounts
  WHERE id = NEW.account_id AND record_status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'AWS_ACCOUNT_RETIRED');
END;

CREATE TRIGGER IF NOT EXISTS aws_price_line_requires_active_target
BEFORE INSERT ON aws_price_lines
WHEN (NEW.resource_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM aws_resources
  WHERE id = NEW.resource_id AND record_status = 'active'
)) OR (NEW.commitment_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM aws_commitments
  WHERE id = NEW.commitment_id AND record_status = 'active'
))
BEGIN
  SELECT RAISE(ABORT, 'AWS_ASSET_RETIRED');
END;
