import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const organizations = pgTable('organizations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const organizationWorkPolicies = pgTable('organization_work_policies', {
  organizationId: text('organization_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  timezone: text('timezone').notNull().default('UTC'),
  weekStartsOn: smallint('week_starts_on').notNull().default(1),
  monHours: doublePrecision('mon_hours').notNull().default(8.5),
  tueHours: doublePrecision('tue_hours').notNull().default(8.5),
  wedHours: doublePrecision('wed_hours').notNull().default(8.5),
  thuHours: doublePrecision('thu_hours').notNull().default(8.5),
  friHours: doublePrecision('fri_hours').notNull().default(8.5),
  satHours: doublePrecision('sat_hours').notNull().default(0),
  sunHours: doublePrecision('sun_hours').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const leaveAccrualPolicies = pgTable(
  'leave_accrual_policies',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    leaveType: text('leave_type').notNull(),
    accrualFrequency: text('accrual_frequency').notNull().default('monthly'),
    accrualDaysPerMonth: doublePrecision('accrual_days_per_month').notNull().default(0),
    annualCapDays: doublePrecision('annual_cap_days').notNull().default(0),
    carryForwardLimitDays: doublePrecision('carry_forward_limit_days').notNull().default(0),
    lastAccruedAt: timestamp('last_accrued_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.leaveType] })],
)

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').references(() => organizations.id, {
      onDelete: 'restrict',
    }),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull(),
    isRootAdmin: boolean('is_root_admin').notNull().default(false),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    invitedByUserId: text('invited_by_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_users_single_root_admin')
      .on(table.isRootAdmin)
      .where(sql`${table.isRootAdmin} = TRUE`),
    index('idx_users_organization_id').on(table.organizationId),
  ],
)

export const organizationMemberships = pgTable(
  'organization_memberships',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'),
    status: text('status').notNull().default('active'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId] }),
    index('idx_org_memberships_user_id').on(table.userId),
  ],
)

export const organizationHolidays = pgTable(
  'organization_holidays',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    holidayDate: date('holiday_date', { mode: 'string' }).notNull(),
    name: text('name').notNull(),
    createdByUserId: text('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_org_holidays_org_date').on(table.organizationId, table.holidayDate),
  ],
)

export const organizationInvitations = pgTable(
  'organization_invitations',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').notNull().default('member'),
    invitedByUserId: text('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_org_invitations_org_id').on(table.organizationId),
    index('idx_org_invitations_email').on(table.email),
  ],
)

export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_email_verification_tokens_user_id').on(table.userId)],
)

export const timeSessions = pgTable(
  'time_sessions',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workDate: date('work_date', { mode: 'string' }).notNull(),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }),
    durationMinutes: doublePrecision('duration_minutes').notNull().default(0),
    title: text('title').notNull(),
    category: text('category').notNull(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    source: text('source').notNull(),
    billable: boolean('billable').notNull().default(false),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_time_sessions_user_date').on(table.userId, table.workDate),
    index('idx_time_sessions_org_user_date').on(
      table.organizationId,
      table.userId,
      table.workDate,
    ),
  ],
)

export const leaveEntries = pgTable(
  'leave_entries',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(),
    type: text('type').notNull(),
    hoursCredited: doublePrecision('hours_credited').notNull(),
    status: text('status').notNull().default('approved'),
    reviewedByUserId: text('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_leave_entries_user_range').on(
      table.userId,
      table.startDate,
      table.endDate,
    ),
    index('idx_leave_entries_org_user_range').on(
      table.organizationId,
      table.userId,
      table.startDate,
      table.endDate,
    ),
  ],
)

export const leaveBalances = pgTable(
  'leave_balances',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    leaveType: text('leave_type').notNull(),
    balanceDays: doublePrecision('balance_days').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId, table.leaveType] }),
  ],
)

