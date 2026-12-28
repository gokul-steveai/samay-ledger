-- 0002_leave_balances.sql: Transactional leave balances and immutable audit log

CREATE TABLE IF NOT EXISTS leave_balances (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type    TEXT NOT NULL CHECK (leave_type IN ('pto', 'sick', 'holiday', 'half_day')),
  balance_days  DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (balance_days >= 0),
  updated_at    BIGINT NOT NULL,
  PRIMARY KEY (user_id, leave_type)
);

CREATE TABLE IF NOT EXISTS leave_audit_logs (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_user_id   TEXT REFERENCES users(id) ON DELETE SET NULL,
  leave_type      TEXT NOT NULL CHECK (leave_type IN ('pto', 'sick', 'holiday', 'half_day')),
  action          TEXT NOT NULL CHECK (action IN ('credit', 'debit', 'apply', 'cancel')),
  delta_days      DOUBLE PRECISION NOT NULL,
  balance_before  DOUBLE PRECISION NOT NULL,
  balance_after   DOUBLE PRECISION NOT NULL,
  leave_entry_id  TEXT,
  reason          TEXT NOT NULL DEFAULT '',
  created_at      BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leave_audit_user_created
  ON leave_audit_logs (user_id, created_at DESC);
