'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, MailCheck, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { BRAND } from '@/core/config/brand'
import { useAuthStore } from '@/stores/useAuthStore'

export default function SignupPage() {
  const signup = useAuthStore((s) => s.signup)
  const resendVerification = useAuthStore((s) => s.resendVerification)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [verificationState, setVerificationState] = useState<{
    email: string
    message: string
    previewUrl?: string
  } | null>(null)

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    const res = await signup({ name, email, password, role: 'member' })
    setSubmitting(false)
    if (!res.ok) {
      toast.error(res.error ?? 'Signup failed')
      return
    }
    setVerificationState({
      email,
      message:
        res.message ??
        'Account created. Check your inbox for the verification link.',
      previewUrl: res.previewUrl,
    })
    toast.success('Verification link sent')
  }

  const handleResend = async () => {
    if (!verificationState) return
    setResending(true)
    const res = await resendVerification(verificationState.email)
    setResending(false)
    if (!res.ok) {
      toast.error(res.error ?? 'Unable to resend verification email')
      return
    }
    setVerificationState((prev) =>
      prev
        ? {
            ...prev,
            message: res.message ?? prev.message,
            previewUrl: res.previewUrl ?? prev.previewUrl,
          }
        : prev,
    )
    toast.success('Verification email sent')
  }

  if (verificationState) {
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
            <MailCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
              Verify your email
            </h1>
            <p className="text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
              {verificationState.email}
            </p>
          </div>
        </div>

        <p className="text-sm leading-relaxed mb-4" style={{ color: 'var(--ink-muted)' }}>
          {verificationState.message}
        </p>

        {verificationState.previewUrl && (
          <div
            className="rounded-lg border p-3 mb-4 text-xs"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-muted)',
            }}
          >
            <p className="mb-1.5 font-medium" style={{ color: 'var(--ink)' }}>
              Local preview link (SMTP not configured):
            </p>
            <Link
              href={verificationState.previewUrl}
              className="underline break-all font-mono-tabular"
              style={{ color: 'var(--accent)' }}
            >
              {verificationState.previewUrl}
            </Link>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={resending}
            onClick={handleResend}
            className="chrono-btn-primary w-full py-2.5 text-sm cursor-pointer disabled:opacity-50"
          >
            {resending ? 'Sending...' : 'Resend verification email'}
          </button>
          <Link
            href="/login"
            className="w-full rounded-lg border py-2.5 text-center text-sm font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          >
            Back to sign in
          </Link>
        </div>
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
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
            Create {BRAND.name} account
          </h1>
          <p className="text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            email verification required
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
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
            email
          </span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@company.com"
            className="w-full rounded-lg border px-3 py-2.5 text-sm font-mono-tabular outline-none"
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

        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          New accounts join as <strong style={{ color: 'var(--ink)' }}>Member</strong> after verifying your email address.
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="chrono-btn-primary w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm cursor-pointer disabled:opacity-50"
        >
          <span>{submitting ? 'Creating account...' : 'Create account'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
        Already have an account?{' '}
        <Link href="/login" className="font-semibold underline" style={{ color: 'var(--accent)' }}>
          Sign in
        </Link>
      </p>
    </div>
  )
}
