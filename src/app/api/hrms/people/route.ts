import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminRole } from '@/core/config/rbac'
import { withTenantRoute } from '@/lib/tenantContext'
import {
  listTenantDepartments,
  listTenantDirectory,
  softDeleteEmployee,
  upsertEmployeeProfile,
} from '@/modules/people/application'

const UpdateProfileSchema = z.object({
  userId: z.string().min(1).optional(),
  employeeCode: z.string().max(40).optional(),
  jobTitle: z.string().max(120).optional(),
  departmentId: z.string().min(1).nullable().optional(),
  managerUserId: z.string().min(1).nullable().optional(),
  employmentType: z.enum(['full_time', 'part_time', 'contract', 'intern']).optional(),
  employmentStatus: z.enum(['active', 'onboarding', 'on_leave', 'exited']).optional(),
  joinDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  phone: z.string().max(40).optional(),
  location: z.string().max(120).optional(),
})

export async function GET() {
  return withTenantRoute('sessions:read', async (context) => {
    try {
      const [allEmployees, departments] = await Promise.all([
        listTenantDirectory(),
        listTenantDepartments(),
      ])

      const employees = isAdminRole(context.role)
        ? allEmployees
        : context.role === 'manager'
          ? allEmployees.filter(
              (employee) =>
                employee.userId === context.userId ||
                employee.managerUserId === context.userId,
            )
          : allEmployees.filter((employee) => employee.userId === context.userId)

      return NextResponse.json({ employees, departments })
    } catch (error) {
      console.error('[hrms/people] load failed:', error)
      return NextResponse.json({ error: 'Unable to load directory.' }, { status: 500 })
    }
  })
}

export async function PATCH(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = UpdateProfileSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid profile payload.' },
          { status: 400 },
        )
      }

      const targetUserId = parsed.data.userId ?? context.userId
      const updated = await upsertEmployeeProfile({
        userId: targetUserId,
        actorUserId: context.userId,
        ...parsed.data,
      })
      if (!updated) {
        return NextResponse.json({ error: 'Employee not found in organization.' }, { status: 404 })
      }

      return NextResponse.json({ ok: true })
    } catch (error) {
      console.error('[hrms/people] update failed:', error)
      return NextResponse.json({ error: 'Unable to update employee profile.' }, { status: 500 })
    }
  })
}

export async function DELETE(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    const userId = new URL(request.url).searchParams.get('userId')?.trim()
    if (!userId) {
      return NextResponse.json({ error: 'Employee userId is required.' }, { status: 400 })
    }

    try {
      const result = await softDeleteEmployee({
        userId,
        actorUserId: context.userId,
      })
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status })
      }
      return NextResponse.json({ ok: true })
    } catch (error) {
      console.error('[hrms/people] soft delete failed:', error)
      return NextResponse.json({ error: 'Unable to remove employee.' }, { status: 500 })
    }
  })
}
