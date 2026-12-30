type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral'

const TONE_STYLES: Record<BadgeTone, { background: string; color: string; borderColor?: string }> = {
  success: { background: 'var(--covered-soft)', color: 'var(--covered)' },
  warning: { background: 'var(--warning-soft)', color: 'var(--warning)' },
  danger: { background: 'var(--accent-soft)', color: 'var(--danger)' },
  neutral: {
    background: 'var(--surface-elevated)',
    color: 'var(--ink-muted)',
    borderColor: 'var(--border)',
  },
}

const STATUS_TONE_MAP: Record<string, BadgeTone> = {
  approved: 'success',
  active: 'success',
  pending: 'warning',
  onboarding: 'warning',
  on_leave: 'warning',
  rejected: 'danger',
  exited: 'danger',
}

export function StatusBadge({
  status,
  label,
}: {
  status: string
  label?: string
}) {
  const tone = STATUS_TONE_MAP[status] ?? 'neutral'
  const style = TONE_STYLES[tone]
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${
        tone === 'neutral' ? 'border' : ''
      }`}
      style={style}
    >
      {label ?? status.replace('_', ' ')}
    </span>
  )
}
