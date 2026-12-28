import mitt from 'mitt'
import type { LeaveEntry, SettingsProfile, TimeSession } from '@/core/schemas/domain'

export type DomainEvents = {
  'session.started': { session: TimeSession }
  'session.completed': { session: TimeSession }
  'session.saved': { session: TimeSession }
  'session.deleted': { id: string }
  'leave.saved': { entry: LeaveEntry }
  'leave.deleted': { id: string }
  'settings.updated': { settings: SettingsProfile }
  'data.imported': { sessionCount: number; leaveCount: number }
}

/** Typed, loosely coupled domain event bus. Modules subscribe without store coupling. */
export const eventBus = mitt<DomainEvents>()
