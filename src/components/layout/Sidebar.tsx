'use client'

import Link from 'next/link'
import { Building2, LogOut, Palette } from 'lucide-react'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { BRAND } from '@/core/config/brand'
import { ROUTES } from '@/core/config/constants'
import { ROLE_LABELS, type Role } from '@/core/config/rbac'
import {
  isRouteActive,
  ORG_NAV,
  SELF_SERVICE_NAV,
  type NavItem,
} from './navigation'

interface SidebarProps {
  pathname: string
  userName: string
  userRole: Role
  themeName: string
  canAdmin: boolean
  onOpenTheme: () => void
  onLogout: () => void
  onNavigate?: () => void
}

function SidebarNavGroup({
  items,
  pathname,
  onNavigate,
}: {
  items: NavItem[]
  pathname: string
  onNavigate?: () => void
}) {
  return (
    <>
      {items.map((item) => {
        const active = isRouteActive(pathname, item.href)
        const Icon = item.icon
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className="relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors"
            style={{
              color: active ? 'var(--ink)' : 'var(--ink-muted)',
              background: active ? 'var(--surface-elevated)' : 'transparent',
            }}
          >
            {active && (
              <span
                className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r"
                style={{ background: 'var(--accent)' }}
              />
            )}
            <Icon
              className="h-4 w-4 shrink-0"
              style={{ color: active ? 'var(--accent)' : 'var(--ink-muted)' }}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        )
      })}
    </>
  )
}

export function Sidebar({
  pathname,
  userName,
  userRole,
  themeName,
  canAdmin,
  onOpenTheme,
  onLogout,
  onNavigate,
}: SidebarProps) {
  return (
    <div className="flex h-full flex-col justify-between">
      <div className="flex flex-col gap-5 overflow-y-auto px-3 py-4">
        <Link
          href={ROUTES.DASHBOARD}
          onClick={onNavigate}
          className="flex items-center gap-2.5 px-2"
        >
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--border)',
              color: 'var(--accent)',
            }}
          >
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight" style={{ color: 'var(--ink)' }}>
              {BRAND.name}
            </p>
            <p className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              HRMS Workspace
            </p>
          </div>
        </Link>

        <nav className="space-y-5" aria-label="Primary navigation">
          <div className="space-y-1">
            <p
              className="px-3 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ink-muted)' }}
            >
              Employee Self-Service
            </p>
            <SidebarNavGroup
              items={SELF_SERVICE_NAV}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          </div>

          {canAdmin && (
            <div className="space-y-1 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              <p
                className="px-3 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--accent)' }}
              >
                HR Administration
              </p>
              <SidebarNavGroup
                items={ORG_NAV}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            </div>
          )}
        </nav>
      </div>

      <div className="border-t p-3 space-y-2.5" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-2.5 px-1">
          <UserAvatar name={userName} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold" style={{ color: 'var(--ink)' }}>
              {userName}
            </p>
            <p className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {ROLE_LABELS[userRole]}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onNavigate?.()
              onOpenTheme()
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer"
            style={{
              borderColor: 'var(--border)',
              background: 'var(--surface-elevated)',
              color: 'var(--ink-muted)',
            }}
            title={`Theme: ${themeName}`}
            aria-label="Open Theme Studio"
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Theme</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate?.()
              onLogout()
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--ink-muted)',
            }}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
