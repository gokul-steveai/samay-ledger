'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowRight, Terminal } from 'lucide-react'
import { toast } from 'sonner'
import { BRAND } from '@/core/config/brand'
import { useAuthStore } from '@/stores/useAuthStore'

export default function LoginPage() {
  const router = useRouter()
  const login = useAuthStore((s) => s.login)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    const res = await login(email, password)
    setSubmitting(false)
    if (!res.ok) {
      toast.error(res.error ?? 'Sign in failed')
      return
    }
    toast.success('Signed in')
    router.push('/')
  }

  return (
    <div className="mx-auto max-w-md py-8 sm:py-14">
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
              auth / rbac session
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1.5" style={{ color: 'var(--ink-muted)' }}>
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
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1.5" style={{ color: 'var(--ink-muted)' }}>
              password
            </span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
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
    </div>
  )
}
