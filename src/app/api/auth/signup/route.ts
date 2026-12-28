import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createSessionToken, setSessionCookie } from '@/adapters/auth/session'
import { repoRegisterUser } from '@/adapters/auth/repository'

// Public signup always assigns the least-privileged standard role ('member').
// Only an existing Admin (starting with root admin gokul.stevesai@gmail.com) can promote another Admin.
const SignupSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.email(),
  password: z.string().min(6).max(128),
})

export async function POST(request: Request) {
  try {
    const json: unknown = await request.json()
    const parsed = SignupSchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all fields (password min 6 chars).' },
        { status: 400 },
      )
    }

    const user = await repoRegisterUser({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      role: 'member',
    })
    const token = createSessionToken(user)
    const res = NextResponse.json({ user }, { status: 201 })
    setSessionCookie(res, token, request)
    return res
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
