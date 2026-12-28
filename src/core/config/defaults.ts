import { BRAND } from './brand'
import type {
  SettingsProfile,
  WeekdayTargets,
  WidgetLayoutItem,
} from '@/core/schemas/domain'

export interface SchedulePreset {
  id: string
  name: string
  description: string
  targets: WeekdayTargets
}

export const SCHEDULE_PRESETS: SchedulePreset[] = [
  {
    id: 'standard-40',
    name: 'Standard 40h',
    description: 'Mon–Fri, 8h/day',
    targets: { mon: 8, tue: 8, wed: 8, thu: 8, fri: 8, sat: 0, sun: 0 },
  },
  {
    id: 'extended-45',
    name: 'Extended 45h',
    description: 'Mon–Fri, 9h/day',
    targets: { mon: 9, tue: 9, wed: 9, thu: 9, fri: 9, sat: 0, sun: 0 },
  },
  {
    id: 'four-day-36',
    name: '4-Day Focus',
    description: 'Mon–Thu, 9h/day',
    targets: { mon: 9, tue: 9, wed: 9, thu: 9, fri: 0, sat: 0, sun: 0 },
  },
  {
    id: 'flexible',
    name: 'Flexible',
    description: 'No rigid daily targets',
    targets: { mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0, sun: 0 },
  },
]

export const DEFAULT_CATEGORIES = [
  'Deep Work',
  'Meetings',
  'Design',
  'Engineering',
  'Planning',
  'Operations',
]

export const DEFAULT_WIDGET_LAYOUT: WidgetLayoutItem[] = [
  { widgetId: 'live-checkin-bar', order: 0, enabled: true, span: 'full' },
  { widgetId: 'week-progress-strip', order: 1, enabled: true, span: 'full' },
  { widgetId: 'week-at-a-glance', order: 2, enabled: true, span: 'full' },
  { widgetId: 'balance-dial', order: 3, enabled: true, span: 'md' },
  { widgetId: 'pace-copilot', order: 4, enabled: true, span: 'md' },
  { widgetId: 'focus-mix', order: 5, enabled: true, span: 'md' },
  { widgetId: 'leave-snapshot', order: 6, enabled: true, span: 'sm' },
]

export function createDefaultSettings(): SettingsProfile {
  const tz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC'

  return {
    id: 'default',
    schemaVersion: BRAND.schemaVersion,
    onboarded: false,
    timezone: tz,
    weekStartsOn: 1,
    weekdayTargets: { mon: 8, tue: 8, wed: 8, thu: 8, fri: 8, sat: 0, sun: 0 },
    targetOverrides: {},
    categories: [...DEFAULT_CATEGORIES],
    themePresetId: 'obsidian-signal',
    customAccentHex: null,
    surfaceStyle: 'hairline',
    radius: 'balanced',
    density: 'comfortable',
    motionLevel: 'full',
    featureFlags: {
      'core.timer': true,
      'core.ledger': true,
      'core.leave': true,
      'ui.dials': true,
      'ai.insights': true,
      'analytics.focus': true,
      'comms.email': true,
    },
    widgets: DEFAULT_WIDGET_LAYOUT.map((w) => ({ ...w })),
    emailRecipient: '',
    updatedAt: Date.now(),
  }
}
