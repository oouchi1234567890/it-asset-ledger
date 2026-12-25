PRAGMA foreign_keys = ON;

ALTER TABLE license_holdings ADD COLUMN quantity_normalization_mode TEXT NOT NULL DEFAULT 'product_rule'
  CHECK (quantity_normalization_mode IN ('product_rule','user_entitlement_1to1'));

-- A device-bound holding must not change the meaning of its normalized quantity
-- through the newly added user-entitlement path.
CREATE TRIGGER trg_bound_holding_normalization_immutable
BEFORE UPDATE OF quantity_normalization_mode ON license_holdings
WHEN NEW.quantity_normalization_mode<>OLD.quantity_normalization_mode
  AND EXISTS(SELECT 1 FROM license_device_bindings WHERE license_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'DEVICE_BINDING_HOLDING_IMMUTABLE'); END;
