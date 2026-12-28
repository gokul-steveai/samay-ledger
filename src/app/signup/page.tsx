'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { BRAND } from '@/core/config/brand'
import { useAuthStore } from '@/stores/useAuthStore'

export default function SignupPage() {
  const router = useRouter()
  const signup = useAuthStore((s) => s.signup)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    const res = await signup({ name, email, password, role: 'member' })
    setSubmitting(false)
    if (!res.ok) {
      toast.error(res.error ?? 'Signup failed')
      return
    }
    toast.success('Account created as Member')
    router.push('/')
  }

  return (
    <div className="mx-auto max-w-md py-8 sm:py-12">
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
              rbac / standard member access
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1.5" style={{ color: 'var(--ink-muted)' }}>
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
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1.5" style={{ color: 'var(--ink-muted)' }}>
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
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1.5" style={{ color: 'var(--ink-muted)' }}>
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
            New accounts join as <strong style={{ color: 'var(--ink)' }}>Member</strong>. An Owner or Admin can promote your role inside Settings.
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
    </div>
  )
}
