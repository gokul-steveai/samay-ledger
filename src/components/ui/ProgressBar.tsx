export function ProgressBar({
  pct,
  color = 'var(--accent)',
  heightClass = 'h-1.5',
}: {
  pct: number
  color?: string
  heightClass?: string
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)))
  return (
    <div
      className={`${heightClass} w-full rounded-full overflow-hidden`}
      style={{ background: 'var(--border)' }}
    >
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${clamped}%`, background: color }}
      />
    </div>
  )
}
