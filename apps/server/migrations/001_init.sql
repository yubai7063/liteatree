-- ARCHITECTURE §13, plus the §16.5 additions (sites.revision, events).

CREATE TABLE users (
  id uuid PRIMARY KEY,
  order_no text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'banned')),
  subdomain_changes int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX users_order_no ON users (order_no);

CREATE TABLE tokens (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES users (id),
  token_hash text NOT NULL UNIQUE,
  token_hint text NOT NULL,
  status text NOT NULL CHECK (status IN ('unused', 'active', 'revoked')),
  batch text,
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz,
  revoked_at timestamptz,
  replaced_by uuid REFERENCES tokens (id)
);
CREATE INDEX tokens_user ON tokens (user_id);

-- id is the SHA-256 of the cookie value, so a leaked table can't be replayed.
CREATE TABLE sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE site_versions (
  id uuid PRIMARY KEY,
  site_id uuid NOT NULL,
  config jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sites (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES users (id),
  subdomain text NOT NULL UNIQUE,
  draft_config jsonb NOT NULL,
  revision int NOT NULL DEFAULT 1,
  published_version_id uuid REFERENCES site_versions (id),
  password_hash text,
  password_ver int NOT NULL DEFAULT 0,
  stats_enabled boolean NOT NULL DEFAULT false,
  view_count bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'taken_down')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE site_versions ADD FOREIGN KEY (site_id) REFERENCES sites (id);
CREATE INDEX site_versions_site ON site_versions (site_id);

CREATE TABLE assets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id),
  kind text NOT NULL CHECK (kind IN ('photo', 'audio')),
  bytes bigint NOT NULL,
  paths jsonb NOT NULL,
  referenced boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assets_user ON assets (user_id);

CREATE TABLE subdomain_holds (
  subdomain text PRIMARY KEY,
  released_at timestamptz NOT NULL
);

CREATE TABLE ops_admins (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  totp_secret text NOT NULL
);

CREATE TABLE settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE events (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,
  user_id uuid,
  site_id uuid,
  detail jsonb
);
CREATE INDEX events_at ON events (at DESC);
