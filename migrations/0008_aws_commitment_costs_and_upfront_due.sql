ALTER TABLE aws_commitments ADD COLUMN cost_currency TEXT;
ALTER TABLE aws_commitments ADD COLUMN cost_tax_basis TEXT CHECK (cost_tax_basis IS NULL OR cost_tax_basis IN ('tax_excluded','tax_included','unknown'));
ALTER TABLE aws_commitments ADD COLUMN upfront_amount TEXT;
ALTER TABLE aws_commitments ADD COLUMN remaining_contract_amount TEXT;
ALTER TABLE aws_commitments ADD COLUMN upfront_charge_date TEXT CHECK (upfront_charge_date IS NULL OR upfront_charge_date GLOB '????-??-??');
ALTER TABLE aws_commitments ADD COLUMN upfront_payment_due_date TEXT CHECK (upfront_payment_due_date IS NULL OR upfront_payment_due_date GLOB '????-??-??');
ALTER TABLE aws_commitments ADD COLUMN upfront_payment_status TEXT CHECK (upfront_payment_status IS NULL OR upfront_payment_status IN ('not_applicable','unconfirmed','unpaid','paid'));
ALTER TABLE aws_commitments ADD COLUMN upfront_paid_date TEXT CHECK (upfront_paid_date IS NULL OR upfront_paid_date GLOB '????-??-??');
ALTER TABLE aws_commitments ADD COLUMN upfront_invoice_reference TEXT;
