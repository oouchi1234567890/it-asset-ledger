PRAGMA foreign_keys = ON;

ALTER TABLE aws_price_lines ADD COLUMN tax_basis TEXT;
ALTER TABLE aws_price_lines ADD COLUMN assumption_text TEXT;

CREATE TRIGGER trg_revision_aws_price_update AFTER UPDATE ON aws_price_lines
WHEN (SELECT restore_mode FROM system_state WHERE id=1)=0
BEGIN UPDATE system_state SET data_revision=data_revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1; END;
