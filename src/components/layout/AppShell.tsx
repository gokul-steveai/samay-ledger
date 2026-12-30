'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { THEME_PRESETS } from '@/core/config/themes'
import { computeWeekSummary, formatDuration, getTodayKey } from '@/core/utils/date'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'
import {
  isRouteActive,
  ORG_NAV,
  PUBLIC_AUTH_PATHS,
  SELF_SERVICE_NAV,
  type NavItem,
} from './navigation'
import { Sidebar } from './Sidebar'
import { TopHeader } from './TopHeader'

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const isPublicAuthPage = PUBLIC_AUTH_PATHS.some(
    (publicPath) => pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  )

  const hydrated = useChronoStore((state) => state.hydrated)
  const syncStatus = useChronoStore((state) => state.syncStatus)
  const syncError = useChronoStore((state) => state.syncError)
  const sessions = useChronoStore((state) => state.sessions)
  const leaves = useChronoStore((state) => state.leaves)
  const holidays = useChronoStore((state) => state.holidays)
  const settings = useChronoStore((state) => state.settings)
  const activeWeekStartKey = useChronoStore((state) => state.activeWeekStartKey)
  const setCommandOpen = useChronoStore((state) => state.setCommandOpen)
  const setThemeStudioOpen = useChronoStore((state) => state.setThemeStudioOpen)
  const checkInNow = useChronoStore((state) => state.checkInNow)
  const checkOutLive = useChronoStore((state) => state.checkOutLive)
  const shiftWeek = useChronoStore((state) => state.shiftWeek)
  const jumpToToday = useChronoStore((state) => state.jumpToToday)

  const authHydrated = useAuthStore((state) => state.hydrated)
  const authUser = useAuthStore((state) => state.user)
  const organizations = useAuthStore((state) => state.organizations)
  const switchOrganization = useAuthStore((state) => state.switchOrganization)
  const logout = useAuthStore((state) => state.logout)
  const canWriteSessions = useAuthStore((state) => state.can('sessions:write'))
  const canAdmin = useAuthStore((state) => state.can('members:manage'))

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const liveSession = sessions.find((session) => session.endAt === null) ?? null

  useEffect(() => {
    if (!isPublicAuthPage && authHydrated && !authUser) {
      router.replace('/login')
    }
  }, [authHydrated, authUser, isPublicAuthPage, router])

  useEffect(() => {
    if (!liveSession) return
    const timerId = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timerId)
  }, [liveSession])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileMenuOpen])

  useEffect(() => {
    if (isPublicAuthPage || !authUser) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return

      const key = event.key.toLowerCase()
      if (key === 'c') {
        if (!useAuthStore.getState().can('sessions:write')) {
          toast.error('Read-only role cannot modify sessions')
          return
        }
        event.preventDefault()
        if (useChronoStore.getState().sessions.some((session) => session.endAt === null)) {
          void useChronoStore.getState().checkOutLive().then((done) => {
            if (done) toast.success(`Clocked out · ${formatDuration(done.durationMinutes)}`)
          })
        } else {
          void useChronoStore.getState().checkInNow().then(() => {
            toast.success('Clocked in · shift timer active')
          })
        }
      } else if (key === 't') {
        event.preventDefault()
        jumpToToday()
      } else if (event.key === '[') {
        event.preventDefault()
        shiftWeek(-1)
      } else if (event.key === ']') {
        event.preventDefault()
        shiftWeek(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [authUser, isPublicAuthPage, jumpToToday, shiftWeek])

  if (isPublicAuthPage) {
    return (
      <div
        className="dev-canvas flex min-h-screen w-full items-center justify-center px-4 py-8"
        style={{ color: 'var(--ink)' }}
      >
        <main className="w-full max-w-md">{children}</main>
      </div>
    )
  }

  if (!authHydrated || !authUser) {
    return (
      <div
        className="dev-canvas flex min-h-screen w-full items-center justify-center px-4"
        style={{ color: 'var(--ink-muted)' }}
      >
        <p className="font-mono-tabular text-xs">Verifying session...</p>
      </div>
    )
  }

  const todayKey = hydrated ? getTodayKey() : activeWeekStartKey
  const holidayDates = new Set(holidays.map((holiday) => holiday.holidayDate))
  const summary = computeWeekSummary(
    activeWeekStartKey,
    sessions,
    leaves,
    settings,
    todayKey,
    nowMs,
    holidayDates,
  )

  const allNavItems = canAdmin ? [...SELF_SERVICE_NAV, ...ORG_NAV] : SELF_SERVICE_NAV
  const currentNav =
    allNavItems.find((item) => isRouteActive(pathname, item.href)) ?? SELF_SERVICE_NAV[0]!
  const isAdminView = ORG_NAV.some((item) => isRouteActive(pathname, item.href))

  const handleQuickToggle = async () => {
    if (liveSession) {
      const done = await checkOutLive()
      if (done) toast.success(`Clocked out · ${formatDuration(done.durationMinutes)}`)
    } else {
      await checkInNow()
      toast.success('Clocked in · shift timer active')
    }
  }

  const handleLogout = () => {
    void logout().then(() => {
      toast.success('Signed out')
      router.replace('/login')
    })
  }

  const mobileDockItems: NavItem[] = [
    SELF_SERVICE_NAV[0]!,
    SELF_SERVICE_NAV[1]!,
    SELF_SERVICE_NAV[2]!,
    SELF_SERVICE_NAV[3]!,
    canAdmin ? ORG_NAV[0]! : SELF_SERVICE_NAV[4]!,
  ]

  const handleSwitchOrg = (organizationId: string) => {
    void switchOrganization(organizationId).then((result) => {
      if (!result.ok) {
        toast.error(result.error ?? 'Failed to switch organization')
        return
      }
      toast.success('Switched organization')
      window.location.reload()
    })
  }

  const sidebarProps = {
    pathname,
    userName: authUser.name,
    userRole: authUser.role,
    activeOrgId: authUser.activeOrgId,
    organizations,
    onSwitchOrg: handleSwitchOrg,
    themeName: THEME_PRESETS[settings.themePresetId].id,
    canAdmin,
    onOpenTheme: () => setThemeStudioOpen(true),
    onLogout: handleLogout,
  }

  return (
    <div className="dev-canvas flex min-h-screen w-full" style={{ color: 'var(--ink)' }}>
      <aside
        className="hidden md:flex md:w-[232px] md:flex-col md:fixed md:inset-y-0 md:left-0 z-30 border-r"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        aria-label="HRMS sidebar"
      >
        <Sidebar {...sidebarProps} />
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <aside
            className="relative z-10 flex w-[260px] max-w-[82vw] flex-col border-r"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            <Sidebar {...sidebarProps} onNavigate={() => setMobileMenuOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col md:pl-[232px] min-w-0 pb-20 md:pb-8">
        <TopHeader
          pageLabel={currentNav.label}
          isAdminView={isAdminView}
          loggedMinutes={summary.totalLoggedMinutes}
          targetMinutes={summary.totalEffectiveTargetMinutes}
          syncStatus={syncStatus}
          syncError={syncError}
          liveElapsedMs={liveSession ? nowMs - liveSession.startAt : null}
          canWriteSessions={canWriteSessions}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommand={() => setCommandOpen(true)}
          onToggleTimer={() => void handleQuickToggle()}
        />

        <main className="mx-auto w-full max-w-[1220px] px-4 sm:px-8 pt-6 sm:pt-8 min-w-0">
          {children}
        </main>
      </div>

      <nav
        className="md:hidden fixed bottom-3 inset-x-3 z-30 flex items-center justify-around rounded-2xl border px-1 py-1.5 backdrop-blur-xl shadow-2xl"
        style={{ background: 'var(--surface-glass)', borderColor: 'var(--border-strong)' }}
        aria-label="Mobile navigation"
      >
        {mobileDockItems.map((item) => {
          const active = isRouteActive(pathname, item.href)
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
