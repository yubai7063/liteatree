-- P3 ops console (ARCHITECTURE §4.5, §16.3): server-side ops sessions, TOTP replay guard.

ALTER TABLE ops_admins ADD COLUMN totp_last_step bigint NOT NULL DEFAULT 0;

CREATE TABLE ops_sessions (
  id text PRIMARY KEY,
  admin_id uuid NOT NULL REFERENCES ops_admins (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
