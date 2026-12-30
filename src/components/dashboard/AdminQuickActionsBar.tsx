import Link from 'next/link'
import { Building2, CheckSquare, ShieldCheck } from 'lucide-react'
import { ROUTES } from '@/core/config/constants'

export function AdminQuickActionsBar() {
  return (
    <section
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3"
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <ShieldCheck className="h-3 w-3" />
          HR Admin
        </span>
        <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          Organization controls
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={ROUTES.APPROVALS}
          className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <CheckSquare className="h-3.5 w-3.5" />
          Approvals Inbox
        </Link>
        <Link
          href={`${ROUTES.ADMIN}?tab=departments`}
          className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <Building2 className="h-3.5 w-3.5" />
          Departments
        </Link>
        <Link
          href={ROUTES.ADMIN}
          className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          HR Admin Console
        </Link>
      </div>
    </section>
  )
}
