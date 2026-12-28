import { NextResponse } from 'next/server'
import { z } from 'zod'
import { repoRegisterUser } from '@/adapters/auth/repository'
import {
  createVerificationToken,
  sendVerificationEmail,
} from '@/adapters/auth/verification'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

// Public signup always assigns the least-privileged standard role ('member').
// Only an existing Admin (starting with root admin gokul.stevesai@gmail.com) can promote another Admin.
const SignupSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.email(),
  password: z.string().min(6).max(128),
})

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'auth-signup'), 10, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many signup attempts. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  try {
    const json: unknown = await request.json()
    const parsed = SignupSchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all fields (password min 6 chars).' },
        { status: 400 },
      )
    }

    const { rawToken, tokenHash, expiresAt } = createVerificationToken()
    const user = await repoRegisterUser({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      role: 'member',
      verificationTokenHash: tokenHash,
      verificationExpiresAt: expiresAt,
    })

    const delivery = await sendVerificationEmail({
      request,
      name: user.name,
      email: user.email,
      rawToken,
    })

    return NextResponse.json(
      {
        ok: true,
        requiresVerification: true,
        email: user.email,
        message:
          delivery.status === 'sent'
            ? 'Account created. Check your inbox for the verification link.'
            : delivery.status === 'preview'
              ? 'Account created. Email SMTP is not configured in this environment.'
              : 'Account created, but the verification email could not be sent. Use resend on the sign-in page.',
        ...(delivery.previewUrl ? { previewUrl: delivery.previewUrl } : {}),
      },
      { status: 201 },
    )
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 },
      )
    }
    return NextResponse.json({ error: 'Unable to create account.' }, { status: 400 })
  }
}
