'use client'

import { create } from 'zustand'
import { hasPermission, type Permission, type Role } from '@/core/config/rbac'

export interface ClientUser {
  id: string
  name: string
  email: string
  role: Role
  activeOrgId?: string
  createdAt: number
}

export interface ClientOrganization {
  id: string
  name: string
  slug: string
  role: Role
  status: string
}

interface LoginResult {
  ok: boolean
  code?: string
  error?: string
}

interface SignupResult {
  ok: boolean
  requiresVerification?: boolean
  message?: string
  previewUrl?: string
  error?: string
}

interface AuthState {
  hydrated: boolean
  user: ClientUser | null
  members: ClientUser[]
  organizations: ClientOrganization[]
  hydrate: () => Promise<void>
  switchOrganization: (organizationId: string) => Promise<{ ok: boolean; error?: string }>
  login: (email: string, password: string) => Promise<LoginResult>
  signup: (input: {
    name: string
    email: string
    password: string
    role: Role
  }) => Promise<SignupResult>
  resendVerification: (email: string) => Promise<{
    ok: boolean
    message?: string
    previewUrl?: string
    error?: string
  }>
  logout: () => Promise<void>
  changeMemberRole: (email: string, role: Role) => Promise<{ ok: boolean; error?: string }>
  can: (permission: Permission) => boolean
}

export const useAuthStore = create<AuthState>((set, get) => ({
  hydrated: false,
  user: null,
  members: [],
  organizations: [],

  async hydrate() {
    if (typeof window === 'undefined') return
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' })
      if (!res.ok) {
        set({ hydrated: true, user: null, members: [], organizations: [] })
        return
      }
      const data = (await res.json()) as {
        user: ClientUser | null
        members?: ClientUser[]
        organizations?: ClientOrganization[]
      }
      set({
        hydrated: true,
        user: data.user,
        members: data.members ?? [],
        organizations: data.organizations ?? [],
      })
    } catch {
      set({ hydrated: true, user: null, members: [], organizations: [] })
    }
  },

  async switchOrganization(organizationId) {
    const res = await fetch('/api/auth/switch-org', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId }),
    })
    const data = (await res.json()) as {
      ok?: boolean
      user?: ClientUser
      organizations?: ClientOrganization[]
      error?: string
    }
    if (!res.ok || !data.ok || !data.user) {
      return { ok: false, error: data.error ?? 'Failed to switch organization' }
    }
    set({
      user: data.user,
      organizations: data.organizations ?? get().organizations,
    })
    await get().hydrate()
    return { ok: true }
  },

  async login(email, password) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = (await res.json()) as {
      user?: ClientUser
      code?: string
      error?: string
    }
    if (!res.ok || !data.user) {
      return {
        ok: false,
        code: data.code,
        error: data.error ?? 'Sign in failed',
      }
    }
    set({ user: data.user })
    await get().hydrate()
    return { ok: true }
  },

  async signup(input) {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const data = (await res.json()) as {
      ok?: boolean
      requiresVerification?: boolean
      message?: string
      previewUrl?: string
      error?: string
    }
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error ?? 'Signup failed' }
    }
    return {
      ok: true,
      requiresVerification: Boolean(data.requiresVerification),
      message: data.message,
      previewUrl: data.previewUrl,
    }
  },

  async resendVerification(email) {
    const res = await fetch('/api/auth/resend-verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    const data = (await res.json()) as {
      ok?: boolean
      message?: string
      previewUrl?: string
      error?: string
    }
    if (!res.ok) {
      return { ok: false, error: data.error ?? 'Unable to resend verification email' }
    }
    return { ok: true, message: data.message, previewUrl: data.previewUrl }
  },

  async logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    set({ user: null, members: [], organizations: [] })
  },

  async changeMemberRole(email, role) {
    const res = await fetch('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role }),
    })
    const data = (await res.json()) as { user?: ClientUser; error?: string }
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error ?? 'Failed to update role' }
    }
    await get().hydrate()
    return { ok: true }
  },

  can(permission) {
    const user = get().user
    if (!user) return false
    return hasPermission(user.role, permission)
  },
}))
