'use client'

import { Command, Menu, Play, Square } from 'lucide-react'
import { formatDuration, formatStopwatch } from '@/core/utils/date'

interface TopHeaderProps {
  pageLabel: string
  isAdminView: boolean
  loggedMinutes: number
  targetMinutes: number
  syncStatus: string
  syncError: string | null
  liveElapsedMs: number | null
  canWriteSessions: boolean
  onOpenMobileMenu: () => void
  onOpenCommand: () => void
  onToggleTimer: () => void
}

export function TopHeader({
  pageLabel,
  isAdminView,
  loggedMinutes,
  targetMinutes,
  syncStatus,
  syncError,
  liveElapsedMs,
  canWriteSessions,
  onOpenMobileMenu,
  onOpenCommand,
  onToggleTimer,
}: TopHeaderProps) {
  const syncLabel =
    syncStatus === 'syncing'
      ? 'Syncing'
      : syncStatus === 'synced'
        ? 'Live'
        : syncStatus === 'error'
          ? 'Sync error'
          : 'Connecting'

  return (
    <header
      className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b px-4 sm:px-6 backdrop-blur-xl"
      style={{ background: 'var(--surface-glass)', borderColor: 'var(--border)' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="md:hidden grid h-8 w-8 place-items-center rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              {pageLabel}
            </p>
            {isAdminView ? (
              <span
                className="hidden sm:inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                Admin View
              </span>
            ) : (
              <span
                className="hidden sm:inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                Personal
              </span>
            )}
          </div>
          <p
            className="hidden sm:block font-mono-tabular text-[11px]"
            style={{ color: 'var(--ink-muted)' }}
          >
            {formatDuration(loggedMinutes)} / {formatDuration(targetMinutes)} this week
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenCommand}
        className="hidden lg:flex items-center justify-between gap-8 w-72 rounded-lg border px-3 py-1.5 text-xs cursor-pointer transition-colors"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <span className="flex items-center gap-2">
          <Command className="h-3.5 w-3.5" />
          Search or quick action...
        </span>
        <kbd className="dev-kbd">⌘K</kbd>
      </button>

      <div className="flex items-center gap-2 shrink-0">
        <span
          className="hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]"
          style={{
            borderColor: 'var(--border)',
            color: syncStatus === 'error' ? 'var(--danger)' : 'var(--ink-muted)',
          }}
          title={syncError ?? `PostgreSQL: ${syncLabel}`}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              background: syncStatus === 'error' ? 'var(--danger)' : 'var(--covered)',
            }}
          />
          {syncLabel}
        </span>

        {liveElapsedMs !== null && (
          <span
            className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
            style={{
              borderColor: 'var(--accent)',
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
            aria-label="Active shift stopwatch"
          >
            <span
              className="h-1.5 w-1.5 rounded-full animate-pulse"
              style={{ background: 'var(--accent)' }}
            />
            {formatStopwatch(liveElapsedMs)}
          </span>
        )}

        <button
          type="button"
          disabled={!canWriteSessions}
          onClick={onToggleTimer}
          className="chrono-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-45"
        >
          {liveElapsedMs !== null ? (
            <>
              <Square className="h-3 w-3 fill-current" />
              <span>Clock Out</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3 fill-current" />
              <span>Clock In</span>
            </>
          )}
        </button>
      </div>
    </header>
  )
}
