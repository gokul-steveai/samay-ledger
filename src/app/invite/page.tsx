'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { ArrowRight, Building2, MailWarning } from 'lucide-react'
import { toast } from 'sonner'
import { API_ROUTES } from '@/core/config/constants'
import { ROLE_LABELS, type Role } from '@/core/config/rbac'
import { useAuthStore } from '@/stores/useAuthStore'

interface InviteDetails {
  email: string
  role: Role
  organizationName: string
  expiresAt: number
}

function InviteForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''
  const hydrateAuth = useAuthStore((s) => s.hydrate)

  const [loading, setLoading] = useState(Boolean(token))
  const [error, setError] = useState<string | null>(
    token ? null : 'Invitation link is missing a token.',
  )
  const [invite, setInvite] = useState<InviteDetails | null>(null)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) return
    let active = true
    fetch(`${API_ROUTES.AUTH_INVITE}?token=${encodeURIComponent(token)}`, {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((json: { invitation?: InviteDetails; error?: string }) => {
        if (!active) return
        if (!json.invitation) {
          setError(json.error ?? 'Invitation link is invalid or expired.')
          return
        }
        setInvite(json.invitation)
      })
      .catch(() => {
        if (active) setError('Unable to validate invitation link.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  const handleAccept = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch(API_ROUTES.AUTH_INVITE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, name, password }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to accept invitation')
        return
      }
      await hydrateAuth()
      toast.success('Invitation accepted')
      router.replace('/')
    } catch {
      toast.error('Network error accepting invitation')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="chrono-card p-6 sm:p-8 text-center text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
        Validating invitation...
      </div>
    )
  }

  if (error || !invite) {
    return (
      <div className="chrono-card p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 place-items-center rounded-xl border"
            style={{
              background: 'var(--warning-soft)',
              borderColor: 'var(--border)',
              color: 'var(--warning)',
            }}
          >
            <MailWarning className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
              Invitation unavailable
            </h1>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {error ?? 'This link can no longer be used.'}
            </p>
          </div>
        </div>
        <Link
          href="/login"
          className="block w-full rounded-lg border py-2.5 text-center text-sm font-medium"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
        >
          Back to sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="chrono-card p-6 sm:p-8">
      <div className="flex items-center gap-3 mb-6">
        <div
          className="grid h-10 w-10 place-items-center rounded-xl border"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--border)',
            color: 'var(--accent)',
          }}
        >
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
            Join {invite.organizationName}
          </h1>
          <p className="text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            {invite.email} · {ROLE_LABELS[invite.role] ?? invite.role}
          </p>
        </div>
      </div>

      <form onSubmit={handleAccept} className="space-y-4">
        <label className="block">
          <span
            className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1.5"
            style={{ color: 'var(--ink-muted)' }}
          >
            full name
          </span>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Morgan"
            className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
        </label>

        <label className="block">
          <span
            className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1.5"
            style={{ color: 'var(--ink-muted)' }}
          >
            password
          </span>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 6 characters"
            className="w-full rounded-lg border px-3 py-2.5 text-sm font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="chrono-btn-primary w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm cursor-pointer disabled:opacity-50"
        >
          <span>{submitting ? 'Joining...' : 'Accept & join'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  )
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <div className="chrono-card p-6 sm:p-8 text-center text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
          Loading invitation...
        </div>
      }
    >
      <InviteForm />
    </Suspense>
  )
}
