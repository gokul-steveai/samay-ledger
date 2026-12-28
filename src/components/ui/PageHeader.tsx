import type { ReactNode } from 'react'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <p
            className="font-mono-tabular text-[11px] uppercase tracking-wider"
            style={{ color: 'var(--accent)' }}
          >
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-semibold mt-0.5" style={{ color: 'var(--ink)' }}>
          {title}
        </h1>
        {description && (
          <p className="text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  )
}
