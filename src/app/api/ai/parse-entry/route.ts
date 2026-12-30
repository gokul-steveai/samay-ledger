import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import { OfflineHeuristicAiAdapter } from '@/adapters/ai/offlineHeuristic'
import { DateKeySchema } from '@/core/schemas/domain'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const BodySchema = z.object({
  text: z.string().min(2).max(400),
  todayKey: DateKeySchema,
  categories: z.array(z.string().min(1).max(40)).min(1).max(20),
})

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'ai-parse'), 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  const auth = await requirePermission('sessions:write')
  if ('error' in auth) return auth.error

  try {
    const json: unknown = await request.json()
    const parsed = BodySchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', issues: parsed.error.issues },
        { status: 400 },
      )
    }

    const offline = new OfflineHeuristicAiAdapter()
    const draft = await offline.parseEntry(parsed.data)

    return NextResponse.json({
      draft,
      mode: 'offline-heuristic',
    })
  } catch (err) {
    console.error('[ai/parse-entry] failed:', err)
    return NextResponse.json({ error: 'Unable to parse entry' }, { status: 500 })
  }
}
