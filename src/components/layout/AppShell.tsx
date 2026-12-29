'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import {
  Activity,
  CalendarDays,
  CalendarRange,
  Command,
  LayoutDashboard,
  LogIn,
  LogOut,
  Palette,
  Palmtree,
  Play,
  Settings,
  ShieldCheck,
  Square,
  Terminal,
} from 'lucide-react'
import { toast } from 'sonner'
import { BRAND } from '@/core/config/brand'
import { NAV_LABELS, ROUTES } from '@/core/config/constants'
import { ROLE_LABELS } from '@/core/config/rbac'
import { THEME_PRESETS } from '@/core/config/themes'
import {
  computeWeekSummary,
  formatDuration,
  formatStopwatch,
  getTodayKey,
} from '@/core/utils/date'
import { useChronoStore } from '@/stores/useChronoStore'
import { useAuthStore } from '@/stores/useAuthStore'

const NAV_ITEMS = [
  { href: ROUTES.HOME, label: NAV_LABELS.WEEK, slug: 'week', icon: CalendarRange },
  { href: ROUTES.DASHBOARD, label: NAV_LABELS.DASHBOARD, slug: 'dashboard', icon: LayoutDashboard },
  { href: ROUTES.MONTHLY, label: NAV_LABELS.MONTH, slug: 'month', icon: CalendarDays },
  { href: ROUTES.LEAVE, label: NAV_LABELS.LEAVE, slug: 'leave', icon: Palmtree },
  { href: ROUTES.INSIGHTS, label: NAV_LABELS.REPORTS, slug: 'reports', icon: Activity },
  { href: ROUTES.SETTINGS, label: NAV_LABELS.SETTINGS, slug: 'settings', icon: Settings },
]

