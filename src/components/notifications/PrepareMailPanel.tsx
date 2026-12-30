'use client'

import { useEffect, useMemo, useState } from 'react'
import { Copy, ExternalLink, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import { API_ROUTES } from '@/core/config/constants'
import type { EmployeeDirectoryItem } from '@/modules/people/domain'
import { useAuthStore } from '@/stores/useAuthStore'

type MailTopic = 'summary' | 'leave' | 'regularization' | 'general'

interface PrepareMailPanelProps {
  periodLabel: string
  loggedLabel: string
  targetLabel: string
  coveragePct: number
}

const TOPIC_LABELS: Record<MailTopic, string> = {
  summary: 'Weekly Summary',
  leave: 'Leave Request',
  regularization: 'Attendance Fix',
  general: 'General Inquiry',
}

export function PrepareMailPanel({
  periodLabel,
  loggedLabel,
  targetLabel,
  coveragePct,
}: PrepareMailPanelProps) {
  const authUser = useAuthStore((state) => state.user)
  const [directory, setDirectory] = useState<EmployeeDirectoryItem[]>([])
  const [recipientEmail, setRecipientEmail] = useState('')
  const [topic, setTopic] = useState<MailTopic>('summary')
  const [note, setNote] = useState('')

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HRMS_PEOPLE)
      .then((res) => res.json())
      .then((data: { employees?: EmployeeDirectoryItem[] }) => {
        if (!active) return
        setDirectory(data.employees ?? [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const recipients = useMemo(() => {
    const me = directory.find((item) => item.userId === authUser?.id)
    const options: Array<{ email: string; label: string }> = []
    const seen = new Set<string>()

    if (me?.managerUserId) {
      const manager = directory.find((item) => item.userId === me.managerUserId)
      if (manager && !seen.has(manager.email)) {
        seen.add(manager.email)
        options.push({ email: manager.email, label: `${manager.name} (Manager)` })
      }
    }

    for (const member of directory) {
      if (member.userId === authUser?.id) continue
      if (
        (member.role === 'admin' || member.role === 'owner' || member.role === 'manager') &&
        !seen.has(member.email)
      ) {
        seen.add(member.email)
        options.push({
          email: member.email,
          label: `${member.name} (${member.role === 'manager' ? 'Manager' : 'HR / Admin'})`,
        })
      }
    }
    return options
  }, [directory, authUser?.id])

  const selectedEmail = recipientEmail || recipients[0]?.email || ''
  const senderName = authUser?.name ?? 'Employee'

  const draft = useMemo(() => {
    const extra = note.trim() ? `\n\n${note.trim()}` : ''
    if (topic === 'summary') {
      return {
        subject: `Timesheet Summary: ${periodLabel} (${senderName})`,
        body: `Hi,\n\nSharing my timesheet summary for ${periodLabel}:\n- Logged: ${loggedLabel}\n- Target: ${targetLabel}\n- Coverage: ${Math.round(coveragePct)}%${extra}\n\nBest regards,\n${senderName}`,
      }
    }
    if (topic === 'leave') {
      return {
        subject: `Leave Request (${senderName})`,
        body: `Hi,\n\nI would like to request leave and wanted to give you a quick heads up.${extra}\n\nBest regards,\n${senderName}`,
      }
    }
    if (topic === 'regularization') {
      return {
        subject: `Attendance Regularization Request (${senderName})`,
        body: `Hi,\n\nPlease review my attendance regularization request for ${periodLabel}.${extra}\n\nBest regards,\n${senderName}`,
      }
    }
    return {
      subject: `Quick HR Query (${senderName})`,
      body: `Hi,\n\n${note.trim() || 'I had a quick question regarding my schedule / attendance.'}\n\nBest regards,\n${senderName}`,
    }
  }, [topic, periodLabel, senderName, loggedLabel, targetLabel, coveragePct, note])

  const mailtoHref = `mailto:${encodeURIComponent(selectedEmail)}?subject=${encodeURIComponent(
    draft.subject,
  )}&body=${encodeURIComponent(draft.body)}`

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        `To: ${selectedEmail}\nSubject: ${draft.subject}\n\n${draft.body}`,
      )
      toast.success('Email draft copied to clipboard')
    } catch {
      toast.error('Unable to copy draft')
    }
  }

  return (
    <section className="chrono-card space-y-4">
      <div className="flex items-center gap-2">
        <Mail className="h-4 w-4" style={{ color: 'var(--accent)' }} />
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Prepare Mail to Manager / HR
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Draft a message using your live hours and open it in your email app.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1 text-xs">
          <span style={{ color: 'var(--ink-muted)' }}>Recipient</span>
          {recipients.length > 0 ? (
            <select
              value={selectedEmail}
              onChange={(event) => setRecipientEmail(event.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs"
              style={FIELD_STYLE}
            >
              {recipients.map((option) => (
                <option key={option.email} value={option.email}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="email"
              value={recipientEmail}
              onChange={(event) => setRecipientEmail(event.target.value)}
              placeholder="manager@company.com"
              className="w-full rounded-lg border px-3 py-2 text-xs"
              style={FIELD_STYLE}
            />
          )}
        </label>

        <label className="space-y-1 text-xs">
          <span style={{ color: 'var(--ink-muted)' }}>Topic</span>
          <select
            value={topic}
            onChange={(event) => setTopic(event.target.value as MailTopic)}
            className="w-full rounded-lg border px-3 py-2 text-xs"
            style={FIELD_STYLE}
          >
            {Object.entries(TOPIC_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-1 text-xs">
        <span style={{ color: 'var(--ink-muted)' }}>Additional Note (optional)</span>
        <textarea
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Add context for your manager or HR..."
          className="w-full rounded-lg border px-3 py-2 text-xs"
          style={FIELD_STYLE}
        />
      </label>

      <div
        className="rounded-lg border p-3 space-y-1 text-xs"
        style={{ borderColor: 'var(--border)', background: 'var(--surface-elevated)' }}
      >
        <p className="font-medium" style={{ color: 'var(--ink)' }}>
          Subject: {draft.subject}
        </p>
        <pre
          className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed"
          style={{ color: 'var(--ink-muted)' }}
        >
          {draft.body}
        </pre>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <a
          href={mailtoHref}
          className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open in Mail App
        </a>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy Draft
        </button>
      </div>
    </section>
  )
}
