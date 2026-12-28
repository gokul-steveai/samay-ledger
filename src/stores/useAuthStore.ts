'use client'

import { create } from 'zustand'
import { hasPermission, type Permission, type Role } from '@/core/config/rbac'

export interface ClientUser {
  id: string
  name: string
  email: string
  role: Role
  createdAt: number
}

interface AuthState {
  hydrated: boolean
  user: ClientUser | null
  members: ClientUser[]
  hydrate: () => Promise<void>
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signup: (input: {
    name: string
    email: string
    password: string
    role: Role
  }) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  changeMemberRole: (email: string, role: Role) => Promise<{ ok: boolean; error?: string }>
  can: (permission: Permission) => boolean
}

export const useAuthStore = create<AuthState>((set, get) => ({
  hydrated: false,
  user: null,
  members: [],

  async hydrate() {
    if (typeof window === 'undefined') return
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' })
      if (!res.ok) {
        set({ hydrated: true, user: null, members: [] })
        return
      }
      const data = (await res.json()) as {
        user: ClientUser | null
        members?: ClientUser[]
      }
      set({
        hydrated: true,
        user: data.user,
        members: data.members ?? [],
      })
    } catch {
      set({ hydrated: true, user: null, members: [] })
    }
  },

  async login(email, password) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = (await res.json()) as { user?: ClientUser; error?: string }
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error ?? 'Sign in failed' }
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
    const data = (await res.json()) as { user?: ClientUser; error?: string }
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error ?? 'Signup failed' }
    }
    set({ user: data.user })
    await get().hydrate()
    return { ok: true }
  },

  async logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    set({ user: null, members: [] })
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
    // Local-first anonymous mode behaves as owner so day-one usage is never blocked
    const role: Role = user?.role ?? 'owner'
    return hasPermission(role, permission)
  },
}))
