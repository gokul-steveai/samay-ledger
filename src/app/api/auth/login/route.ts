import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  createSessionToken,
  setSessionCookie,
  verifyPassword,
} from '@/adapters/auth/session'
import { repoFindUserByEmail, toPublicUser } from '@/adapters/auth/repository'

const LoginSchema = z.object({
  email: z.email(),
  password: z.string().min(6).max(128),
})

export async function POST(request: Request) {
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

    const user = toPublicUser(existing)
    const token = createSessionToken(user)
    const res = NextResponse.json({ user })
    setSessionCookie(res, token, request)
    return res
  } catch {
    return NextResponse.json({ error: 'Unable to sign in.' }, { status: 400 })
  }
}
