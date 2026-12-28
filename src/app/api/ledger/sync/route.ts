import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { AUTH_COOKIE_NAME, verifySessionToken } from '@/adapters/auth/session'
import { LedgerBackupSchema } from '@/core/schemas/domain'
import { getPool, isDatabaseConfigured } from '@/lib/db'

function toEpochMs(value: Date | string | number): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  return new Date(value).getTime()
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const store = await cookies()
  const user = verifySessionToken(store.get(AUTH_COOKIE_NAME)?.value)
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const pool = getPool()
  const [sessionsRes, leavesRes, digestsRes, settingsRes] = await Promise.all([
    pool.query(
      `SELECT id, work_date::text AS work_date, start_at, end_at, duration_minutes, title, category, tags, source, billable, notes, updated_at
       FROM time_sessions WHERE user_id = $1 ORDER BY start_at DESC`,
      [user.id],
    ),
    pool.query(
      `SELECT id, start_date::text AS start_date, end_date::text AS end_date, type, hours_credited, note, updated_at
       FROM leave_entries WHERE user_id = $1 ORDER BY start_date DESC`,
      [user.id],
    ),
    pool.query(
      `SELECT id, period, recipient, subject, sent_at, status, summary_hash
       FROM digest_logs WHERE user_id = $1 ORDER BY sent_at DESC LIMIT 100`,
      [user.id],
    ),
    pool.query(`SELECT profile FROM user_settings WHERE user_id = $1 LIMIT 1`, [
      user.id,
    ]),
  ])

  return NextResponse.json({
    sessions: sessionsRes.rows.map((r) => ({
      id: r.id,
      dateKey: r.work_date,
      startAt: toEpochMs(r.start_at),
      endAt: r.end_at === null ? null : toEpochMs(r.end_at),
      durationMinutes: Number(r.duration_minutes),
      title: r.title,
      category: r.category,
      tags: Array.isArray(r.tags) ? r.tags : [],
      source: r.source,
      billable: Boolean(r.billable),
      notes: r.notes,
      updatedAt: toEpochMs(r.updated_at),
    })),
    leaves: leavesRes.rows.map((r) => ({
      id: r.id,
      startDateKey: r.start_date,
      endDateKey: r.end_date,
      type: r.type,
      hoursCredited: Number(r.hours_credited),
      note: r.note,
      updatedAt: toEpochMs(r.updated_at),
    })),
    digestLogs: digestsRes.rows.map((r) => ({
      id: r.id,
      period: r.period,
      recipient: r.recipient,
      subject: r.subject,
      sentAt: toEpochMs(r.sent_at),
      status: r.status,
      summaryHash: r.summary_hash,
    })),
    settings: settingsRes.rows[0]?.profile ?? null,
  })
}

export async function PUT(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const store = await cookies()
  const user = verifySessionToken(store.get(AUTH_COOKIE_NAME)?.value)
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  try {
    const raw: unknown = await request.json()
    const parsed = LedgerBackupSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid ledger payload', issues: parsed.error.issues },
        { status: 400 },
      )
    }

    const pool = getPool()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('DELETE FROM time_sessions WHERE user_id = $1', [user.id])
      await client.query('DELETE FROM leave_entries WHERE user_id = $1', [user.id])
      await client.query('DELETE FROM digest_logs WHERE user_id = $1', [user.id])

      for (const s of parsed.data.sessions) {
        await client.query(
          `INSERT INTO time_sessions
             (id, user_id, work_date, start_at, end_at, duration_minutes, title, category, tags, source, billable, notes, updated_at)
           VALUES ($1,$2,$3::date,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13)`,
          [
            s.id,
            user.id,
            s.dateKey,
            new Date(s.startAt),
            s.endAt === null ? null : new Date(s.endAt),
            s.durationMinutes,
            s.title,
            s.category,
            JSON.stringify(s.tags),
            s.source,
            s.billable,
            s.notes,
            new Date(s.updatedAt),
          ],
        )
      }

      for (const l of parsed.data.leaves) {
        await client.query(
          `INSERT INTO leave_entries
             (id, user_id, start_date, end_date, type, hours_credited, note, updated_at)
           VALUES ($1,$2,$3::date,$4::date,$5,$6,$7,$8)`,
          [
            l.id,
            user.id,
            l.startDateKey,
            l.endDateKey,
            l.type,
            l.hoursCredited,
            l.note,
            new Date(l.updatedAt),
          ],
        )
      }

      for (const d of parsed.data.digestLogs) {
        await client.query(
          `INSERT INTO digest_logs
             (id, user_id, period, recipient, subject, sent_at, status, summary_hash)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            d.id,
            user.id,
            d.period,
            d.recipient,
            d.subject,
            new Date(d.sentAt),
            d.status,
            d.summaryHash,
          ],
        )
      }

      await client.query(
        `INSERT INTO user_settings (user_id, profile, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (user_id) DO UPDATE SET profile = EXCLUDED.profile, updated_at = NOW()`,
        [user.id, JSON.stringify(parsed.data.settings)],
      )

      await client.query('COMMIT')
      return NextResponse.json({
        ok: true,
        sessions: parsed.data.sessions.length,
        leaves: parsed.data.leaves.length,
      })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  } catch {
    return NextResponse.json({ error: 'Unable to sync ledger' }, { status: 400 })
  }
}
