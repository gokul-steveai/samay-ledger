-- 0001_init.sql — Production PostgreSQL Schema for Chrono Atelier

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     TEXT PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Identity & Strict RBAC ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL,
  email               TEXT NOT NULL UNIQUE,
  password_hash       TEXT NOT NULL,
  role                TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'manager', 'member', 'viewer')),
  is_root_admin       BOOLEAN NOT NULL DEFAULT FALSE,
  invited_by_user_id  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Only ONE root admin row may ever exist in the database.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_single_root_admin
  ON users (is_root_admin)
  WHERE is_root_admin = TRUE;

-- Prevent deleting or demoting the root admin at the database layer.
CREATE OR REPLACE FUNCTION protect_root_admin()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.is_root_admin = TRUE THEN
    RAISE EXCEPTION 'Root admin account (%) cannot be deleted.', OLD.email;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_root_admin = TRUE THEN
    IF NEW.is_root_admin = FALSE OR NEW.role <> 'admin' THEN
      RAISE EXCEPTION 'Root admin account (%) cannot be demoted or stripped of root status.', OLD.email;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_root_admin ON users;
CREATE TRIGGER trg_protect_root_admin
  BEFORE UPDATE OR DELETE ON users
  FOR EACH ROW
  EXECUTE FUNCTION protect_root_admin();

-- ── Time Sessions Ledger ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS time_sessions (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date_key          TEXT NOT NULL,
  start_at          BIGINT NOT NULL,
  end_at            BIGINT,
  duration_minutes  DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  title             TEXT NOT NULL,
  category          TEXT NOT NULL,
  tags              JSONB NOT NULL DEFAULT '[]'::jsonb,
  source            TEXT NOT NULL CHECK (source IN ('live', 'manual', 'ai', 'calendar')),
  billable          BOOLEAN NOT NULL DEFAULT FALSE,
  notes             TEXT NOT NULL DEFAULT '',
  updated_at        BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_time_sessions_user_date
  ON time_sessions (user_id, date_key);

-- ── Leave & Days Off ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS leave_entries (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date_key  TEXT NOT NULL,
  end_date_key    TEXT NOT NULL,
  type            TEXT NOT NULL CHECK (type IN ('pto', 'sick', 'holiday', 'half_day')),
  hours_credited  DOUBLE PRECISION NOT NULL CHECK (hours_credited >= 0 AND hours_credited <= 24),
  note            TEXT NOT NULL DEFAULT '',
  updated_at      BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leave_entries_user_range
  ON leave_entries (user_id, start_date_key, end_date_key);

-- ── Email Digest Delivery Audit Logs ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS digest_logs (
  id            TEXT PRIMARY KEY,
  user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,
  period        TEXT NOT NULL CHECK (period IN ('daily', 'weekly', 'monthly')),
  recipient     TEXT NOT NULL,
  subject       TEXT NOT NULL,
  sent_at       BIGINT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('sent', 'preview', 'failed')),
  summary_hash  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_digest_logs_sent_at
  ON digest_logs (sent_at DESC);

-- ── Per-User Settings & Theme Preferences ────────────────────────────────
CREATE TABLE IF NOT EXISTS user_settings (
  user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  profile     JSONB NOT NULL,
  updated_at  BIGINT NOT NULL
);
