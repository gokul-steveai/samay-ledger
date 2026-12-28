import { describe, expect, it } from 'vitest'
import { canChangeUserRole, hasPermission, ROOT_ADMIN_EMAIL } from './rbac'

describe('RBAC permission matrix & single-admin governance', () => {
  it('grants admin and owner full permissions including data reset', () => {
    expect(hasPermission('owner', 'data:reset')).toBe(true)
    expect(hasPermission('admin', 'data:reset')).toBe(true)
    expect(hasPermission('admin', 'members:manage')).toBe(true)
    expect(hasPermission('admin', 'digests:send')).toBe(true)
  })

  it('allows manager to send digests but not manage members', () => {
    expect(hasPermission('manager', 'digests:send')).toBe(true)
    expect(hasPermission('manager', 'members:manage')).toBe(false)
  })

  it('restricts viewer to read-only and previews', () => {
    expect(hasPermission('viewer', 'sessions:read')).toBe(true)
    expect(hasPermission('viewer', 'digests:preview')).toBe(true)
    expect(hasPermission('viewer', 'sessions:write')).toBe(false)
    expect(hasPermission('viewer', 'digests:send')).toBe(false)
  })

  it('sets gokul.stevesai@gmail.com as the single immutable root admin', () => {
    expect(ROOT_ADMIN_EMAIL).toBe('gokul.stevesai@gmail.com')

    const demoteAttempt = canChangeUserRole({
      actorRole: 'admin',
      targetEmail: 'gokul.stevesai@gmail.com',
      targetIsRootAdmin: true,
      targetCurrentRole: 'admin',
      nextRole: 'member',
    })
    expect(demoteAttempt.allowed).toBe(false)
  })

  it('allows only an existing admin to appoint another admin', () => {
    const byAdmin = canChangeUserRole({
      actorRole: 'admin',
      targetEmail: 'teammate@company.com',
      targetCurrentRole: 'member',
      nextRole: 'admin',
    })
    expect(byAdmin.allowed).toBe(true)

    const byManager = canChangeUserRole({
      actorRole: 'manager',
      targetEmail: 'teammate@company.com',
      targetCurrentRole: 'member',
      nextRole: 'admin',
    })
    expect(byManager.allowed).toBe(false)

    const byMember = canChangeUserRole({
      actorRole: 'member',
      targetEmail: 'teammate@company.com',
      targetCurrentRole: 'member',
      nextRole: 'admin',
    })
    expect(byMember.allowed).toBe(false)
  })
})
