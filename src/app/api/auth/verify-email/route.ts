import { NextResponse } from 'next/server'
import { createSessionToken, setSessionCookie } from '@/adapters/auth/session'
import { repoVerifyEmailByTokenHash } from '@/adapters/auth/repository'
import { hashVerificationToken } from '@/adapters/auth/verification'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

export async function GET(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'auth-verify-email'), 20, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many verification attempts. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  const token = new URL(request.url).searchParams.get('token')?.trim()
  if (!token || token.length < 20) {
    return NextResponse.json(
      { error: 'Verification link is invalid or incomplete.' },
      { status: 400 },
    )
  }

  try {
    const user = await repoVerifyEmailByTokenHash(hashVerificationToken(token))
    if (!user) {
      return NextResponse.json(
        { error: 'Verification link is invalid, already used, or expired.' },
        { status: 400 },
      )
    }

    const sessionToken = createSessionToken(user)
    const res = NextResponse.json({ ok: true, user })
    setSessionCookie(res, sessionToken, request)
    return res
  } catch (err) {
    console.error('[auth/verify-email] failed:', err)
    return NextResponse.json(
      { error: 'Unable to verify email address.' },
      { status: 500 },
    )
  }
}
