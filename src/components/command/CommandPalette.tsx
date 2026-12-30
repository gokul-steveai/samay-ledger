'use client'

import { Command } from 'cmdk'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  CalendarDays,
  CalendarRange,
  LayoutDashboard,
  Palette,
  Palmtree,
  Play,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
} from 'lucide-react'
import { toast } from 'sonner'
import { NAV_LABELS, ROUTES } from '@/core/config/constants'
import { THEME_PRESET_LIST } from '@/core/config/themes'
import { formatDuration } from '@/core/utils/date'
import { quickLogFromText } from '@/lib/quickLog'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

export function CommandPalette() {
  const router = useRouter()
  const canAdmin = useAuthStore((state) => state.can('members:manage'))
  const open = useChronoStore((s) => s.commandOpen)
  const setOpen = useChronoStore((s) => s.setCommandOpen)
  const setThemeStudioOpen = useChronoStore((s) => s.setThemeStudioOpen)
  const sessions = useChronoStore((s) => s.sessions)
  const checkInNow = useChronoStore((s) => s.checkInNow)
  const checkOutLive = useChronoStore((s) => s.checkOutLive)
  const jumpToToday = useChronoStore((s) => s.jumpToToday)
  const updateSettings = useChronoStore((s) => s.updateSettings)
  const [query, setQuery] = useState('')

  const hasLive = sessions.some((s) => s.endAt === null)

  const run = (fn: () => void | Promise<void>) => {
    setOpen(false)
    setQuery('')
    void fn()
  }

  const handleQuickLog = async () => {
    await quickLogFromText(query)
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command palette"
    >
      <div className="border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder='Jump anywhere or type "2h design review yesterday"...'
          className="w-full bg-transparent text-sm outline-none placeholder:opacity-50"
          style={{ color: 'var(--ink)' }}
        />
      </div>
      <Command.List className="max-h-80 overflow-y-auto p-2 text-sm">
        <Command.Empty className="px-3 py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          Press Enter on Quick Log below to parse &ldquo;{query}&rdquo;
        </Command.Empty>

        {query.trim().length > 2 && (
          <Command.Group heading="Smart Quick Log" className="px-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            <Command.Item
              value={`quick log ${query}`}
              onSelect={() => run(handleQuickLog)}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm normal-case font-medium"
              style={{ color: 'var(--accent)' }}
            >
              <Sparkles className="h-4 w-4" />
              <span>Parse &amp; log: &ldquo;{query}&rdquo;</span>
            </Command.Item>
          </Command.Group>
        )}

        <Command.Group heading="Actions" className="px-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          <Command.Item
            onSelect={() =>
              run(async () => {
                if (hasLive) {
                  const done = await checkOutLive()
                  if (done) toast.success(`Checked out · ${formatDuration(done.durationMinutes)}`)
                } else {
                  await checkInNow()
                  toast.success('Checked in')
                }
              })
            }
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm normal-case font-normal"
          >
            {hasLive ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{hasLive ? 'Check out live session' : 'Check in now'}</span>
          </Command.Item>
          <Command.Item
            onSelect={() =>
              run(() => {
                jumpToToday()
                router.push('/')
              })
            }
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm normal-case font-normal"
          >
            <Sun className="h-4 w-4" />
            <span>Jump to today</span>
          </Command.Item>
          <Command.Item
            onSelect={() => run(() => setThemeStudioOpen(true))}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm normal-case font-normal"
          >
            <Palette className="h-4 w-4" />
            <span>Open Theme Studio &amp; Widgets</span>
          </Command.Item>
        </Command.Group>

        <Command.Group heading="Navigate" className="px-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          {[
            { label: NAV_LABELS.HOME, href: ROUTES.DASHBOARD, icon: LayoutDashboard },
            { label: NAV_LABELS.WEEK, href: ROUTES.HOME, icon: CalendarRange },
            { label: NAV_LABELS.MONTH, href: ROUTES.MONTHLY, icon: CalendarDays },
            { label: NAV_LABELS.LEAVE, href: ROUTES.LEAVE, icon: Palmtree },
            { label: NAV_LABELS.REPORTS, href: ROUTES.INSIGHTS, icon: Sparkles },
            { label: NAV_LABELS.SETTINGS, href: ROUTES.SETTINGS, icon: Settings },
            ...(canAdmin
              ? [
                  { label: NAV_LABELS.APPROVALS, href: ROUTES.APPROVALS, icon: ShieldCheck },
                  { label: NAV_LABELS.ADMIN, href: ROUTES.ADMIN, icon: ShieldCheck },
                ]
              : []),
          ].map((nav) => {
            const Icon = nav.icon
            return (
              <Command.Item
                key={nav.href}
                onSelect={() => run(() => router.push(nav.href))}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm normal-case font-normal"
              >
                <Icon className="h-4 w-4" />
                <span>{nav.label}</span>
              </Command.Item>
            )
          })}
        </Command.Group>

        <Command.Group heading="Themes" className="px-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          {THEME_PRESET_LIST.map((preset) => (
            <Command.Item
              key={preset.id}
              onSelect={() =>
                run(() => updateSettings({ themePresetId: preset.id, customAccentHex: null }))
              }
              className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm normal-case font-normal"
            >
              <span>Theme: {preset.name}</span>
              <span
                className="h-3 w-3 rounded-full"
                style={{ background: preset.tokens.accent }}
              />
            </Command.Item>
          ))}
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  )
}
