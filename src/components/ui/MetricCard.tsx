export function MetricCard({
  label,
  value,
  sub,
  color = 'var(--ink)',
}: {
  label: string
  value: string
  sub?: string
  color?: string
}) {
  return (
    <div className="chrono-card">
      <p
        className="text-[10px] font-mono-tabular uppercase tracking-wider"
        style={{ color: 'var(--ink-muted)' }}
      >
        {label}
      </p>
      <p
        className="font-mono-tabular text-2xl font-semibold mt-1"
        style={{ color }}
      >
        {value}
      </p>
      {sub && (
        <p
          className="font-mono-tabular text-[11px] mt-0.5"
          style={{ color: 'var(--ink-muted)' }}
        >
          {sub}
        </p>
      )}
    </div>
  )
}
