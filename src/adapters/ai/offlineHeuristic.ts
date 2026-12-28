import type {
  AiProviderAdapter,
  ParsedSessionDraft,
} from '@/core/contracts/adapters'
import { addDays } from '@/core/utils/date'

/**
 * Zero-config deterministic natural-language parser.
 * Works 100% offline with zero API keys, for example:
 *   "logged 2h 15m design review yesterday #billable"
 *   "90m API refactor"
 *   "1.5 hours planning today"
 */
export class OfflineHeuristicAiAdapter implements AiProviderAdapter {
  readonly id = 'offline-heuristic'

  async parseEntry(input: {
    text: string
    todayKey: string
    categories: string[]
  }): Promise<ParsedSessionDraft> {
    const raw = input.text.trim()
    const lower = raw.toLowerCase()

    // Extract duration
    let durationMinutes = 0
    const hmMatch = lower.match(/(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(\d+)?\s*m?(?:ins?|inutes?)?/)
    const mOnlyMatch = lower.match(/(\d+)\s*(?:m|mins?|minutes?)\b/)

    if (hmMatch) {
      const hours = Number(hmMatch[1] ?? 0)
      const mins = Number(hmMatch[2] ?? 0)
      durationMinutes = Math.round(hours * 60 + mins)
    } else if (mOnlyMatch) {
      durationMinutes = Math.round(Number(mOnlyMatch[1] ?? 0))
    }

    // Extract relative date
    let dateKey = input.todayKey
    if (lower.includes('yesterday')) {
      dateKey = addDays(input.todayKey, -1)
    } else if (lower.includes('tomorrow')) {
      dateKey = addDays(input.todayKey, 1)
    }

    // Detect billable flag
    const billable =
      lower.includes('#billable') ||
      lower.includes('billable') ||
      lower.includes('client')

    // Match category heuristically
    let category = input.categories[0] ?? 'Deep Work'
    for (const c of input.categories) {
      if (lower.includes(c.toLowerCase().split(' ')[0] ?? c.toLowerCase())) {
        category = c
        break
      }
    }
    if (lower.includes('meeting') || lower.includes('standup') || lower.includes('call')) {
      category = input.categories.find((c) => c.toLowerCase().includes('meet')) ?? category
    } else if (lower.includes('design') || lower.includes('figma') || lower.includes('ui')) {
      category = input.categories.find((c) => c.toLowerCase().includes('design')) ?? category
    } else if (lower.includes('code') || lower.includes('api') || lower.includes('bug') || lower.includes('refactor')) {
      category = input.categories.find((c) => c.toLowerCase().includes('eng')) ?? category
    }

    // Clean title
    const cleaned = raw
      .replace(/\b(logged|worked|spent|for|on)\b/gi, '')
      .replace(/(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(\d+)?\s*m?(?:ins?|inutes?)?/gi, '')
      .replace(/\b(\d+)\s*(?:m|mins?|minutes?)\b/gi, '')
      .replace(/\b(yesterday|today|tomorrow|#billable|billable)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim()

    return {
      title: cleaned || `${category} session`,
      durationMinutes: durationMinutes > 0 ? durationMinutes : 60,
      dateKey,
      category,
      billable,
      notes: '',
      confidence: durationMinutes > 0 ? 'high' : 'low',
      engine: this.id,
    }
  }
}
