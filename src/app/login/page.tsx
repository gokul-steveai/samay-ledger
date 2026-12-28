'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowRight, KeyRound, Terminal } from 'lucide-react'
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

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail)
    setPassword('chrono123')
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

        {/* Demo Account Quick Fill */}
        <div className="mt-6 pt-5 border-t" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-mono-tabular uppercase tracking-wider mb-2.5 flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
            <KeyRound className="h-3 w-3" /> demo accounts (password: chrono123)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('owner@chrono.dev')}
              className="chrono-btn-ghost px-3 py-2 text-xs font-mono-tabular cursor-pointer text-left"
            >
              <span className="block font-semibold" style={{ color: 'var(--accent)' }}>owner</span>
              <span className="opacity-70 truncate block">owner@chrono.dev</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('member@chrono.dev')}
              className="chrono-btn-ghost px-3 py-2 text-xs font-mono-tabular cursor-pointer text-left"
            >
              <span className="block font-semibold" style={{ color: 'var(--covered)' }}>member</span>
              <span className="opacity-70 truncate block">member@chrono.dev</span>
            </button>
          </div>
        </div>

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
