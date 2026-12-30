'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { ArrowRight, MailWarning, Terminal } from 'lucide-react'
import { toast } from 'sonner'
import { BRAND } from '@/core/config/brand'
import { useAuthStore } from '@/stores/useAuthStore'

function safeNextPath(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith('/') || nextParam.startsWith('//')) {
    return '/'
  }
  return nextParam
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const login = useAuthStore((s) => s.login)
  const resendVerification = useAuthStore((s) => s.resendVerification)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    setNeedsVerification(false)
    const res = await login(email, password)
    setSubmitting(false)
    if (!res.ok) {
      if (res.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true)
      }
      toast.error(res.error ?? 'Sign in failed')
      return
    }
    toast.success('Signed in')
    router.replace(safeNextPath(searchParams.get('next')))
  }

  const handleResend = async () => {
    if (!email.trim()) {
      toast.error('Enter your email address first')
      return
    }
    setResending(true)
    const res = await resendVerification(email)
    setResending(false)
    if (!res.ok) {
      toast.error(res.error ?? 'Unable to resend verification email')
      return
    }
    if (res.previewUrl) setPreviewUrl(res.previewUrl)
    toast.success(res.message ?? 'Verification link sent')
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
          <Terminal className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
            Sign in to {BRAND.name}
          </h1>
          <p className="text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            verified account required
          </p>
        </div>
      </div>

      {needsVerification && (
        <div
          className="mb-4 rounded-lg border p-3 text-xs space-y-2"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink)',
          }}
        >
          <div className="flex items-center gap-2 font-medium">
            <MailWarning className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>Email verification required before signing in.</span>
          </div>
          <button
            type="button"
            disabled={resending}
            onClick={handleResend}
            className="font-semibold underline cursor-pointer disabled:opacity-50"
            style={{ color: 'var(--accent)' }}
          >
            {resending ? 'Sending link...' : 'Resend verification email'}
          </button>
          {previewUrl && (
            <div className="pt-1">
              <Link
                href={previewUrl}
                className="underline break-all font-mono-tabular"
                style={{ color: 'var(--accent)' }}
              >
                {previewUrl}
              </Link>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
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
            placeholder="you@company.com"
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

        <button
          type="submit"
          disabled={submitting}
          className="chrono-btn-primary w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm cursor-pointer disabled:opacity-50"
        >
          <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
        New here?{' '}
        <Link href="/signup" className="font-semibold underline" style={{ color: 'var(--accent)' }}>
          Create an account
        </Link>
      </p>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="chrono-card p-6 sm:p-8 text-center text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
          Loading sign in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
