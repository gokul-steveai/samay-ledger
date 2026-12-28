'use client'

import { useEffect, type ReactNode } from 'react'
import { Toaster } from 'sonner'
import { getThemeCssVariables, RADIUS_SCALE, THEME_PRESETS } from '@/core/config/themes'
import { useChronoStore } from '@/stores/useChronoStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { CommandPalette } from '@/components/command/CommandPalette'
import { ThemeStudioDrawer } from '@/components/layout/ThemeStudioDrawer'

export function AppProviders({ children }: { children: ReactNode }) {
  const pullFromCloud = useChronoStore((s) => s.pullFromCloud)
  const clearSessionData = useChronoStore((s) => s.clearSessionData)
  const hydrateAuth = useAuthStore((s) => s.hydrate)
  const authHydrated = useAuthStore((s) => s.hydrated)
  const authUserId = useAuthStore((s) => s.user?.id ?? null)
  const settings = useChronoStore((s) => s.settings)
  const setCommandOpen = useChronoStore((s) => s.setCommandOpen)

  useEffect(() => {
    void hydrateAuth()
  }, [hydrateAuth])

  useEffect(() => {
    if (!authHydrated) return
    if (authUserId) {
      void pullFromCloud()
    } else {
      clearSessionData()
    }
  }, [authHydrated, authUserId, clearSessionData, pullFromCloud])

  // Apply Chrono Atelier CSS variables live on <html>
  useEffect(() => {
    const root = document.documentElement
    const vars = getThemeCssVariables(settings.themePresetId, settings.customAccentHex)
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v)
    }
    root.style.setProperty('--radius-card', RADIUS_SCALE[settings.radius])
    root.dataset.surface = settings.surfaceStyle
    root.dataset.density = settings.density
    root.dataset.themeMode = THEME_PRESETS[settings.themePresetId].mode
  }, [
    settings.themePresetId,
    settings.customAccentHex,
    settings.surfaceStyle,
    settings.radius,
    settings.density,
  ])

  // Global Cmd+K / Ctrl+K command palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen(!useChronoStore.getState().commandOpen)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setCommandOpen])

  const mode = THEME_PRESETS[settings.themePresetId].mode

  return (
    <>
      {children}
      <CommandPalette />
      <ThemeStudioDrawer />
      <Toaster
        theme={mode}
        position="bottom-right"
        toastOptions={{
          style: {
            background: 'var(--surface-elevated)',
            color: 'var(--ink)',
            border: '1px solid var(--border)',
          },
        }}
      />
    </>
  )
}
