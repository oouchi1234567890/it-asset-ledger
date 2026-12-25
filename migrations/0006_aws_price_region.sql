PRAGMA foreign_keys = ON;

ALTER TABLE aws_price_lines ADD COLUMN price_region TEXT;