const PUBLIC_AUTH_PATHS = ['/login', '/signup', '/verify-email', '/invite']

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const isPublicAuthPage = PUBLIC_AUTH_PATHS.some(
    (publicPath) => pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  )
  const hydrated = useChronoStore((s) => s.hydrated)
  const syncStatus = useChronoStore((s) => s.syncStatus)
  const syncError = useChronoStore((s) => s.syncError)
  const sessions = useChronoStore((s) => s.sessions)
  const leaves = useChronoStore((s) => s.leaves)
  const settings = useChronoStore((s) => s.settings)
  const activeWeekStartKey = useChronoStore((s) => s.activeWeekStartKey)
  const setCommandOpen = useChronoStore((s) => s.setCommandOpen)
  const setThemeStudioOpen = useChronoStore((s) => s.setThemeStudioOpen)
  const checkInNow = useChronoStore((s) => s.checkInNow)
  const checkOutLive = useChronoStore((s) => s.checkOutLive)
  const shiftWeek = useChronoStore((s) => s.shiftWeek)
  const jumpToToday = useChronoStore((s) => s.jumpToToday)
  const authHydrated = useAuthStore((s) => s.hydrated)
  const authUser = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const canWriteSessions = useAuthStore((s) => s.can('sessions:write'))
  const canAdmin = useAuthStore((s) => s.can('members:manage'))

  useEffect(() => {
    if (!isPublicAuthPage && authHydrated && !authUser) {
      router.replace('/login')
    }
  }, [authHydrated, authUser, isPublicAuthPage, router])

  const visibleNavItems = canAdmin
    ? [...NAV_ITEMS, { href: ROUTES.ADMIN, label: NAV_LABELS.ADMIN, slug: 'admin', icon: ShieldCheck }]
    : NAV_ITEMS

  const [nowMs, setNowMs] = useState(() => Date.now())
  const liveSession = sessions.find((s) => s.endAt === null) ?? null

  useEffect(() => {
    if (!liveSession) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [liveSession])

  // Developer keyboard shortcuts (disabled while typing inside inputs)
  useEffect(() => {
    if (isPublicAuthPage || !authUser) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return

      const k = e.key.toLowerCase()
      if (k === 'c') {
        if (!useAuthStore.getState().can('sessions:write')) {
          toast.error('Read-only role cannot modify sessions')
          return
        }
        e.preventDefault()
        if (useChronoStore.getState().sessions.some((s) => s.endAt === null)) {
          void useChronoStore.getState().checkOutLive().then((done) => {
            if (done) toast.success(`checked out · ${formatDuration(done.durationMinutes)}`)
          })
        } else {
          void useChronoStore.getState().checkInNow().then(() => {
            toast.success('checked in · timer active')
          })
        }
      } else if (k === 't') {
        e.preventDefault()
        jumpToToday()
      } else if (e.key === '[') {
        e.preventDefault()
        shiftWeek(-1)
      } else if (e.key === ']') {
        e.preventDefault()
        shiftWeek(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [authUser, isPublicAuthPage, jumpToToday, shiftWeek])

  if (isPublicAuthPage) {
    return (
      <div className="dev-canvas flex min-h-screen w-full items-center justify-center px-4 py-8" style={{ color: 'var(--ink)' }}>
        <main className="w-full max-w-md">{children}</main>
      </div>
    )
  }

  if (!authHydrated || !authUser) {
    return (
      <div className="dev-canvas flex min-h-screen w-full items-center justify-center px-4" style={{ color: 'var(--ink-muted)' }}>
        <p className="font-mono-tabular text-xs">Verifying session...</p>
      </div>
    )
  }

  const todayKey = hydrated ? getTodayKey() : activeWeekStartKey
  const summary = computeWeekSummary(
    activeWeekStartKey,
    sessions,
    leaves,
    settings,
    todayKey,
    nowMs,
  )

  const currentNav =
    visibleNavItems.find((i) => (i.href === '/' ? pathname === '/' : pathname.startsWith(i.href))) ??
    NAV_ITEMS[0]!

  const handleQuickToggle = async () => {
    if (liveSession) {
      const done = await checkOutLive()
      if (done) toast.success(`checked out · ${formatDuration(done.durationMinutes)}`)
    } else {
      await checkInNow()
      toast.success('checked in · timer active')
    }
  }

  return (
    <div className="dev-canvas flex min-h-screen w-full" style={{ color: 'var(--ink)' }}>
      {/* Slim Developer Activity Rail (56px desktop) */}
      <aside
        className="hidden md:flex md:w-14 md:flex-col md:items-center md:fixed md:inset-y-0 md:left-0 z-30 border-r py-3 justify-between"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        aria-label="Activity rail"
      >
        <div className="flex flex-col items-center gap-4 w-full">
          <Link
            href="/"
            title={`${BRAND.name} - ${BRAND.tagline}`}
            aria-label={`${BRAND.name} home`}
            className="grid h-8 w-8 place-items-center rounded-lg border"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--border)',
              color: 'var(--accent)',
            }}
          >
            <Terminal className="h-4 w-4" />
          </Link>

          <nav className="flex flex-col items-center gap-1 w-full" aria-label="Primary navigation">
            {visibleNavItems.map((item) => {
              const active =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  className="relative grid h-9 w-9 place-items-center rounded-lg transition-colors"
                  style={{
                    color: active ? 'var(--ink)' : 'var(--ink-muted)',
                    background: active ? 'var(--surface-elevated)' : 'transparent',
                  }}
                >
                  {active && (
                    <span
                      className="absolute -left-2.5 top-2 bottom-2 w-0.5 rounded-r"
                      style={{ background: 'var(--accent)' }}
                    />
                  )}
                  <Icon className="h-4 w-4" />
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title="Command Palette (⌘K)"
            aria-label="Open command palette"
            className="grid h-9 w-9 place-items-center rounded-lg cursor-pointer transition-colors hover:opacity-100 opacity-75"
            style={{ color: 'var(--ink-muted)' }}
          >
            <Command className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setThemeStudioOpen(true)}
            title="Theme Studio"
            aria-label="Open Theme Studio"
            className="grid h-9 w-9 place-items-center rounded-lg cursor-pointer relative"
            style={{ color: 'var(--ink-muted)' }}
          >
            <Palette className="h-4 w-4" />
            <span
              className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full"
              style={{ background: 'var(--accent)' }}
            />
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col md:pl-14 min-w-0 pb-20 md:pb-8">
        {/* Slim 46px Top Command Bar */}
        <header
          className="sticky top-0 z-20 flex h-11 items-center justify-between gap-3 border-b px-4 sm:px-6 backdrop-blur-xl"
          style={{ background: 'var(--surface-glass)', borderColor: 'var(--border)' }}
        >
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0 font-mono-tabular text-xs">
            <span style={{ color: 'var(--accent)' }}>chrono</span>
            <span style={{ color: 'var(--ink-muted)' }}>/</span>
            <span className="truncate font-medium" style={{ color: 'var(--ink)' }}>
              {currentNav.slug}
            </span>
            <span className="hidden sm:inline" style={{ color: 'var(--ink-muted)' }}>
              ·
            </span>
            <span className="hidden sm:inline text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {formatDuration(summary.totalLoggedMinutes)} /{' '}
              {formatDuration(summary.totalEffectiveTargetMinutes)}
            </span>
          </div>

          {/* Center Search / Command Pill */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden lg:flex items-center justify-between gap-8 w-80 rounded-lg border px-3 py-1 text-xs cursor-pointer transition-colors"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink-muted)',
            }}
          >
            <span className="flex items-center gap-2">
              <Command className="h-3 w-3" />
              Jump or log time...
            </span>
            <span className="flex items-center gap-1">
              <kbd className="dev-kbd">⌘K</kbd>
            </span>
          </button>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {liveSession && (
              <span
                className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                style={{
                  borderColor: 'var(--accent)',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
                aria-label="Live session stopwatch"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full animate-pulse"
                  style={{ background: 'var(--accent)' }}
                />
                {formatStopwatch(nowMs - liveSession.startAt)}
              </span>
            )}

            {authUser ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <span
                  className="font-mono-tabular text-[10px] uppercase px-2 py-0.5 rounded-full border"
                  style={{
                    borderColor: 'var(--border-strong)',
                    background: 'var(--surface-elevated)',
                    color: 'var(--ink)',
                  }}
                  title={authUser.email}
                >
                  {ROLE_LABELS[authUser.role]}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await logout()
                    toast.success('Signed out')
                    router.replace('/login')
                  }}
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <LogIn className="h-3 w-3" />
                <span>Sign in</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setThemeStudioOpen(true)}
              className="md:hidden p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              aria-label="Theme Studio"
            >
              <Palette className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={!canWriteSessions}
              onClick={handleQuickToggle}
              className="chrono-btn-primary inline-flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer disabled:opacity-45"
            >
              {liveSession ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" />
                  <span>Start</span>
                </>
              )}
              <kbd className="hidden sm:inline-flex items-center justify-center rounded px-1 text-[10px] font-mono-tabular opacity-75 border border-current/25">
                C
              </kbd>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1180px] px-4 sm:px-8 pt-6 sm:pt-8 min-w-0">
          {children}
        </main>
      </div>

      {/* Desktop IDE Status Bar Footer (28px) */}
      <footer
        className="hidden md:flex fixed bottom-0 left-14 right-0 z-20 h-7 items-center justify-between border-t px-4 font-mono-tabular text-[11px]"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="flex items-center gap-4">
          <span
            className="inline-flex items-center gap-1.5"
            title={syncError ?? undefined}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                background:
                  syncStatus === 'error' ? '#ef4444' : 'var(--accent)',
              }}
            />
            {syncStatus === 'syncing'
              ? 'PostgreSQL · syncing...'
              : syncStatus === 'synced'
                ? 'PostgreSQL · synced'
                : syncStatus === 'error'
                  ? 'PostgreSQL · sync error'
                  : 'PostgreSQL · connecting...'}
          </span>
          <span>theme:{THEME_PRESETS[settings.themePresetId].id}</span>
          <span>
            {summary.deltaMinutes >= 0
              ? `+${formatDuration(summary.deltaMinutes)} ahead`
              : `${formatDuration(summary.deltaMinutes)} remaining`}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <kbd className="dev-kbd">C</kbd> timer
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="dev-kbd">T</kbd> today
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="dev-kbd">[</kbd>
            <kbd className="dev-kbd">]</kbd> week
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="dev-kbd">⌘K</kbd> palette
          </span>
        </div>
      </footer>

      {/* Mobile Bottom Dock */}
      <nav
        className="md:hidden fixed bottom-3 inset-x-3 z-30 flex items-center justify-around rounded-2xl border px-1 py-1.5 backdrop-blur-xl shadow-2xl"
        style={{ background: 'var(--surface-glass)', borderColor: 'var(--border-strong)' }}
        aria-label="Mobile navigation"
      >
        {visibleNavItems.map((item) => {
          const active =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-medium"
              style={{
                color: active ? 'var(--accent)' : 'var(--ink-muted)',
                background: active ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