export const leaveAuditLogs = pgTable(
  'leave_audit_logs',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    actorUserId: text('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    leaveType: text('leave_type').notNull(),
    action: text('action').notNull(),
    deltaDays: doublePrecision('delta_days').notNull(),
    balanceBefore: doublePrecision('balance_before').notNull(),
    balanceAfter: doublePrecision('balance_after').notNull(),
    leaveEntryId: text('leave_entry_id'),
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_leave_audit_user_created').on(table.userId, table.createdAt),
    index('idx_leave_audit_org_user_created').on(
      table.organizationId,
      table.userId,
      table.createdAt,
    ),
  ],
)

export const digestLogs = pgTable(
  'digest_logs',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    period: text('period').notNull(),
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    status: text('status').notNull(),
    summaryHash: text('summary_hash').notNull(),
  },
  (table) => [index('idx_digest_logs_sent_at').on(table.sentAt)],
)

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    action: text('action').notNull(),
    actorUserId: text('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    targetUserId: text('target_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    summary: text('summary').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_logs_org_created').on(table.organizationId, table.createdAt),
    index('idx_audit_logs_org_category').on(table.organizationId, table.category),
  ],
)

export const userSettings = pgTable('user_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  profile: jsonb('profile').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const departments = pgTable(
  'departments',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull().default(''),
    leadUserId: text('lead_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_departments_org_name').on(table.organizationId, table.name),
    index('idx_departments_org_id').on(table.organizationId),
  ],
)

export const employeeProfiles = pgTable(
  'employee_profiles',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    employeeCode: text('employee_code').notNull().default(''),
    jobTitle: text('job_title').notNull().default(''),
    departmentId: text('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    managerUserId: text('manager_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    employmentType: text('employment_type').notNull().default('full_time'),
    employmentStatus: text('employment_status').notNull().default('active'),
    joinDate: date('join_date', { mode: 'string' }),
    birthDate: date('birth_date', { mode: 'string' }),
    phone: text('phone').notNull().default(''),
    location: text('location').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_employee_profiles_org_id').on(table.organizationId),
    index('idx_employee_profiles_department_id').on(table.departmentId),
  ],
)

export const attendanceRegularizations = pgTable(
  'attendance_regularizations',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workDate: date('work_date', { mode: 'string' }).notNull(),
    requestedCheckIn: text('requested_check_in').notNull().default(''),
    requestedCheckOut: text('requested_check_out').notNull().default(''),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('pending'),
    reviewedByUserId: text('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewNote: text('review_note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_attendance_reg_org_status').on(table.organizationId, table.status),
    index('idx_attendance_reg_user_date').on(table.userId, table.workDate),
  ],
)

export const announcements = pgTable(
  'announcements',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    category: text('category').notNull().default('general'),
    pinned: boolean('pinned').notNull().default(false),
    authorUserId: text('author_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_announcements_org_created').on(table.organizationId, table.createdAt),
  ],
)

export const emailTemplates = pgTable(
  'email_templates',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    templateKey: text('template_key').notNull(),
    name: text('name').notNull(),
    subject: text('subject').notNull(),
    heading: text('heading').notNull(),
    bodyText: text('body_text').notNull(),
    ctaLabel: text('cta_label').notNull().default(''),
    ctaUrl: text('cta_url').notNull().default(''),
    accentColor: text('accent_color').notNull().default('#0f766e'),
    footerText: text('footer_text').notNull().default(''),
    enabled: boolean('enabled').notNull().default(true),
    updatedByUserId: text('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_email_templates_org_key').on(table.organizationId, table.templateKey),
  ],
)

export const shortTimeAlertConfigs = pgTable('short_time_alert_configs', {
  organizationId: text('organization_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  enabled: boolean('enabled').notNull().default(false),
  minShortfallMinutes: integer('min_shortfall_minutes').notNull().default(60),
  scheduleDays: jsonb('schedule_days').$type<number[]>().notNull().default([5]),
  notifyEmployee: boolean('notify_employee').notNull().default(true),
  notifyAdmin: boolean('notify_admin').notNull().default(false),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  updatedByUserId: text('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
