import type { FeatureFlags, WidgetSpan } from '@/core/schemas/domain'

export interface WidgetRegistryEntry {
  id: string
  title: string
  description: string
  defaultSpan: WidgetSpan
  featureFlag: keyof FeatureFlags
}

export const WIDGET_REGISTRY: Record<string, WidgetRegistryEntry> = {
  'live-checkin-bar': {
    id: 'live-checkin-bar',
    title: 'Live Check-In Bar',
    description: 'One-click shift timer, stopwatch, and natural-language quick log.',
    defaultSpan: 'full',
    featureFlag: 'core.timer',
  },
  'week-progress-strip': {
    id: 'week-progress-strip',
    title: 'Weekly Progress Strip',
    description: 'Target coverage bar, net delta, and remaining pace.',
    defaultSpan: 'full',
    featureFlag: 'core.ledger',
  },
  'week-at-a-glance': {
    id: 'week-at-a-glance',
    title: 'Week at a Glance',
    description: 'Interactive 7-day grid with expandable day details drawer.',
    defaultSpan: 'full',
    featureFlag: 'core.ledger',
  },
  'balance-dial': {
    id: 'balance-dial',
    title: 'Coverage Dial',
    description: 'Precision circular gauge tracking weekly completion.',
    defaultSpan: 'md',
    featureFlag: 'ui.dials',
  },
  'pace-copilot': {
    id: 'pace-copilot',
    title: 'Pace Copilot',
    description: 'Smart forecast recommending daily finish pace and anomalies.',
    defaultSpan: 'md',
    featureFlag: 'ai.insights',
  },
  'focus-mix': {
    id: 'focus-mix',
    title: 'Focus Mix',
    description: 'Breakdown of logged time across categories.',
    defaultSpan: 'md',
    featureFlag: 'analytics.focus',
  },
  'leave-snapshot': {
    id: 'leave-snapshot',
    title: 'Leave Snapshot',
    description: 'Upcoming PTO, holidays, and credited hours.',
    defaultSpan: 'sm',
    featureFlag: 'core.leave',
  },
}
