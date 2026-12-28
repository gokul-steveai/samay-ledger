import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  createSessionToken,
  setSessionCookie,
  verifyPassword,
} from '@/adapters/auth/session'
import { repoFindUserByEmail, toPublicUser } from '@/adapters/auth/repository'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const LoginSchema = z.object({
  email: z.email(),
  password: z.string().min(6).max(128),
})

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'auth-login'), 20, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  try {
    const json: unknown = await request.json()
    const parsed = LoginSchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Enter a valid email and password (min 6 chars).' },
        { status: 400 },
      )
    }

    const existing = await repoFindUserByEmail(parsed.data.email)
    if (!existing || !verifyPassword(parsed.data.password, existing.passwordHash)) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401 },
      )
    }

    if (!existing.emailVerifiedAt) {
      return NextResponse.json(
        {
          error: 'Please verify your email address before signing in.',
          code: 'EMAIL_NOT_VERIFIED',
        },
        { status: 403 },
      )
    }

    const user = toPublicUser(existing)
    const token = createSessionToken(user)
    const res = NextResponse.json({ user })
    setSessionCookie(res, token, request)
    return res
  } catch (err) {
    console.error('[auth/login] unexpected error:', err)
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 },
    )
  }
}
