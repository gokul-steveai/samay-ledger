import type { ThemePresetId } from '@/core/schemas/domain'

export interface ThemePreset {
  id: ThemePresetId
  name: string
  subtitle: string
  mode: 'dark' | 'light'
  tokens: {
    canvas: string
    surface: string
    surfaceElevated: string
    surfaceGlass: string
    border: string
    ink: string
    inkMuted: string
    accent: string
    accentInk: string
    accentSoft: string
    covered: string
    coveredSoft: string
    warning: string
    warningSoft: string
    danger: string
    dangerSoft: string
  }
}

export const THEME_PRESETS: Record<ThemePresetId, ThemePreset> = {
  'obsidian-signal': {
    id: 'obsidian-signal',
    name: 'Obsidian Signal',
    subtitle: 'Precision dark instrument glow',
    mode: 'dark',
    tokens: {
      canvas: '#090C12',
      surface: '#111722',
      surfaceElevated: '#172030',
      surfaceGlass: 'rgba(17, 23, 34, 0.72)',
      border: 'rgba(255, 255, 255, 0.08)',
      ink: '#F2F5F9',
      inkMuted: '#8B97AB',
      accent: '#5CE6A0',
      accentInk: '#06140E',
      accentSoft: 'rgba(92, 230, 160, 0.14)',
      covered: '#38BDF8',
      coveredSoft: 'rgba(56, 189, 248, 0.14)',
      warning: '#F59E0B',
      warningSoft: 'rgba(245, 158, 11, 0.14)',
      danger: '#FB7185',
      dangerSoft: 'rgba(251, 113, 133, 0.14)',
    },
  },
  'alabaster-ledger': {
    id: 'alabaster-ledger',
    name: 'Alabaster Ledger',
    subtitle: 'Warm architectural paper',
    mode: 'light',
    tokens: {
      canvas: '#F6F4EF',
      surface: '#FFFDFA',
      surfaceElevated: '#FFFFFF',
      surfaceGlass: 'rgba(255, 253, 250, 0.78)',
      border: 'rgba(20, 24, 31, 0.09)',
      ink: '#14181F',
      inkMuted: '#636D7E',
      accent: '#E05A3A',
      accentInk: '#FFFFFF',
      accentSoft: 'rgba(224, 90, 58, 0.12)',
      covered: '#1F8A70',
      coveredSoft: 'rgba(31, 138, 112, 0.12)',
      warning: '#C27803',
      warningSoft: 'rgba(194, 120, 3, 0.12)',
      danger: '#BE123C',
      dangerSoft: 'rgba(190, 18, 60, 0.10)',
    },
  },
  'glacier-glass': {
    id: 'glacier-glass',
    name: 'Glacier Glass',
    subtitle: 'Minimal cyan spatial frost',
    mode: 'dark',
    tokens: {
      canvas: '#08101A',
      surface: '#0E1929',
      surfaceElevated: '#132238',
      surfaceGlass: 'rgba(14, 25, 41, 0.68)',
      border: 'rgba(125, 211, 252, 0.12)',
      ink: '#ECF6FF',
      inkMuted: '#88A6C2',
      accent: '#22D3EE',
      accentInk: '#04161B',
      accentSoft: 'rgba(34, 211, 238, 0.14)',
      covered: '#34D399',
      coveredSoft: 'rgba(52, 211, 153, 0.14)',
      warning: '#FBBF24',
      warningSoft: 'rgba(251, 191, 36, 0.14)',
      danger: '#F87171',
      dangerSoft: 'rgba(248, 113, 113, 0.14)',
    },
  },
  'solar-drift': {
    id: 'solar-drift',
    name: 'Solar Drift',
    subtitle: 'Warm sand editorial calm',
    mode: 'light',
    tokens: {
      canvas: '#FAF6EE',
      surface: '#FFFBF3',
      surfaceElevated: '#FFFFFF',
      surfaceGlass: 'rgba(255, 251, 243, 0.78)',
      border: 'rgba(84, 59, 25, 0.11)',
      ink: '#221C14',
      inkMuted: '#736552',
      accent: '#D97706',
      accentInk: '#FFFFFF',
      accentSoft: 'rgba(217, 119, 6, 0.13)',
      covered: '#0D9488',
      coveredSoft: 'rgba(13, 148, 136, 0.12)',
      warning: '#B45309',
      warningSoft: 'rgba(180, 83, 9, 0.13)',
      danger: '#E11D48',
      dangerSoft: 'rgba(225, 29, 72, 0.10)',
    },
  },
}

export const THEME_PRESET_LIST = Object.values(THEME_PRESETS)

export const ACCENT_SWATCHES = [
  '#5CE6A0',
  '#22D3EE',
  '#E05A3A',
  '#D97706',
  '#A78BFA',
  '#F472B6',
  '#38BDF8',
  '#1F8A70',
] as const

export const RADIUS_SCALE = {
  crisp: '6px',
  balanced: '12px',
  soft: '18px',
} as const

function getAccessibleInkOnHex(hex: string): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return '#0A0D12'
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.55 ? '#06140E' : '#FFFFFF'
}

export function getThemeCssVariables(
  presetId: ThemePresetId,
  customAccentHex: string | null,
): Record<string, string> {
  const preset = THEME_PRESETS[presetId]
  const accent = customAccentHex ?? preset.tokens.accent
  return {
    '--canvas': preset.tokens.canvas,
    '--surface': preset.tokens.surface,
    '--surface-elevated': preset.tokens.surfaceElevated,
    '--surface-glass': preset.tokens.surfaceGlass,
    '--border': preset.tokens.border,
    '--ink': preset.tokens.ink,
    '--ink-muted': preset.tokens.inkMuted,
    '--accent': accent,
    '--accent-ink': customAccentHex
      ? getAccessibleInkOnHex(customAccentHex)
      : preset.tokens.accentInk,
    '--accent-soft': customAccentHex ? `${customAccentHex}24` : preset.tokens.accentSoft,
    '--covered': preset.tokens.covered,
    '--covered-soft': preset.tokens.coveredSoft,
    '--warning': preset.tokens.warning,
    '--warning-soft': preset.tokens.warningSoft,
    '--danger': preset.tokens.danger,
    '--danger-soft': preset.tokens.dangerSoft,
  }
}
