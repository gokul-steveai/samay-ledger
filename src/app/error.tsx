'use client'

import { useEffect } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[Chrono ErrorBoundary]', error)
  }, [error])

  return (
    <div className="mx-auto max-w-md py-16">
      <div className="chrono-card text-center space-y-4">
        <div
          className="mx-auto grid h-11 w-11 place-items-center rounded-xl"
          style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
            Something went wrong
          </h1>
          <p className="text-xs mt-1 font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            {error.message || 'An unexpected error occurred in this view.'}
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="chrono-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Try again
        </button>
      </div>
    </div>
  )
}
