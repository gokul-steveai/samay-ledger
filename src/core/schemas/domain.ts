import { z } from 'zod'

export const DateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected ISO date key YYYY-MM-DD')

export const SessionSourceSchema = z.enum(['live', 'manual', 'ai', 'calendar'])
export const LeaveTypeSchema = z.enum(['pto', 'sick', 'holiday', 'half_day'])
export const DensitySchema = z.enum(['compact', 'comfortable', 'spacious'])
export const RadiusSchema = z.enum(['crisp', 'balanced', 'soft'])
export const SurfaceStyleSchema = z.enum(['flat', 'hairline', 'glass'])
export const MotionLevelSchema = z.enum(['full', 'subtle', 'reduced'])
export const ThemePresetIdSchema = z.enum([
  'obsidian-signal',
  'alabaster-ledger',
  'glacier-glass',
  'solar-drift',
])
export const WidgetSpanSchema = z.enum(['sm', 'md', 'lg', 'full'])

export const TimeSessionSchema = z.object({
  id: z.string().min(1),
  dateKey: DateKeySchema,
  startAt: z.number().finite(),
  endAt: z.number().finite().nullable(),
  durationMinutes: z.number().finite().min(0),
  title: z.string().max(160),
  category: z.string().min(1).max(60),
  tags: z.array(z.string().max(40)).default([]),
  source: SessionSourceSchema,
  billable: z.boolean().default(false),
  notes: z.string().max(2000).default(''),
  updatedAt: z.number().finite(),
})

export const LeaveEntrySchema = z.object({
  id: z.string().min(1),
  startDateKey: DateKeySchema,
  endDateKey: DateKeySchema,
  type: LeaveTypeSchema,
  hoursCredited: z.number().finite().min(0).max(24),
  note: z.string().max(500).default(''),
  updatedAt: z.number().finite(),
})

export const DigestLogSchema = z.object({
  id: z.string().min(1),
  period: z.enum(['daily', 'weekly', 'monthly', 'short_time', 'upcoming']),
  recipient: z.string().min(3).max(400),
  subject: z.string().min(1).max(200),
  sentAt: z.number().finite(),
  status: z.enum(['sent', 'preview', 'draft', 'failed']),
  summaryHash: z.string().min(1),
})

export const WidgetLayoutItemSchema = z.object({
  widgetId: z.string().min(1),
  order: z.number().int().min(0),
  enabled: z.boolean(),
  span: WidgetSpanSchema,
})

export const WeekdayTargetsSchema = z.object({
  mon: z.number().min(0).max(24),
  tue: z.number().min(0).max(24),
  wed: z.number().min(0).max(24),
  thu: z.number().min(0).max(24),
  fri: z.number().min(0).max(24),
  sat: z.number().min(0).max(24),
  sun: z.number().min(0).max(24),
})

export const FeatureFlagsSchema = z.object({
  'core.timer': z.boolean().default(true),
  'core.ledger': z.boolean().default(true),
  'core.leave': z.boolean().default(true),
  'ui.dials': z.boolean().default(true),
  'ai.insights': z.boolean().default(true),
  'analytics.focus': z.boolean().default(true),
  'comms.email': z.boolean().default(true),
})

export const SettingsProfileSchema = z.object({
  id: z.literal('default'),
  schemaVersion: z.number().int().min(1).default(1),
  onboarded: z.boolean().default(false),
  timezone: z.string().min(1),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]).default(1),
  weekdayTargets: WeekdayTargetsSchema,
  targetOverrides: z.record(DateKeySchema, z.number().min(0).max(24)).default({}),
  categories: z.array(z.string().min(1).max(40)).min(1),
  themePresetId: ThemePresetIdSchema.default('obsidian-signal'),
  customAccentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().default(null),
  surfaceStyle: SurfaceStyleSchema.default('hairline'),
  radius: RadiusSchema.default('balanced'),
  density: DensitySchema.default('comfortable'),
  motionLevel: MotionLevelSchema.default('full'),
  featureFlags: FeatureFlagsSchema,
  widgets: z.array(WidgetLayoutItemSchema),
  emailRecipient: z.string().default(''),
  updatedAt: z.number().finite(),
})

export const LeaveAuditActionSchema = z.enum(['credit', 'debit', 'apply', 'cancel'])

export const LeaveBalancesSchema = z.object({
  pto: z.number().finite().min(0).default(15),
  sick: z.number().finite().min(0).default(10),
  holiday: z.number().finite().min(0).default(0),
  half_day: z.number().finite().min(0).default(0),
})

export const LeaveAuditLogSchema = z.object({
  id: z.string().min(1),
  leaveType: LeaveTypeSchema,
  action: LeaveAuditActionSchema,
  deltaDays: z.number().finite(),
  balanceBefore: z.number().finite().min(0),
  balanceAfter: z.number().finite().min(0),
  leaveEntryId: z.string().nullable().default(null),
  reason: z.string().max(300).default(''),
  createdAt: z.number().finite(),
})

export const LedgerBackupSchema = z.object({
  schemaVersion: z.number().int().min(1),
  exportedAt: z.number().finite(),
  app: z.string().min(1),
  sessions: z.array(TimeSessionSchema),
  leaves: z.array(LeaveEntrySchema),
  leaveBalances: LeaveBalancesSchema.optional(),
  leaveAuditLogs: z.array(LeaveAuditLogSchema).default([]),
  digestLogs: z.array(DigestLogSchema).default([]),
  settings: SettingsProfileSchema,
})

export type DateKey = z.infer<typeof DateKeySchema>
export type SessionSource = z.infer<typeof SessionSourceSchema>
export type LeaveType = z.infer<typeof LeaveTypeSchema>
export type LeaveAuditAction = z.infer<typeof LeaveAuditActionSchema>
export type LeaveBalances = z.infer<typeof LeaveBalancesSchema>
export type LeaveAuditLog = z.infer<typeof LeaveAuditLogSchema>
export type Density = z.infer<typeof DensitySchema>
export type Radius = z.infer<typeof RadiusSchema>
export type SurfaceStyle = z.infer<typeof SurfaceStyleSchema>
export type MotionLevel = z.infer<typeof MotionLevelSchema>
export type ThemePresetId = z.infer<typeof ThemePresetIdSchema>
export type WidgetSpan = z.infer<typeof WidgetSpanSchema>
export type TimeSession = z.infer<typeof TimeSessionSchema>
export type LeaveEntry = z.infer<typeof LeaveEntrySchema>
export type DigestLog = z.infer<typeof DigestLogSchema>
export type WidgetLayoutItem = z.infer<typeof WidgetLayoutItemSchema>
export type WeekdayTargets = z.infer<typeof WeekdayTargetsSchema>
export type FeatureFlags = z.infer<typeof FeatureFlagsSchema>
export type SettingsProfile = z.infer<typeof SettingsProfileSchema>
export type LedgerBackup = z.infer<typeof LedgerBackupSchema>
