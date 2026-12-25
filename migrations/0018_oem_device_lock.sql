PRAGMA foreign_keys = ON;

CREATE TABLE license_device_bindings (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL REFERENCES license_holdings(id) ON DELETE RESTRICT,
  hardware_id TEXT NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  bound_quantity INTEGER NOT NULL CHECK (bound_quantity > 0),
  fixed_reason TEXT NOT NULL CHECK (fixed_reason IN ('oem','preinstalled','transfer_prohibited','oem_bound_profile')),
  first_source_type TEXT NOT NULL CHECK (first_source_type IN ('hardware_link','manual_consumption')),
  first_source_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (license_id, hardware_id)
);
CREATE INDEX idx_license_device_bindings_license ON license_device_bindings(license_id);
CREATE INDEX idx_license_device_bindings_hardware ON license_device_bindings(hardware_id);

CREATE TABLE license_device_binding_history (
  id TEXT PRIMARY KEY,
  binding_id TEXT NOT NULL REFERENCES license_device_bindings(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (operation IN ('bind','expand')),
  snapshot_json TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
CREATE INDEX idx_license_device_binding_history ON license_device_binding_history(binding_id,occurred_at DESC);

CREATE TRIGGER trg_device_binding_no_delete
BEFORE DELETE ON license_device_bindings
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_IMMUTABLE'); END;

CREATE TRIGGER trg_device_binding_identity_immutable
BEFORE UPDATE ON license_device_bindings
WHEN NEW.license_id<>OLD.license_id OR NEW.hardware_id<>OLD.hardware_id OR NEW.bound_quantity<OLD.bound_quantity OR NEW.fixed_reason<>OLD.fixed_reason OR NEW.first_source_type<>OLD.first_source_type OR NEW.first_source_id<>OLD.first_source_id OR NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_IMMUTABLE'); END;

CREATE TRIGGER trg_device_binding_insert_capacity
BEFORE INSERT ON license_device_bindings
WHEN NOT EXISTS (
  SELECT 1 FROM license_holdings l
  WHERE l.id=NEW.license_id AND l.record_status='active' AND l.calculated_licenses IS NOT NULL
    AND l.calculation_unit='device' AND MAX(NEW.bound_quantity-COALESCE((SELECT bound_quantity FROM license_device_bindings WHERE license_id=l.id AND hardware_id=NEW.hardware_id),0),0)<=l.calculated_licenses-COALESCE((SELECT SUM(bound_quantity) FROM license_device_bindings WHERE license_id=l.id),0)
)
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_CAPACITY'); END;

CREATE TRIGGER trg_device_binding_update_capacity
BEFORE UPDATE OF bound_quantity ON license_device_bindings
WHEN NEW.bound_quantity>OLD.bound_quantity AND NOT EXISTS (
  SELECT 1 FROM license_holdings l
  WHERE l.id=NEW.license_id AND l.record_status='active' AND l.calculated_licenses IS NOT NULL
    AND l.calculation_unit='device' AND (NEW.bound_quantity-OLD.bound_quantity)<=l.calculated_licenses-COALESCE((SELECT SUM(bound_quantity) FROM license_device_bindings WHERE license_id=l.id),0)
)
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_CAPACITY'); END;

CREATE TRIGGER trg_device_binding_history_insert AFTER INSERT ON license_device_bindings
BEGIN
  INSERT INTO license_device_binding_history(id,binding_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.id,'bind',json_object('licenseId',NEW.license_id,'hardwareId',NEW.hardware_id,'boundQuantity',NEW.bound_quantity,'fixedReason',NEW.fixed_reason,'sourceType',NEW.first_source_type,'sourceId',NEW.first_source_id,'version',NEW.version),NEW.created_by,NEW.created_at);
END;

CREATE TRIGGER trg_device_binding_history_update AFTER UPDATE OF bound_quantity ON license_device_bindings WHEN NEW.bound_quantity>OLD.bound_quantity
BEGIN
  INSERT INTO license_device_binding_history(id,binding_id,operation,snapshot_json,actor_name,occurred_at)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.id,'expand',json_object('beforeQuantity',OLD.bound_quantity,'afterQuantity',NEW.bound_quantity,'version',NEW.version),NEW.created_by,NEW.updated_at);
END;

CREATE TRIGGER trg_fixed_hardware_link_consistency
BEFORE INSERT ON hardware_license_links
WHEN (NEW.acquisition_type IN ('oem','preinstalled') AND NEW.transfer_condition<>'prohibited')
  OR (NEW.transfer_condition='prohibited' AND NEW.relation_type='reference')
BEGIN SELECT RAISE(ABORT,'DEVICE_LOCK_INPUT_INVALID'); END;

CREATE TRIGGER trg_fixed_hardware_link_active_duplicate
BEFORE INSERT ON hardware_license_links
WHEN (NEW.acquisition_type IN ('oem','preinstalled') OR NEW.transfer_condition='prohibited') AND (
  EXISTS(SELECT 1 FROM hardware_license_links h WHERE h.license_id=NEW.license_id AND h.hardware_id=NEW.hardware_id AND h.status='active' AND (h.acquisition_type IN ('oem','preinstalled') OR h.transfer_condition='prohibited'))
  OR EXISTS(SELECT 1 FROM manual_consumption_allocations m WHERE m.license_id=NEW.license_id AND m.hardware_id=NEW.hardware_id AND m.status='active')
)
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_ACTIVE_DUPLICATE'); END;

CREATE TRIGGER trg_fixed_hardware_link_binding
AFTER INSERT ON hardware_license_links
WHEN (NEW.acquisition_type IN ('oem','preinstalled') OR NEW.transfer_condition='prohibited') AND (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN
  INSERT INTO license_device_bindings(id,license_id,hardware_id,bound_quantity,fixed_reason,first_source_type,first_source_id,created_by,created_at,updated_at,version)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.license_id,NEW.hardware_id,NEW.allocated_quantity,
    CASE WHEN NEW.acquisition_type='oem' THEN 'oem' WHEN NEW.acquisition_type='preinstalled' THEN 'preinstalled' ELSE 'transfer_prohibited' END,
    'hardware_link',NEW.id,NEW.created_by,NEW.created_at,NEW.updated_at,1)
  ON CONFLICT(license_id,hardware_id) DO UPDATE SET bound_quantity=excluded.bound_quantity,updated_at=excluded.updated_at,version=version+1
  WHERE excluded.bound_quantity>license_device_bindings.bound_quantity;
END;

CREATE TRIGGER trg_fixed_manual_consumption_binding
AFTER INSERT ON manual_consumption_allocations
WHEN (EXISTS(SELECT 1 FROM microsoft_license_profiles p WHERE p.license_id=NEW.license_id AND p.transfer_restriction='oem_bound')
  OR EXISTS(SELECT 1 FROM license_device_bindings b WHERE b.license_id=NEW.license_id)) AND (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN
  INSERT INTO license_device_bindings(id,license_id,hardware_id,bound_quantity,fixed_reason,first_source_type,first_source_id,created_by,created_at,updated_at,version)
  VALUES(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-a'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),NEW.license_id,NEW.hardware_id,NEW.allocated_quantity,'oem_bound_profile','manual_consumption',NEW.id,NEW.created_by,NEW.created_at,NEW.updated_at,1)
  ON CONFLICT(license_id,hardware_id) DO UPDATE SET bound_quantity=excluded.bound_quantity,updated_at=excluded.updated_at,version=version+1
  WHERE excluded.bound_quantity>license_device_bindings.bound_quantity;
END;

CREATE TRIGGER trg_fixed_manual_consumption_active_duplicate
BEFORE INSERT ON manual_consumption_allocations
WHEN (EXISTS(SELECT 1 FROM microsoft_license_profiles p WHERE p.license_id=NEW.license_id AND p.transfer_restriction='oem_bound') OR EXISTS(SELECT 1 FROM license_device_bindings b WHERE b.license_id=NEW.license_id))
  AND EXISTS(SELECT 1 FROM hardware_license_links h WHERE h.license_id=NEW.license_id AND h.hardware_id=NEW.hardware_id AND h.status='active' AND (h.acquisition_type IN ('oem','preinstalled') OR h.transfer_condition='prohibited'))
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_ACTIVE_DUPLICATE'); END;

CREATE TRIGGER trg_bound_profile_cannot_be_relaxed
BEFORE UPDATE OF transfer_restriction ON microsoft_license_profiles
WHEN OLD.transfer_restriction='oem_bound' AND NEW.transfer_restriction<>'oem_bound'
  AND EXISTS(SELECT 1 FROM license_device_bindings WHERE license_id=OLD.license_id)
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_POLICY_IMMUTABLE'); END;

CREATE TRIGGER trg_oem_profile_requires_clean_history
BEFORE UPDATE OF transfer_restriction ON microsoft_license_profiles
WHEN OLD.transfer_restriction<>'oem_bound' AND NEW.transfer_restriction='oem_bound'
  AND (EXISTS(SELECT 1 FROM hardware_license_links WHERE license_id=OLD.license_id) OR EXISTS(SELECT 1 FROM manual_consumption_allocations WHERE license_id=OLD.license_id))
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_REVIEW_REQUIRED'); END;

CREATE TRIGGER trg_oem_profile_insert_requires_clean_history
BEFORE INSERT ON microsoft_license_profiles
WHEN NEW.transfer_restriction='oem_bound'
  AND (EXISTS(SELECT 1 FROM hardware_license_links WHERE license_id=NEW.license_id) OR EXISTS(SELECT 1 FROM manual_consumption_allocations WHERE license_id=NEW.license_id))
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_REVIEW_REQUIRED'); END;

-- An exact clone of a classified OEM holding must not create a second pool of
-- apparently independent rights.  We only compare explicit contract/evidence
-- identifiers; product names are never used to infer OEM terms.
CREATE TRIGGER trg_oem_profile_duplicate_holding_insert
BEFORE INSERT ON microsoft_license_profiles
WHEN NEW.transfer_restriction='oem_bound' AND EXISTS (
  SELECT 1 FROM microsoft_license_profiles p
  JOIN license_holdings existing ON existing.id=p.license_id
  JOIN license_holdings candidate ON candidate.id=NEW.license_id
  WHERE p.transfer_restriction='oem_bound' AND p.license_id<>NEW.license_id AND (
    (candidate.source_contract_number IS NOT NULL AND trim(candidate.source_contract_number)<>'' AND candidate.source_contract_number=existing.source_contract_number)
    OR (candidate.evidence_reference IS NOT NULL AND trim(candidate.evidence_reference)<>'' AND candidate.evidence_reference=existing.evidence_reference
      AND candidate.manufacturer=existing.manufacturer AND candidate.product_name=existing.product_name
      AND COALESCE(candidate.product_version,'')=COALESCE(existing.product_version,'') AND COALESCE(candidate.edition_plan,'')=COALESCE(existing.edition_plan,''))
  )
)
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_DUPLICATE_HOLDING'); END;

CREATE TRIGGER trg_oem_profile_duplicate_holding_update
BEFORE UPDATE OF transfer_restriction,license_id ON microsoft_license_profiles
WHEN NEW.transfer_restriction='oem_bound' AND EXISTS (
  SELECT 1 FROM microsoft_license_profiles p
  JOIN license_holdings existing ON existing.id=p.license_id
  JOIN license_holdings candidate ON candidate.id=NEW.license_id
  WHERE p.transfer_restriction='oem_bound' AND p.id<>NEW.id AND (
    (candidate.source_contract_number IS NOT NULL AND trim(candidate.source_contract_number)<>'' AND candidate.source_contract_number=existing.source_contract_number)
    OR (candidate.evidence_reference IS NOT NULL AND trim(candidate.evidence_reference)<>'' AND candidate.evidence_reference=existing.evidence_reference
      AND candidate.manufacturer=existing.manufacturer AND candidate.product_name=existing.product_name
      AND COALESCE(candidate.product_version,'')=COALESCE(existing.product_version,'') AND COALESCE(candidate.edition_plan,'')=COALESCE(existing.edition_plan,''))
  )
)
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_DUPLICATE_HOLDING'); END;

CREATE TRIGGER trg_bound_holding_meaning_immutable
BEFORE UPDATE ON license_holdings
WHEN EXISTS(SELECT 1 FROM license_device_bindings WHERE license_id=OLD.id)
  AND (NEW.manufacturer<>OLD.manufacturer OR NEW.product_name<>OLD.product_name OR COALESCE(NEW.product_version,'')<>COALESCE(OLD.product_version,'') OR COALESCE(NEW.edition_plan,'')<>COALESCE(OLD.edition_plan,'') OR COALESCE(NEW.source_contract_number,'')<>COALESCE(OLD.source_contract_number,'') OR COALESCE(NEW.evidence_reference,'')<>COALESCE(OLD.evidence_reference,'') OR COALESCE(NEW.allowed_environment,'')<>COALESCE(OLD.allowed_environment,'') OR NEW.purchase_unit<>OLD.purchase_unit OR NEW.calculation_unit<>OLD.calculation_unit OR NEW.consumption_mode<>OLD.consumption_mode OR NEW.owner_organization<>OLD.owner_organization OR NEW.calculated_licenses IS NULL OR NEW.calculated_licenses<(SELECT SUM(bound_quantity) FROM license_device_bindings WHERE license_id=OLD.id))
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_HOLDING_IMMUTABLE'); END;

CREATE TRIGGER trg_revision_device_binding_insert AFTER INSERT ON license_device_bindings WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
CREATE TRIGGER trg_revision_device_binding_update AFTER UPDATE ON license_device_bindings WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0 BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
