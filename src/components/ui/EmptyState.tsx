export function EmptyState({ message }: { message: string }) {
  return (
    <p
      className="py-5 text-center font-mono-tabular text-xs"
      style={{ color: 'var(--ink-muted)' }}
    >
      {message}
    </p>
  )
}
