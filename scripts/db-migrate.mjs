import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MIGRATIONS_DIR = path.resolve(__dirname, '../db/migrations/drizzle')
const MIN_ADMIN_PASSWORD_LENGTH = 8

const ROOT_ADMIN_EMAIL = (
  process.env.ROOT_ADMIN_EMAIL || 'gokul.stevesai@gmail.com'
)
  .trim()
  .toLowerCase()
const ROOT_ADMIN_NAME = process.env.ROOT_ADMIN_NAME || 'Gokul'

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

async function run() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL
  if (!connectionString) {
    console.error('ERROR: DATABASE_URL (or DIRECT_URL) is required to run migrations.')
    process.exit(1)
  }

  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1')
  const isSupabase =
    connectionString.includes('.supabase.co') ||
    connectionString.includes('.supabase.com')
  const hasCustomCa = Boolean(process.env.NODE_EXTRA_CA_CERTS?.trim())

  const pool = new pg.Pool({
    connectionString,
    ssl: isLocal
      ? false
      : { rejectUnauthorized: !(isSupabase && !hasCustomCa) },
  })

  const client = await pool.connect()
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `)

    const files = (await readdir(MIGRATIONS_DIR))
      .filter((f) => f.endsWith('.sql'))
      .sort()

    for (const file of files) {
      const check = await client.query(
        'SELECT 1 FROM schema_migrations WHERE version = $1',
        [file],
      )
      if (check.rowCount && check.rowCount > 0) {
        console.log(`[skip] ${file}`)
        continue
      }

      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8')
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query(
          'INSERT INTO schema_migrations (version) VALUES ($1)',
          [file],
        )
        await client.query('COMMIT')
        console.log(`[applied] ${file}`)
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      }
    }

    const defaultOrgSlug = 'default'
    const defaultOrgName = process.env.DEFAULT_ORG_NAME || 'Default Organization'
    let orgRes = await client.query(
      'SELECT id FROM organizations WHERE slug = $1 LIMIT 1',
      [defaultOrgSlug],
    )
    let defaultOrgId = orgRes.rows[0]?.id
    if (!defaultOrgId) {
      defaultOrgId = randomUUID()
      await client.query(
        `INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3)`,
        [defaultOrgId, defaultOrgName, defaultOrgSlug],
      )
      console.log(`[seeded] default organization -> ${defaultOrgName}`)
    }

    await client.query(
      `INSERT INTO organization_work_policies (organization_id)
       VALUES ($1)
       ON CONFLICT (organization_id) DO NOTHING`,
      [defaultOrgId],
    )

    const defaultAccrualPolicies = [
      ['pto', 'monthly', 1.5, 18, 5],
      ['sick', 'monthly', 1, 12, 0],
    ]
    for (const [leaveType, frequency, rate, annualCap, carryForward] of defaultAccrualPolicies) {
      await client.query(
        `INSERT INTO leave_accrual_policies
           (organization_id, leave_type, accrual_frequency, accrual_days_per_month, annual_cap_days, carry_forward_limit_days)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (organization_id, leave_type) DO NOTHING`,
        [defaultOrgId, leaveType, frequency, rate, annualCap, carryForward],
      )
    }
    await client.query(
      `DELETE FROM leave_accrual_policies WHERE leave_type IN ('half_day', 'holiday')`,
    )

    const existingAdmin = await client.query(
      'SELECT id FROM users WHERE email = $1',
      [ROOT_ADMIN_EMAIL],
    )
    if (existingAdmin.rowCount === 0) {
      const adminPassword = process.env.ROOT_ADMIN_PASSWORD
      if (!adminPassword || adminPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
        console.warn(
          `[warn] ROOT_ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters; skipping initial seed for ${ROOT_ADMIN_EMAIL}.`,
        )
      } else {
        await client.query(
          `INSERT INTO users (id, organization_id, name, email, password_hash, role, is_root_admin, email_verified_at)
           VALUES ($1, $2, $3, $4, $5, 'admin', TRUE, NOW())`,
          [
            randomUUID(),
            defaultOrgId,
            ROOT_ADMIN_NAME,
            ROOT_ADMIN_EMAIL,
            hashPassword(adminPassword),
          ],
        )
        console.log(`[seeded] root admin -> ${ROOT_ADMIN_EMAIL}`)
      }
    } else {
      await client.query(
        `UPDATE users
         SET email_verified_at = COALESCE(email_verified_at, NOW()),
             organization_id = COALESCE(organization_id, $1)
         WHERE is_root_admin = TRUE`,
        [defaultOrgId],
      )
      console.log(`[ok] root admin already exists -> ${ROOT_ADMIN_EMAIL}`)
    }

    await client.query(
      `UPDATE users SET organization_id = $1 WHERE organization_id IS NULL`,
      [defaultOrgId],
    )

    // Backfill existing leave_audit_logs and digest_logs into unified audit_logs (idempotent)
    await client.query(
      `INSERT INTO audit_logs
         (id, organization_id, category, action, actor_user_id, target_user_id, entity_type, entity_id, summary, metadata, created_at)
       SELECT
         la.id,
         COALESCE(u.organization_id, $1),
         'leave',
         'leave.' || la.action,
         la.actor_user_id,
         la.user_id,
         'leave_entry',
         la.leave_entry_id,
         COALESCE(NULLIF(la.reason, ''), 'Leave ' || la.action || ' (' || la.delta_days || 'd ' || la.leave_type || ')'),
         jsonb_build_object(
           'leaveType', la.leave_type,
           'deltaDays', la.delta_days,
           'balanceBefore', la.balance_before,
           'balanceAfter', la.balance_after
         ),
         la.created_at
       FROM leave_audit_logs la
       LEFT JOIN users u ON u.id = la.user_id
       ON CONFLICT (id) DO NOTHING`,
      [defaultOrgId],
    )

    await client.query(
      `INSERT INTO audit_logs
         (id, organization_id, category, action, actor_user_id, target_user_id, entity_type, entity_id, summary, metadata, created_at)
       SELECT
         dl.id,
         COALESCE(u.organization_id, $1),
         'email',
         'email.' || dl.status,
         dl.user_id,
         dl.user_id,
         'digest_log',
         dl.id,
         dl.subject || ' -> ' || dl.recipient,
         jsonb_build_object(
           'period', dl.period,
           'recipient', dl.recipient,
           'status', dl.status,
           'summaryHash', dl.summary_hash
         ),
         dl.sent_at
       FROM digest_logs dl
       LEFT JOIN users u ON u.id = dl.user_id
       ON CONFLICT (id) DO NOTHING`,
      [defaultOrgId],
    )
  } finally {
    client.release()
    await pool.end()
  }
}

run().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
