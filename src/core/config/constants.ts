export const ROUTES = {
  HOME: '/',
  DASHBOARD: '/dashboard',
  ADMIN: '/admin',
  MONTHLY: '/monthly',
  LEAVE: '/leave',
  INSIGHTS: '/insights',
  SETTINGS: '/settings',
  LOGIN: '/login',
  SIGNUP: '/signup',
} as const

export const API_ROUTES = {
  HEALTH: '/api/health',
  AI_PARSE_ENTRY: '/api/ai/parse-entry',
  EMAIL_SEND_DIGEST: '/api/email/send-digest',
  EMAIL_TEST: '/api/email/test',
  AUTH_LOGIN: '/api/auth/login',
  AUTH_SIGNUP: '/api/auth/signup',
  AUTH_LOGOUT: '/api/auth/logout',
  AUTH_ME: '/api/auth/me',
  LEDGER_SYNC: '/api/ledger/sync',
  ADMIN_TIME_SUMMARY: '/api/admin/time-summary',
  ADMIN_TIMESHEETS: '/api/admin/timesheets',
  ADMIN_USERS: '/api/admin/users',
  ADMIN_POLICIES: '/api/admin/policies',
  ADMIN_LEAVES: '/api/admin/leaves',
  ADMIN_ORGANIZATIONS: '/api/admin/organizations',
  ADMIN_INVITATIONS: '/api/admin/invitations',
  ADMIN_HOLIDAYS: '/api/admin/holidays',
  ADMIN_AUDIT_LOGS: '/api/admin/audit-logs',
  CRON_LEAVE_ACCRUAL: '/api/cron/leave-accrual',
  AUTH_INVITE: '/api/auth/invite',
} as const

export const STORAGE_KEYS = {
  CHANNEL_SYNC: 'chrono-atelier-sync-v1',
  DB_NAME: 'chrono-atelier-db',
} as const

export const NAV_LABELS = {
  WEEK: 'Week',
  DASHBOARD: 'Dashboard',
  ADMIN: 'Admin',
  MONTH: 'Month',
  LEAVE: 'Leave',
  REPORTS: 'Reports',
  SETTINGS: 'Settings',
} as const

export const PAGE_COPY = {
  DASHBOARD: {
    title: 'Dashboard',
    description: 'Summary of your logged hours, targets, and activity.',
    logTimeAction: 'Log time',
    reportsAction: 'Reports',
  },
  ADMIN: {
    title: 'Administration',
    description: 'Manage members, roles, database status, and email settings.',
    restrictedTitle: 'Admin access required',
    restrictedHint: 'You need an admin role to view this page.',
  },
  REPORTS: {
    title: 'Reports',
    description: 'Create, preview, and email time reports.',
    defaultFooter: 'Sent from Chrono Atelier',
  },
} as const

export const COMMON_COPY = {
  FALLBACK_EMAIL: 'you@example.com',
  SIGN_IN: 'Sign in',
  SIGN_OUT: 'Sign out',
  CHECK_IN: 'Start',
  CHECK_OUT: 'Stop',
} as const
