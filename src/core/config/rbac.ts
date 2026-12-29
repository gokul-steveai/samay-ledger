export type Role = 'owner' | 'admin' | 'manager' | 'member' | 'viewer'

/** The single immutable root administrator email. */
export const ROOT_ADMIN_EMAIL = (
  process.env.ROOT_ADMIN_EMAIL || 'gokul.stevesai@gmail.com'
)
  .trim()
  .toLowerCase()

export type Permission =
  | 'sessions:read'
  | 'sessions:write'
  | 'leave:read'
  | 'leave:write'
  | 'digests:preview'
  | 'digests:send'
  | 'settings:manage'
  | 'members:manage'
  | 'data:export'
  | 'data:reset'

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  manager: 'Manager',
  member: 'Member',
  viewer: 'Viewer',
}

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: 'Full control over workspace, roles, billing, and data reset.',
  admin: 'Primary administrator. Only an Admin can appoint another Admin.',
  manager: 'Log time, manage leave, preview and send team email digests.',
  member: 'Log and manage own time sessions, leave entries, and backups.',
  viewer: 'Read-only access to dashboards, heatmaps, and report previews.',
}

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: [
    'sessions:read',
    'sessions:write',
    'leave:read',
    'leave:write',
    'digests:preview',
    'digests:send',
    'settings:manage',
    'members:manage',
    'data:export',
    'data:reset',
  ],
  admin: [
    'sessions:read',
    'sessions:write',
    'leave:read',
    'leave:write',
    'digests:preview',
    'digests:send',
    'settings:manage',
    'members:manage',
    'data:export',
    'data:reset',
  ],
  manager: [
    'sessions:read',
    'sessions:write',
    'leave:read',
    'leave:write',
    'digests:preview',
    'digests:send',
    'data:export',
  ],
  member: [
    'sessions:read',
    'sessions:write',
    'leave:read',
    'leave:write',
    'digests:preview',
    'data:export',
  ],
  viewer: ['sessions:read', 'leave:read', 'digests:preview'],
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission)
}

export function isAdminRole(role: Role): boolean {
  return role === 'admin' || role === 'owner'
}

export function isSuperAdminUser(user: {
  email: string
  isRootAdmin?: boolean
}): boolean {
  return (
    Boolean(user.isRootAdmin) ||
    user.email.trim().toLowerCase() === ROOT_ADMIN_EMAIL
  )
}

/**
 * Strict Admin Governance Rule:
 * - Only an existing Admin (or Owner) can promote/manage Admin roles.
 * - The single root admin (`gokul.stevesai@gmail.com`) can never be demoted.
 */
export function canChangeUserRole(input: {
  actorRole: Role
  targetEmail: string
  targetIsRootAdmin?: boolean
  targetCurrentRole: Role
  nextRole: Role
}): { allowed: boolean; reason?: string } {
  if (!hasPermission(input.actorRole, 'members:manage')) {
    return { allowed: false, reason: 'Insufficient role to manage members.' }
  }

  const normalizedTarget = input.targetEmail.trim().toLowerCase()
  const isRoot =
    Boolean(input.targetIsRootAdmin) || normalizedTarget === ROOT_ADMIN_EMAIL

  if (isRoot && input.nextRole !== 'admin') {
    return {
      allowed: false,
      reason: `Root admin (${ROOT_ADMIN_EMAIL}) cannot be demoted.`,
    }
  }

  if (
    (input.nextRole === 'admin' || input.targetCurrentRole === 'admin') &&
    !isAdminRole(input.actorRole)
  ) {
    return {
      allowed: false,
      reason: 'Only an existing Admin can promote or modify an Admin role.',
    }
  }

  if (
    (input.nextRole === 'owner' || input.targetCurrentRole === 'owner') &&
    input.actorRole !== 'owner'
  ) {
    return {
      allowed: false,
      reason: 'Only an Owner can assign or modify the Owner role.',
    }
  }

  return { allowed: true }
}

export const ALL_ROLES: Role[] = ['owner', 'admin', 'manager', 'member', 'viewer']
