import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withTenantRoute } from '@/lib/tenantContext'
import {
  createTenantDepartment,
  deleteTenantDepartment,
  listTenantDepartments,
  updateDepartment,
} from '@/modules/people/application'

const CreateDepartmentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().max(20).default(''),
  leadUserId: z.string().min(1).nullable().default(null),
})

const UpdateDepartmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().max(20).default(''),
  leadUserId: z.string().min(1).nullable().default(null),
})

export async function GET() {
  return withTenantRoute('sessions:read', async () => {
    try {
      const departments = await listTenantDepartments()
      return NextResponse.json({ departments })
    } catch (error) {
      console.error('[hrms/departments] list failed:', error)
      return NextResponse.json({ error: 'Unable to load departments.' }, { status: 500 })
    }
  })
}

export async function POST(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = CreateDepartmentSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid department payload.' },
          { status: 400 },
        )
      }

      const department = await createTenantDepartment({
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        leadUserId: parsed.data.leadUserId,
        actorUserId: context.userId,
      })

      return NextResponse.json({ ok: true, department }, { status: 201 })
    } catch (error) {
      const pgCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : ''
      if (pgCode === '23505') {
        return NextResponse.json(
          { error: 'A department with that name already exists.' },
          { status: 409 },
        )
      }
      console.error('[hrms/departments] create failed:', error)
      return NextResponse.json({ error: 'Unable to create department.' }, { status: 500 })
    }
  })
}

export async function PATCH(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = UpdateDepartmentSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid department update payload.' },
          { status: 400 },
        )
      }

      const department = await updateDepartment({
        id: parsed.data.id,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        leadUserId: parsed.data.leadUserId,
        actorUserId: context.userId,
      })

      if (!department) {
        return NextResponse.json(
          { error: 'Department or lead employee not found in organization.' },
          { status: 404 },
        )
      }

      return NextResponse.json({ ok: true, department })
    } catch (error) {
      const pgCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : ''
      if (pgCode === '23505') {
        return NextResponse.json(
          { error: 'A department with that name already exists.' },
          { status: 409 },
        )
      }
      console.error('[hrms/departments] update failed:', error)
      return NextResponse.json({ error: 'Unable to update department.' }, { status: 500 })
    }
  })
}

export async function DELETE(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    const departmentId = new URL(request.url).searchParams.get('id')?.trim()
    if (!departmentId) {
      return NextResponse.json({ error: 'Department id is required.' }, { status: 400 })
    }

    try {
      const deleted = await deleteTenantDepartment(departmentId, context.userId)
      if (!deleted) {
        return NextResponse.json({ error: 'Department not found.' }, { status: 404 })
      }
      return NextResponse.json({ ok: true })
    } catch (error) {
      console.error('[hrms/departments] delete failed:', error)
      return NextResponse.json({ error: 'Unable to delete department.' }, { status: 500 })
    }
  })
}
