import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import type { NextResponse } from 'next/server'
import { z } from 'zod'
import type { Role } from '@/core/config/rbac'

export const AUTH_COOKIE_NAME = 'chrono_session'

export const RoleSchema = z.enum(['owner', 'admin', 'manager', 'member', 'viewer'])

const TokenPayloadSchema = z.object({
  sub: z.string().min(1),
  name: z.string().min(1),
  email: z.email(),
  role: RoleSchema,
  createdAt: z.number().finite(),
  exp: z.number().finite(),
})

export interface AuthUser {
  id: string
  name: string
  email: string
  role: Role
  createdAt: number
}

interface StoredUser extends AuthUser {
  passwordHash: string
}

const globalState = globalThis as unknown as {
  __chronoUsers?: Map<string, StoredUser>
  __chronoDevSecret?: string
}

function getSecret(): string {
  const envSecret = process.env.AUTH_SECRET
  if (envSecret && envSecret.length >= 16) return envSecret
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET (min 16 chars) must be set in production.')
  }
  if (!globalState.__chronoDevSecret) {
    globalState.__chronoDevSecret = randomBytes(32).toString('hex')
  }
  return globalState.__chronoDevSecret
}

export function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto')
  if (proto) return proto.split(',')[0]?.trim() === 'https'
  return request.url.startsWith('https://')
}

export function setSessionCookie(
  res: NextResponse,
  token: string,
  request: Request,
): void {
  res.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  })
}

export function clearSessionCookie(res: NextResponse, request: Request): void {
  res.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
    maxAge: 0,
  })
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':')
  if (!salt || !expectedHex) return false
  const actual = scryptSync(password, salt, 64)
  const expected = Buffer.from(expectedHex, 'hex')
  if (actual.length !== expected.length) return false
  return timingSafeEqual(actual, expected)
}

function sign(payloadB64: string): string {
  return createHmac('sha256', getSecret()).update(payloadB64).digest('base64url')
}

export function createSessionToken(user: AuthUser): string {
  const payload = {
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${encoded}.${sign(encoded)}`
}

export function verifySessionToken(token: string | undefined): AuthUser | null {
  if (!token) return null
  const [encoded, sig] = token.split('.')
  if (!encoded || !sig) return null
  let expected: string
  try {
    expected = sign(encoded)
  } catch {
    return null
  }
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const raw: unknown = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    const parsed = TokenPayloadSchema.safeParse(raw)
    if (!parsed.success || Date.now() > parsed.data.exp) return null
    return {
      id: parsed.data.sub,
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      createdAt: parsed.data.createdAt,
    }
  } catch {
    return null
  }
}

function shouldSeedDemoAccounts(): boolean {
  return (
    process.env.NODE_ENV !== 'production' ||
    process.env.ENABLE_DEMO_ACCOUNTS === 'true'
  )
}

function getUserMap(): Map<string, StoredUser> {
  if (!globalState.__chronoUsers) {
    const map = new Map<string, StoredUser>()
    if (shouldSeedDemoAccounts()) {
      const demoOwner: StoredUser = {
        id: 'usr_owner_demo',
        name: 'Alex Morgan',
        email: 'owner@chrono.dev',
        role: 'owner',
        createdAt: Date.now(),
        passwordHash: hashPassword('chrono123'),
      }
      const demoMember: StoredUser = {
        id: 'usr_member_demo',
        name: 'Sam Rivera',
        email: 'member@chrono.dev',
        role: 'member',
        createdAt: Date.now(),
        passwordHash: hashPassword('chrono123'),
      }
      map.set(demoOwner.email, demoOwner)
      map.set(demoMember.email, demoMember)
    }
    globalState.__chronoUsers = map
  }
  return globalState.__chronoUsers
}

export function findUserByEmail(email: string): StoredUser | null {
  return getUserMap().get(email.trim().toLowerCase()) ?? null
}

export function registerUser(input: {
  name: string
  email: string
  password: string
  role?: Role
}): AuthUser {
  const normalized = input.email.trim().toLowerCase()
  const map = getUserMap()
  if (map.has(normalized)) {
    throw new Error('EMAIL_EXISTS')
  }
  const user: StoredUser = {
    id: randomUUID(),
    name: input.name.trim(),
    email: normalized,
    role: input.role ?? 'member',
    createdAt: Date.now(),
    passwordHash: hashPassword(input.password),
  }
  map.set(normalized, user)
  return toPublicUser(user)
}

export function listPublicUsers(): AuthUser[] {
  return Array.from(getUserMap().values()).map(toPublicUser)
}

export function updateUserRole(email: string, role: Role): AuthUser | null {
  const normalized = email.trim().toLowerCase()
  const map = getUserMap()
  const existing = map.get(normalized)
  if (!existing) return null
  const updated: StoredUser = { ...existing, role }
  map.set(normalized, updated)
  return toPublicUser(updated)
}

export function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  }
}
