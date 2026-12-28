'use client'

import type { ComponentType } from 'react'

export interface TabOption<T extends string> {
  value: T
  label: string
  icon?: ComponentType<{ className?: string }>
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  fullWidth = false,
}: {
  options: readonly TabOption<T>[]
  value: T
  onChange: (next: T) => void
  fullWidth?: boolean
}) {
  return (
    <div
      className={
        fullWidth
          ? 'grid gap-1 rounded-xl border p-1'
          : 'inline-flex gap-1 rounded-xl border p-1'
      }
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--border)',
        gridTemplateColumns: fullWidth
          ? `repeat(${options.length}, minmax(0, 1fr))`
          : undefined,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value
        const Icon = opt.icon
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer"
            style={{
              background: active ? 'var(--accent-soft)' : 'transparent',
              color: active ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
