import { NextResponse } from 'next/server'
import { z } from 'zod'
import { replaceVerificationToken } from '@/adapters/auth/repository'
import {
  createVerificationToken,
  sendVerificationEmail,
} from '@/adapters/auth/verification'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const ResendSchema = z.object({
  email: z.email(),
})

const GENERIC_MESSAGE =
  'If an unverified account exists for that email, a new verification link has been sent.'

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'auth-resend-verify'), 5, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a minute before trying again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  try {
    const json: unknown = await request.json()
    const parsed = ResendSchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }

    const { rawToken, tokenHash, expiresAt } = createVerificationToken()
    const user = await replaceVerificationToken({
      email: parsed.data.email,
      tokenHash,
      expiresAt,
    })

    if (!user) {
      return NextResponse.json({ ok: true, message: GENERIC_MESSAGE })
    }

    const delivery = await sendVerificationEmail({
      request,
      name: user.name,
      email: user.email,
      rawToken,
    })

    return NextResponse.json({
      ok: true,
      message: GENERIC_MESSAGE,
      ...(delivery.previewUrl ? { previewUrl: delivery.previewUrl } : {}),
    })
  } catch (err) {
    console.error('[auth/resend-verification] failed:', err)
    return NextResponse.json(
      { error: 'Unable to send verification email.' },
      { status: 500 },
    )
  }
}
