PRAGMA foreign_keys = ON;

ALTER TABLE aws_accounts ADD COLUMN iam_signin_url TEXT;
