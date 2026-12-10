-- Record confirmation (apps/api/GATE.md, "Confirming records"). A vendor's payee details, an
-- approved invoice and an approved refund are records the gate trusts. A record added or changed
-- stays unconfirmed until the owner confirms it after signing in again (a passkey, an email code
-- or a fresh wallet signature), and a payment that relies on an unconfirmed record breaks the
-- gate rule unconfirmed_record.
--   confirmed_at  when the owner confirmed the record as it stands; null while unconfirmed
--   confirmed_by  how: 'passkey', 'email-code', 'wallet', or 'before-confirmation' for rows that
--                 existed before this migration, which count as confirmed
ALTER TABLE gate_vendors ADD COLUMN confirmed_at timestamptz DEFAULT now();
ALTER TABLE gate_vendors ADD COLUMN confirmed_by text DEFAULT 'before-confirmation';
ALTER TABLE gate_vendors ALTER COLUMN confirmed_at DROP DEFAULT;
ALTER TABLE gate_vendors ALTER COLUMN confirmed_by DROP DEFAULT;

ALTER TABLE gate_invoices ADD COLUMN confirmed_at timestamptz DEFAULT now();
ALTER TABLE gate_invoices ADD COLUMN confirmed_by text DEFAULT 'before-confirmation';
ALTER TABLE gate_invoices ALTER COLUMN confirmed_at DROP DEFAULT;
ALTER TABLE gate_invoices ALTER COLUMN confirmed_by DROP DEFAULT;

ALTER TABLE gate_refunds ADD COLUMN confirmed_at timestamptz DEFAULT now();
ALTER TABLE gate_refunds ADD COLUMN confirmed_by text DEFAULT 'before-confirmation';
ALTER TABLE gate_refunds ALTER COLUMN confirmed_at DROP DEFAULT;
ALTER TABLE gate_refunds ALTER COLUMN confirmed_by DROP DEFAULT;

-- Each confirmation, kept as an audit trail. proof_key names the proof used (the email code's id,
-- the passkey challenge's id, or the signed message's key), so one proof confirms once.
CREATE TABLE gate_confirmations (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES gate_accounts(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('passkey', 'email-code', 'wallet')),
  proof_key text NOT NULL UNIQUE,
  records jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gate_confirmations_account ON gate_confirmations(account_id, created_at);

-- A passkey challenge may now be for confirming records too.
ALTER TABLE passkey_challenges DROP CONSTRAINT passkey_challenges_purpose_check;
ALTER TABLE passkey_challenges ADD CONSTRAINT passkey_challenges_purpose_check
  CHECK (purpose IN ('register', 'sign-in', 'confirm'));
