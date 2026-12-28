import { toast } from 'sonner'
import { formatDuration, getTodayKey } from '@/core/utils/date'
import { useChronoStore } from '@/stores/useChronoStore'

interface ParsedDraft {
  title: string
  durationMinutes: number
  dateKey: string
  category: string
  billable: boolean
}

/**
 * Shared natural-language quick-log action (DRY across `/` prompt & `⌘K` palette).
 */
export async function quickLogFromText(text: string): Promise<boolean> {
  const trimmed = text.trim()
  if (!trimmed) return false

  const { settings, addSession } = useChronoStore.getState()
  const res = await fetch('/api/ai/parse-entry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: trimmed,
      todayKey: getTodayKey(),
      categories: settings.categories,
    }),
  })

  if (!res.ok) {
    toast.error('Try: "2h api refactor yesterday #billable"')
    return false
  }

  const { draft } = (await res.json()) as { draft: ParsedDraft }
  if (draft.dateKey > getTodayKey()) {
    toast.error('Cannot add time for a future date.')
    return false
  }
  await addSession({
    title: draft.title,
    durationMinutes: draft.durationMinutes,
    dateKey: draft.dateKey,
    category: draft.category,
    billable: draft.billable,
    source: 'ai',
  })
  toast.success(`logged ${formatDuration(draft.durationMinutes)} · ${draft.title}`)
  return true
}
