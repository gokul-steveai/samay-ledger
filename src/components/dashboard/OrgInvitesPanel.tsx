'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Building2, MailPlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { API_ROUTES } from '@/core/config/constants'
import { ALL_ROLES, ROLE_LABELS, type Role } from '@/core/config/rbac'

interface OrganizationRow {
  id: string
  name: string
  slug: string
  memberCount: number
}

interface InvitationRow {
  id: string
  organizationId: string
  organizationName: string
  email: string
  role: string
  expiresAt: number
  acceptedAt: number | null
  revokedAt: number | null
}

export function OrgInvitesPanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [orgs, setOrgs] = useState<OrganizationRow[]>([])
  const [invites, setInvites] = useState<InvitationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [nowMs] = useState(() => Date.now())

  const [newOrgName, setNewOrgName] = useState('')
  const [creatingOrg, setCreatingOrg] = useState(false)

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<Role>('member')
  const [inviteOrgId, setInviteOrgId] = useState('')
  const [sendingInvite, setSendingInvite] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const invRes = await fetch(API_ROUTES.ADMIN_INVITATIONS, { cache: 'no-store' })
      const invJson = (await invRes.json()) as {
        invitations?: InvitationRow[]
        error?: string
      }
      if (invRes.ok) {
        setInvites(invJson.invitations ?? [])
      }

      if (isSuperAdmin) {
        const orgRes = await fetch(API_ROUTES.ADMIN_ORGANIZATIONS, { cache: 'no-store' })
        const orgJson = (await orgRes.json()) as {
          organizations?: OrganizationRow[]
          error?: string
        }
        if (orgRes.ok) {
          const list = orgJson.organizations ?? []
          setOrgs(list)
          if (!inviteOrgId && list[0]) setInviteOrgId(list[0].id)
        }
      }
    } catch {
      toast.error('Unable to load organizations and invitations')
    } finally {
      setLoading(false)
    }
  }, [inviteOrgId, isSuperAdmin])

  useEffect(() => {
    let active = true
    Promise.all([
      fetch(API_ROUTES.ADMIN_INVITATIONS, { cache: 'no-store' }).then((res) =>
        res.json().then((json) => ({ ok: res.ok, json })),
      ),
      isSuperAdmin
        ? fetch(API_ROUTES.ADMIN_ORGANIZATIONS, { cache: 'no-store' }).then((res) =>
            res.json().then((json) => ({ ok: res.ok, json })),
          )
        : Promise.resolve(null),
    ])
      .then(([invResult, orgResult]) => {
        if (!active) return
        if (invResult.ok) {
          setInvites((invResult.json as { invitations?: InvitationRow[] }).invitations ?? [])
        }
        if (orgResult && orgResult.ok) {
          const list =
            (orgResult.json as { organizations?: OrganizationRow[] }).organizations ?? []
          setOrgs(list)
          setInviteOrgId((prev) => prev || list[0]?.id || '')
        }
      })
      .catch(() => {
        if (active) toast.error('Unable to load organizations and invitations')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isSuperAdmin])

  const handleCreateOrg = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!newOrgName.trim()) return
    setCreatingOrg(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_ORGANIZATIONS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newOrgName.trim() }),
      })
      const json = (await res.json()) as {
        organization?: OrganizationRow
        error?: string
      }
      if (!res.ok || !json.organization) {
        toast.error(json.error ?? 'Failed to create organization')
        return
      }
      toast.success(`Created organization ${json.organization.name}`)
      setNewOrgName('')
      await loadData()
    } catch {
      toast.error('Network error creating organization')
    } finally {
      setCreatingOrg(false)
    }
  }

  const handleSendInvite = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSendingInvite(true)
    setPreviewUrl(null)
    try {
      const res = await fetch(API_ROUTES.ADMIN_INVITATIONS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          ...(isSuperAdmin && inviteOrgId ? { organizationId: inviteOrgId } : {}),
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        message?: string
        previewUrl?: string
        error?: string
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Failed to send invitation')
        return
      }
      toast.success(json.message ?? 'Invitation sent')
      setInviteEmail('')
      if (json.previewUrl) setPreviewUrl(json.previewUrl)
      await loadData()
    } catch {
      toast.error('Network error sending invitation')
    } finally {
      setSendingInvite(false)
    }
  }

  const handleRevoke = async (id: string) => {
    try {
      const res = await fetch(
        `${API_ROUTES.ADMIN_INVITATIONS}?id=${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      )
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to revoke invitation')
        return
      }
      toast.success('Invitation revoked')
      await loadData()
    } catch {
      toast.error('Network error revoking invitation')
    }
  }

  const getStatus = (row: InvitationRow): string => {
    if (row.acceptedAt) return 'accepted'
    if (row.revokedAt) return 'revoked'
    if (row.expiresAt <= nowMs) return 'expired'
    return 'pending'
  }

  return (
    <div className="space-y-4">
      {isSuperAdmin && (
        <div className="chrono-card space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Organizations (Super Admin)
            </h2>
          </div>

          <form onSubmit={handleCreateOrg} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              minLength={2}
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="New organization name (e.g. Acme Corp)"
              className="flex-1 min-w-[220px] rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                background: 'var(--canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            />
            <button
              type="submit"
              disabled={creatingOrg}
              className="chrono-btn-primary px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
            >
              {creatingOrg ? 'Creating...' : 'Create Organization'}
            </button>
          </form>

          {orgs.length > 0 && (
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {orgs.map((org) => (
                <div
                  key={org.id}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold" style={{ color: 'var(--ink)' }}>
                      {org.name}
                    </div>
                    <div
                      className="font-mono-tabular text-[11px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      slug: {org.slug}
                    </div>
                  </div>
                  <span
                    className="chrono-pill font-mono-tabular"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    {org.memberCount} {org.memberCount === 1 ? 'member' : 'members'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSendInvite} className="chrono-card space-y-3">
        <div className="flex items-center gap-2">
          <MailPlus className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Invite User to Organization
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="teammate@company.com"
            className="rounded-lg border px-3 py-2 text-xs font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />

          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as Role)}
            className="rounded-lg border px-2.5 py-2 text-xs outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          >
            {ALL_ROLES.filter((r) => r !== 'owner').map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>

          {isSuperAdmin && orgs.length > 0 && (
            <select
              value={inviteOrgId}
              onChange={(e) => setInviteOrgId(e.target.value)}
              className="rounded-lg border px-2.5 py-2 text-xs outline-none"
              style={{
                background: 'var(--canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="submit"
            disabled={sendingInvite}
            className="chrono-btn-primary px-3 py-2 text-xs cursor-pointer disabled:opacity-50"
          >
            {sendingInvite ? 'Sending...' : 'Send Invite'}
          </button>
        </div>

        {previewUrl && (
          <div
            className="rounded-lg border p-2.5 text-xs"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-muted)',
            }}
          >
            Local preview invite link:{' '}
            <Link
              href={previewUrl}
              className="underline font-mono-tabular break-all"
              style={{ color: 'var(--accent)' }}
            >
              {previewUrl}
            </Link>
          </div>
        )}
      </form>

      <div className="chrono-card overflow-x-auto">
        <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
          Invitations
        </h2>
        {loading && invites.length === 0 ? (
          <EmptyState message="Loading invitations..." />
        ) : invites.length === 0 ? (
          <EmptyState message="No invitations sent yet." />
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b font-mono-tabular text-[11px] uppercase tracking-wider"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 px-3">Organization</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {invites.map((inv) => {
                const status = getStatus(inv)
                return (
                  <tr key={inv.id}>
                    <td
                      className="py-2.5 pr-3 font-mono-tabular"
                      style={{ color: 'var(--ink)' }}
                    >
                      {inv.email}
                    </td>
                    <td className="py-2.5 px-3" style={{ color: 'var(--ink-muted)' }}>
                      {inv.organizationName}
                    </td>
                    <td className="py-2.5 px-3" style={{ color: 'var(--ink-muted)' }}>
                      {ROLE_LABELS[inv.role as Role] ?? inv.role}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className="chrono-pill uppercase text-[10px]"
                        style={{
                          background:
                            status === 'accepted'
                              ? 'var(--covered-soft)'
                              : status === 'pending'
                                ? 'var(--accent-soft)'
                                : 'var(--warning-soft)',
                          color:
                            status === 'accepted'
                              ? 'var(--covered)'
                              : status === 'pending'
                                ? 'var(--accent)'
                                : 'var(--warning)',
                        }}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(inv.id)}
                          className="chrono-btn-ghost inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" /> Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
