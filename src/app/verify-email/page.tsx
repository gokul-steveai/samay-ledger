'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { CheckCircle2, MailWarning, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/useAuthStore'

type VerifyStatus = 'verifying' | 'verified' | 'error'

function VerifyEmailContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''
  const hydrateAuth = useAuthStore((s) => s.hydrate)
  const resendVerification = useAuthStore((s) => s.resendVerification)

  const [status, setStatus] = useState<VerifyStatus>(token ? 'verifying' : 'error')
  const [message, setMessage] = useState<string>(
    token
      ? 'Confirming your verification link...'
      : 'Verification link is missing a token.',
  )
  const [email, setEmail] = useState('')
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (!token) return
    let active = true

    void (async () => {
      try {
        const res = await fetch(
          `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
          { cache: 'no-store' },
        )
        const data = (await res.json()) as { ok?: boolean; error?: string }
        if (!active) return
        if (!res.ok || !data.ok) {
          setStatus('error')
          setMessage(data.error ?? 'Verification link is invalid or expired.')
          return
        }
        await hydrateAuth()
        setStatus('verified')
        setMessage('Your email has been verified. You can now use the workspace.')
      } catch {
        if (!active) return
        setStatus('error')
        setMessage('Unable to verify email address right now.')
      }
    })()

    return () => {
      active = false
    }
  }, [hydrateAuth, token])

  const handleResend = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!email.trim()) return
    setResending(true)
    const res = await resendVerification(email)
    setResending(false)
    if (!res.ok) {
      toast.error(res.error ?? 'Unable to resend verification email')
      return
    }
    toast.success(res.message ?? 'Verification link sent')
  }

  return (
    <div className="chrono-card p-6 sm:p-8">
      <div className="flex items-center gap-3 mb-5">
        <div
          className="grid h-10 w-10 place-items-center rounded-xl border"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--border)',
            color: 'var(--accent)',
          }}
        >
          {status === 'verified' ? (
            <CheckCircle2 className="h-5 w-5" />
          ) : status === 'error' ? (
            <MailWarning className="h-5 w-5" />
          ) : (
            <ShieldCheck className="h-5 w-5" />
          )}
        </div>
        <div>
          <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
            {status === 'verified'
              ? 'Email verified'
              : status === 'error'
                ? 'Verification failed'
                : 'Verifying email'}
          </h1>
          <p className="text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            account activation
          </p>
        </div>
      </div>

      <p className="text-sm leading-relaxed mb-5" style={{ color: 'var(--ink-muted)' }}>
        {message}
      </p>

      {status === 'verified' && (
        <button
          type="button"
          onClick={() => router.replace('/')}
          className="chrono-btn-primary w-full py-2.5 text-sm cursor-pointer"
        >
          Continue to workspace
        </button>
      )}

      {status === 'error' && (
        <form onSubmit={handleResend} className="space-y-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full rounded-lg border px-3 py-2.5 text-sm font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="submit"
            disabled={resending}
            className="chrono-btn-primary w-full py-2.5 text-sm cursor-pointer disabled:opacity-50"
          >
            {resending ? 'Sending link...' : 'Send new verification link'}
          </button>
          <Link
            href="/login"
            className="block w-full rounded-lg border py-2.5 text-center text-sm font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          >
            Back to sign in
          </Link>
        </form>
      )}
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="chrono-card p-6 sm:p-8 text-center text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
          Loading verification...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  )
}
