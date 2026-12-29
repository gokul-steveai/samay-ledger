'use client'

import { useState } from 'react'
import { CheckCircle2, Lock, Mail, ShieldCheck, Trash2, Users, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { MetricCard } from '@/components/ui/MetricCard'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { API_ROUTES } from '@/core/config/constants'
import {
  ALL_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROOT_ADMIN_EMAIL,
  type Role,
} from '@/core/config/rbac'
import type { DigestLog } from '@/core/schemas/domain'
import type { ClientUser } from '@/stores/useAuthStore'

export interface HealthStatus {
  ok: boolean
  database?: string
  dbConnected?: boolean
  rootAdminEmail?: string
  aiProvider: string
  aiConfigured: boolean
  emailProvider: string
  emailConfigured: boolean
}

export function AdminOperationsPanel({
  authUser,
  members,
  digestLogs,
  health,
  canAdmin,
  onChangeRole,
  onRemoveUser,
}: {
  authUser: ClientUser | null
  members: Array<ClientUser & { isRootAdmin?: boolean }>
  digestLogs: DigestLog[]
  health: HealthStatus | null
  canAdmin: boolean
  onChangeRole: (email: string, role: Role) => Promise<{ ok: boolean; error?: string }>
  onRemoveUser?: (userId: string) => Promise<{ ok: boolean; error?: string }>
}) {
  const [testingEmail, setTestingEmail] = useState(false)
  const [smtpResult, setSmtpResult] = useState<{ ok: boolean; message: string } | null>(null)

  const rootEmail = health?.rootAdminEmail ?? ROOT_ADMIN_EMAIL
  const adminCount = members.filter((m) => m.role === 'admin' || m.role === 'owner').length
  const roleCounts = ALL_ROLES.map((r) => {
    const count = members.filter((m) => m.role === r).length
    return { role: r, count, pct: members.length > 0 ? (count / members.length) * 100 : 0 }
  })

  const handleTestGmail = async () => {
    setTestingEmail(true)
    setSmtpResult(null)
    try {
      const res = await fetch(API_ROUTES.EMAIL_TEST, { method: 'POST' })
      const data = (await res.json()) as {
        ok?: boolean
        message?: string
        error?: string
      }
      const result = {
        ok: Boolean(data.ok),
        message:
          data.message ??
          data.error ??
          (res.ok ? 'Gmail SMTP verified.' : 'Gmail SMTP verification failed.'),
      }
      setSmtpResult(result)
      if (result.ok) toast.success(result.message)
      else toast.error(result.message)
    } catch {
      toast.error('Unable to reach Gmail verification endpoint')
    } finally {
      setTestingEmail(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Infrastructure & Governance KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Total Members"
          value={String(members.length || 1)}
          sub={`${adminCount || 1} admin`}
        />
        <MetricCard
          label="Database"
          value={(health?.database ?? '...').toUpperCase()}
          sub={health?.dbConnected ? 'Postgres connected' : 'local fallback'}
          color={health?.dbConnected ? 'var(--covered)' : 'var(--warning)'}
        />
        <MetricCard
          label="Email Engine"
          value={(health?.emailProvider ?? '...').toUpperCase()}
          sub={health?.emailConfigured ? 'Gmail SMTP ready' : 'preview fallback'}
          color={health?.emailConfigured ? 'var(--covered)' : 'var(--warning)'}
        />
        <MetricCard
          label="Digests Logged"
          value={String(digestLogs.length)}
          sub={`${digestLogs.filter((l) => l.status === 'sent').length} sent live`}
          color="var(--accent)"
        />
      </div>

      {/* Security & Root Admin Lock Banner */}
      <div
        className="chrono-card flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
      >
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} />
          <div>
            <p className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
              Single Root Admin Protection Active
            </p>
            <p className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {rootEmail} · locked against demotion/deletion · only an Admin can appoint another Admin
            </p>
          </div>
        </div>
        <span
          className="chrono-pill border font-mono-tabular"
          style={{ borderColor: 'var(--accent)', color: 'var(--accent)', background: 'var(--surface)' }}
        >
          DB Trigger + RBAC
        </span>
      </div>

      {/* Member Directory + Role Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="chrono-card lg:col-span-8">
            <h2 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--ink)' }}>
              <Users className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Members
            </h2>
          {members.length === 0 ? (
            <EmptyState
              message={
                authUser
                  ? 'No member rows synced yet. Connect Postgres and run pnpm db:migrate.'
                  : 'Sign in as root admin to manage workspace members.'
              }
            />
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {members.map((m) => {
                const isRoot =
                  Boolean(m.isRootAdmin) || m.email.toLowerCase() === rootEmail.toLowerCase()
                return (
                  <div key={m.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold truncate" style={{ color: 'var(--ink)' }}>
                          {m.name}
                        </p>
                        {isRoot && (
                          <span
                            className="chrono-pill inline-flex items-center gap-1 text-[10px]"
                            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            <Lock className="h-2.5 w-2.5" /> ROOT ADMIN
                          </span>
                        )}
                      </div>
                      <p className="font-mono-tabular text-[11px] truncate" style={{ color: 'var(--ink-muted)' }}>
                        {m.email}
                      </p>
                    </div>
                    {isRoot ? (
                      <span
                        className="font-mono-tabular text-[11px] px-2.5 py-1 rounded-lg border"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        locked
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={m.role}
                          onChange={async (e) => {
                            const next = e.target.value as Role
                            const res = await onChangeRole(m.email, next)
                            if (res.ok) toast.success(`${m.name} → ${ROLE_LABELS[next]}`)
                            else toast.error(res.error ?? 'Role update failed')
                          }}
                          className="rounded-lg border px-2 py-1 text-xs outline-none"
                          style={{
                            background: 'var(--canvas)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--ink)',
                          }}
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                        {onRemoveUser && authUser?.id !== m.id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onRemoveUser(m.id)
                              if (res.ok) toast.success(`Removed ${m.name}`)
                              else toast.error(res.error ?? 'Unable to remove user')
                            }}
                            className="chrono-btn-ghost p-1 cursor-pointer"
                            title={`Remove ${m.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="chrono-card lg:col-span-4 space-y-3">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Role Distribution
          </h2>
          {roleCounts.map((r) => (
            <div key={r.role}>
              <div className="flex justify-between text-xs mb-1">
                <span style={{ color: 'var(--ink)' }}>{ROLE_LABELS[r.role]}</span>
                <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                  {r.count}
                </span>
              </div>
              <ProgressBar pct={r.pct} color="var(--accent)" />
              <p className="text-[10px] mt-1" style={{ color: 'var(--ink-muted)' }}>
                {ROLE_DESCRIPTIONS[r.role]}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Gmail SMTP Verification */}
      <div className="chrono-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Mail className="h-5 w-5" style={{ color: 'var(--accent)' }} />
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Gmail SMTP Verification
            </h2>
            <p className="text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
              {smtpResult ? smtpResult.message : 'Test server-side Gmail App Password connection.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {smtpResult &&
            (smtpResult.ok ? (
              <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--covered)' }} />
            ) : (
              <XCircle className="h-4 w-4" style={{ color: 'var(--danger)' }} />
            ))}
          <button
            type="button"
            disabled={testingEmail || !canAdmin}
            onClick={() => void handleTestGmail()}
            className="chrono-btn-primary px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-45"
          >
            {testingEmail ? 'Verifying...' : 'Verify Gmail SMTP'}
          </button>
        </div>
      </div>

      {/* Delivery Audit Log */}
      <div className="chrono-card">
        <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
          Report Delivery Audit Log
        </h2>
        {digestLogs.length === 0 ? (
          <EmptyState message="No email reports sent or previewed yet." />
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {digestLogs.slice(0, 10).map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="truncate" style={{ color: 'var(--ink)' }}>
                  {log.subject} → <span style={{ color: 'var(--ink-muted)' }}>{log.recipient}</span>
                </span>
                <span
                  className="chrono-pill uppercase shrink-0"
                  style={{
                    background: log.status === 'sent' ? 'var(--covered-soft)' : 'var(--accent-soft)',
                    color: log.status === 'sent' ? 'var(--covered)' : 'var(--accent)',
                  }}
                >
                  {log.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
