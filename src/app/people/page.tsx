'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Search, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { EmployeeCard } from '@/components/people/EmployeeCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import { MetricCard } from '@/components/ui/MetricCard'
import { PageHeader } from '@/components/ui/PageHeader'
import { API_ROUTES, PAGE_COPY, ROUTES } from '@/core/config/constants'
import type { DepartmentRecord, EmployeeDirectoryItem } from '@/modules/people/domain'
import { useAuthStore } from '@/stores/useAuthStore'

const EmployeeProfileModal = dynamic(
  () =>
    import('@/components/people/EmployeeProfileModal').then(
      (mod) => mod.EmployeeProfileModal,
    ),
  { ssr: false },
)

export default function PeopleDirectoryPage() {
  const authUser = useAuthStore((state) => state.user)
  const canManage = useAuthStore((state) => state.can('members:manage'))

  const [employees, setEmployees] = useState<EmployeeDirectoryItem[]>([])
  const [departments, setDepartments] = useState<DepartmentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)
  const [search, setSearch] = useState('')
  const [selectedDepartment, setSelectedDepartment] = useState('all')
  const [editingEmployee, setEditingEmployee] = useState<EmployeeDirectoryItem | null>(null)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HRMS_PEOPLE)
      .then((res) => res.json())
      .then((data: { employees?: EmployeeDirectoryItem[]; departments?: DepartmentRecord[]; error?: string }) => {
        if (!active) return
        if (data.error) {
          toast.error(data.error)
        } else {
          setEmployees(data.employees ?? [])
          setDepartments(data.departments ?? [])
        }
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        toast.error('Unable to load people directory.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase()
    return employees.filter((employee) => {
      const matchesDept =
        selectedDepartment === 'all' ||
        (selectedDepartment === 'unassigned'
          ? !employee.departmentId
          : employee.departmentId === selectedDepartment)
      const matchesQuery =
        !query ||
        employee.name.toLowerCase().includes(query) ||
        employee.email.toLowerCase().includes(query) ||
        employee.jobTitle.toLowerCase().includes(query) ||
        employee.employeeCode.toLowerCase().includes(query)
      return matchesDept && matchesQuery
    })
  }, [employees, search, selectedDepartment])

  const activeCount = employees.filter((employee) => employee.employmentStatus === 'active').length

  return (
    <div className="space-y-6">
      <PageHeader
        title={PAGE_COPY.PEOPLE.title}
        description={PAGE_COPY.PEOPLE.description}
        actions={
          canManage ? (
            <Link
              href={`${ROUTES.ADMIN}?tab=departments`}
              className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Manage Departments
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label="Total Employees" value={String(employees.length)} />
        <MetricCard label="Active" value={String(activeCount)} />
        <MetricCard label="Departments" value={String(departments.length)} />
        <MetricCard label="Showing" value={String(filteredEmployees.length)} />
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--ink-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, email, role, or employee code..."
            className="w-full rounded-lg border pl-9 pr-3 py-2 text-xs outline-none"
            style={FIELD_STYLE}
          />
        </div>
        <select
          value={selectedDepartment}
          onChange={(event) => setSelectedDepartment(event.target.value)}
          className="rounded-lg border px-3 py-2 text-xs outline-none sm:w-56"
          style={FIELD_STYLE}
          aria-label="Filter by department"
        >
          <option value="all">All departments</option>
          <option value="unassigned">Unassigned</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name} ({department.memberCount})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
          Loading directory...
        </p>
      ) : filteredEmployees.length === 0 ? (
        <EmptyState message="No employees match. Try adjusting your search or department filter." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEmployees.map((employee) => (
            <EmployeeCard
              key={employee.userId}
              employee={employee}
              canEdit={canManage || employee.userId === authUser?.id}
              onEdit={setEditingEmployee}
            />
          ))}
        </div>
      )}

      {editingEmployee && (
        <EmployeeProfileModal
          employee={editingEmployee}
          employees={employees}
          departments={departments}
          canManage={canManage}
          onClose={() => setEditingEmployee(null)}
          onSaved={() => {
            setEditingEmployee(null)
            setReloadTick((tick) => tick + 1)
          }}
        />
      )}
    </div>
  )
}
