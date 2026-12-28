'use client'

import { useEffect } from 'react'
import { ArrowDown, ArrowUp, RotateCcw, X } from 'lucide-react'
import { SegmentedTabs } from '@/components/ui/SegmentedTabs'
import {
  ACCENT_SWATCHES,
  THEME_PRESET_LIST,
} from '@/core/config/themes'
import { WIDGET_REGISTRY } from '@/core/registries/widgets'
import { useChronoStore } from '@/stores/useChronoStore'

export function ThemeStudioDrawer() {
  const open = useChronoStore((s) => s.themeStudioOpen)
  const setOpen = useChronoStore((s) => s.setThemeStudioOpen)
  const settings = useChronoStore((s) => s.settings)
  const updateSettings = useChronoStore((s) => s.updateSettings)
  const updateWidgets = useChronoStore((s) => s.updateWidgets)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, setOpen])

  if (!open) return null

  const sortedWidgets = [...settings.widgets].sort((a, b) => a.order - b.order)

  const toggleWidget = (widgetId: string) => {
    const next = sortedWidgets.map((w) =>
      w.widgetId === widgetId ? { ...w, enabled: !w.enabled } : w,
    )
    void updateWidgets(next)
  }

  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= sortedWidgets.length) return
    const copy = [...sortedWidgets]
    const currentItem = copy[index]
    const targetItem = copy[target]
    if (!currentItem || !targetItem) return
    copy[index] = targetItem
    copy[target] = currentItem
    void updateWidgets(copy.map((w, i) => ({ ...w, order: i })))
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Theme Studio">
      <div
        className="absolute inset-0 backdrop-blur-xs"
        style={{ background: 'rgba(0, 0, 0, 0.5)' }}
        onClick={() => setOpen(false)}
      />
      <aside
        className="relative z-10 flex h-full w-full max-w-sm flex-col border-l p-5 overflow-y-auto shadow-2xl"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        aria-label="Theme Studio"
      >
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-base font-semibold">Theme Studio</h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Customize look, feel &amp; dashboard widgets
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="chrono-btn-ghost p-2 cursor-pointer"
            aria-label="Close Theme Studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Presets */}
        <section className="mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--ink-muted)' }}>
            Chrono Atelier Presets
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {THEME_PRESET_LIST.map((preset) => {
              const active = settings.themePresetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    void updateSettings({
                      themePresetId: preset.id,
                      customAccentHex: null,
                    })
                  }
                  className="rounded-xl border p-3 text-left transition-all cursor-pointer"
                  style={{
                    background: preset.tokens.canvas,
                    borderColor: active ? preset.tokens.accent : 'var(--border)',
                    boxShadow: active ? `0 0 0 1px ${preset.tokens.accent}` : 'none',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ background: preset.tokens.accent }}
                    />
                    <span
                      className="text-[10px] uppercase font-medium"
                      style={{ color: preset.tokens.inkMuted }}
                    >
                      {preset.mode}
                    </span>
                  </div>
                  <p className="text-xs font-semibold" style={{ color: preset.tokens.ink }}>
                    {preset.name}
                  </p>
                </button>
              )
            })}
          </div>
        </section>

        {/* Accent Swatches */}
        <section className="mb-6">
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              Accent Override
            </p>
            {settings.customAccentHex && (
              <button
                type="button"
                onClick={() => void updateSettings({ customAccentHex: null })}
                className="text-[11px] flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {ACCENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => void updateSettings({ customAccentHex: hex })}
                className="h-7 w-7 rounded-full border-2 cursor-pointer transition-transform hover:scale-110"
                style={{
                  background: hex,
                  borderColor:
                    settings.customAccentHex === hex ? 'var(--ink)' : 'transparent',
                }}
                aria-label={`Set accent ${hex}`}
              />
            ))}
          </div>
        </section>

        {/* Surface, Radius, Density */}
        <section className="mb-6 space-y-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--ink-muted)' }}>
              Surface Style
            </p>
            <SegmentedTabs
              fullWidth
              value={settings.surfaceStyle}
              onChange={(v) => void updateSettings({ surfaceStyle: v })}
              options={[
                { value: 'flat', label: 'Flat' },
                { value: 'hairline', label: 'Hairline' },
                { value: 'glass', label: 'Glass' },
              ]}
            />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--ink-muted)' }}>
              Corner Radius
            </p>
            <SegmentedTabs
              fullWidth
              value={settings.radius}
              onChange={(v) => void updateSettings({ radius: v })}
              options={[
                { value: 'crisp', label: 'Crisp' },
                { value: 'balanced', label: 'Balanced' },
                { value: 'soft', label: 'Soft' },
              ]}
            />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--ink-muted)' }}>
              Layout Density
            </p>
            <SegmentedTabs
              fullWidth
              value={settings.density}
              onChange={(v) => void updateSettings({ density: v })}
              options={[
                { value: 'compact', label: 'Compact' },
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'spacious', label: 'Spacious' },
              ]}
            />
          </div>
        </section>

        {/* Customizable Widget Registry */}
        <section>
          <p className="text-[11px] font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--ink-muted)' }}>
            Dashboard Widgets
          </p>
          <div className="space-y-2">
            {sortedWidgets.map((w, idx) => {
              const meta = WIDGET_REGISTRY[w.widgetId]
              if (!meta) return null
              return (
                <div
                  key={w.widgetId}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
                >
                  <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={w.enabled}
                      onChange={() => toggleWidget(w.widgetId)}
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    <span className="text-xs font-medium truncate">{meta.title}</span>
                  </label>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, -1)}
                      className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                      aria-label={`Move ${meta.title} up`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, 1)}
                      className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                      aria-label={`Move ${meta.title} down`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </aside>
    </div>
  )
}
