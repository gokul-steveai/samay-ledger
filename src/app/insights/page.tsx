'use client'

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileEdit,
  Save,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { PrepareMailPanel } from '@/components/notifications/PrepareMailPanel'
import { ReportComposerPanel } from '@/components/reports/ReportComposerPanel'
import { ReportReviewPanel } from '@/components/reports/ReportReviewPanel'
import { MetricCard } from '@/components/ui/MetricCard'
import { PageHeader } from '@/components/ui/PageHeader'
import { SegmentedTabs } from '@/components/ui/SegmentedTabs'
import { API_ROUTES, COMMON_COPY, PAGE_COPY } from '@/core/config/constants'
import { THEME_PRESETS } from '@/core/config/themes'
import { formatDuration, getTodayKey } from '@/core/utils/date'
import {
  buildAutoDraftNote,
  computeReportData,
  type ReportMode,
} from '@/core/utils/reports'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'
import type { DigestSections } from '@/adapters/email/template'

export default function InsightsPage() {
  const hydrated = useChronoStore((s) => s.hydrated)
  const sessions = useChronoStore((s) => s.sessions)
  const leaves = useChronoStore((s) => s.leaves)
  const holidays = useChronoStore((s) => s.holidays)
  const settings = useChronoStore((s) => s.settings)
  const digestLogs = useChronoStore((s) => s.digestLogs)
  const activeWeekStartKey = useChronoStore((s) => s.activeWeekStartKey)
  const shiftWeek = useChronoStore((s) => s.shiftWeek)
  const jumpToToday = useChronoStore((s) => s.jumpToToday)
  const recordDigestLog = useChronoStore((s) => s.recordDigestLog)
  const updateSettings = useChronoStore((s) => s.updateSettings)
  const deleteLeave = useChronoStore((s) => s.deleteLeave)
  const canSend = useAuthStore((s) => s.can('digests:send'))

  const [reportMode, setReportMode] = useState<ReportMode>('weekly')
  const [monthYear, setMonthYear] = useState(() => new Date().getFullYear())
  const [month0, setMonth0] = useState(() => new Date().getMonth())
  const [editDateKey, setEditDateKey] = useState<string | null>(null)
  const [recipientDraft, setRecipientDraft] = useState<string | null>(null)
  const [subjectDraft, setSubjectDraft] = useState<string | null>(null)
  const [summaryNote, setSummaryNote] = useState('')
  const [footerNote, setFooterNote] = useState<string>(PAGE_COPY.REPORTS.defaultFooter)
  const [reportThemeMode, setReportThemeMode] = useState<'match' | 'dark' | 'light'>('match')
  const [sections, setSections] = useState<DigestSections>({
    kpis: true,
    dailyBreakdown: true,
    categoryMix: true,
    leaveSummary: true,
    sessionLog: true,
    customNote: true,
  })
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [nowMs] = useState(() => Date.now())

  const todayKey = hydrated ? getTodayKey() : activeWeekStartKey
  const holidayDates = useMemo(
    () => new Set(holidays.map((holiday) => holiday.holidayDate)),
    [holidays],
  )
  const reportData = useMemo(
    () =>
      computeReportData({
        mode: reportMode,
        todayKey,
        activeWeekStartKey,
        monthYear,
        month0,
        sessions,
        leaves,
        settings,
        nowMs,
        holidayDates,
      }),
    [reportMode, todayKey, activeWeekStartKey, monthYear, month0, sessions, leaves, settings, nowMs, holidayDates],
  )

  const shiftPeriod = (delta: number) => {
    setSubjectDraft(null)
    setEditDateKey(null)
    if (reportMode === 'monthly') {
      const dt = new Date(monthYear, month0 + delta, 1)
      setMonthYear(dt.getFullYear())
      setMonth0(dt.getMonth())
    } else {
      shiftWeek(delta)
    }
  }

  const jumpToCurrentPeriod = () => {
    setSubjectDraft(null)
    setEditDateKey(null)
    if (reportMode === 'monthly') {
      const dt = new Date()
      setMonthYear(dt.getFullYear())
      setMonth0(dt.getMonth())
    } else {
      jumpToToday()
    }
  }

  const recipient = recipientDraft ?? (settings.emailRecipient || COMMON_COPY.FALLBACK_EMAIL)
  const subject = subjectDraft ?? reportData.defaultSubject

  const getReportTheme = () => {
    const active = THEME_PRESETS[settings.themePresetId]
    const chosen =
      reportThemeMode === 'match'
        ? active
        : reportThemeMode === 'dark'
          ? THEME_PRESETS['obsidian-signal']
          : THEME_PRESETS['alabaster-ledger']
    return {
      ...chosen.tokens,
      mode: chosen.mode,
      elevated: chosen.tokens.surfaceElevated,
      accent:
        reportThemeMode === 'match' && settings.customAccentHex
          ? settings.customAccentHex
          : chosen.tokens.accent,
    }
  }

  const saveDraft = async () => {
    await recordDigestLog({
      period: reportMode,
      recipient,
      subject,
      sentAt: Date.now(),
      status: 'draft',
      summaryHash: `${reportMode}_${Math.round(reportData.totalLogged)}`,
    })
    toast.success('Draft saved')
  }

  const runDigest = async (previewOnly: boolean) => {
    setBusy(true)
    try {
      const periodSessions = sessions
        .filter((s) => reportData.keySet.has(s.dateKey))
        .map((s) => ({
          dateKey: s.dateKey,
          title: s.title,
          category: s.category,
          duration: formatDuration(
            s.durationMinutes || Math.max(0, (nowMs - s.startAt) / 60000),
          ),
          billable: s.billable,
        }))

      const res = await fetch(API_ROUTES.EMAIL_SEND_DIGEST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: recipient,
          subject,
          periodLabel: reportData.periodLabel,
          totalLogged: formatDuration(reportData.totalLogged),
          totalTarget: formatDuration(reportData.totalTarget),
          deltaLabel:
            reportData.delta >= 0
              ? `+${formatDuration(reportData.delta)} ahead`
              : `${formatDuration(reportData.delta)} left`,
          coveragePct: reportData.pct,
          leaveLabel:
            reportData.totalLeave > 0
              ? `${formatDuration(reportData.totalLeave)} credited leave`
              : 'No leave scheduled',
          summaryNote,
          footerNote,
          previewOnly,
          sections,
          theme: getReportTheme(),
          days: reportData.days.map((d) => ({
            label: `${d.weekdayLabel} ${d.dayNumber}`,
            logged: formatDuration(d.loggedMinutes),
            target: formatDuration(d.effectiveTargetMinutes),
            pct: d.progressPct,
          })),
          categories: reportData.categories.map((c) => ({
            category: c.category,
            duration: formatDuration(c.minutes),
            pct: c.pct,
          })),
          sessions: periodSessions,
        }),
      })
      const data = (await res.json()) as {
        status?: 'sent' | 'preview' | 'failed'
        html?: string
        error?: string
        message?: string
      }
      if (!res.ok) {
        toast.error(data.error ?? data.message ?? 'Failed to send report')
        return
      }
      if (data.html) setPreviewHtml(data.html)
      if (!previewOnly) {
        await updateSettings({ emailRecipient: recipient })
        await recordDigestLog({
          period: reportMode,
          recipient,
          subject,
          sentAt: Date.now(),
          status: data.status ?? 'preview',
          summaryHash: `${reportMode}_${Math.round(reportData.totalLogged)}`,
        })
        toast.success(
          data.status === 'sent' ? 'Email sent via Gmail' : 'Preview generated',
        )
      }
    } catch {
      toast.error('Failed to generate report')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={PAGE_COPY.REPORTS.title}
        description={
          canSend
            ? PAGE_COPY.REPORTS.description
            : 'Review your weekly and monthly logged hours, targets, and coverage.'
        }
        actions={
          canSend ? (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveDraft()}
                className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> Save Draft
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runDigest(true)}
                className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" /> Preview
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runDigest(false)}
                className="chrono-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" /> Send Email
              </button>
            </div>
          ) : (
            <span
              className="rounded-full border px-3 py-1 text-[11px]"
              style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
            >
              Automated emails managed by HR Admin
            </span>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs<ReportMode>
          value={reportMode}
          onChange={(next) => {
            setReportMode(next)
            setSubjectDraft(null)
            setEditDateKey(null)
          }}
          options={[
            { value: 'weekly', label: 'Weekly', icon: CalendarRange },
            { value: 'monthly', label: 'Monthly', icon: CalendarDays },
            { value: 'short_time', label: 'Short-Time Alert', icon: AlertTriangle },
            { value: 'upcoming', label: 'Upcoming Days', icon: FileEdit },
          ]}
        />

        {reportMode !== 'upcoming' && (
          <div
            className="inline-flex items-center gap-2 rounded-xl border px-2 py-1"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              className="p-1.5 rounded-lg opacity-75 hover:opacity-100 cursor-pointer"
              style={{ color: 'var(--ink)' }}
              aria-label={`Previous ${reportMode === 'monthly' ? 'month' : 'week'}`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono-tabular text-xs font-medium px-1" style={{ color: 'var(--ink)' }}>
              {reportData.periodLabel}
            </span>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              className="p-1.5 rounded-lg opacity-75 hover:opacity-100 cursor-pointer"
              style={{ color: 'var(--ink)' }}
              aria-label={`Next ${reportMode === 'monthly' ? 'month' : 'week'}`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={jumpToCurrentPeriod}
              className="chrono-pill cursor-pointer"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              Current
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="Logged" value={formatDuration(reportData.totalLogged)} />
        <MetricCard label="Target" value={formatDuration(reportData.totalTarget)} />
        <MetricCard
          label="Coverage"
          value={`${Math.round(reportData.pct)}%`}
          color={reportData.pct >= 100 ? 'var(--covered)' : 'var(--accent)'}
        />
      </div>

      <ReportReviewPanel
        reportData={reportData}
        leaves={leaves}
        editDateKey={editDateKey}
        nowMs={nowMs}
        onSelectDate={setEditDateKey}
        onDeleteLeave={deleteLeave}
      />

      {!canSend && (
        <PrepareMailPanel
          periodLabel={reportData.periodLabel}
          loggedLabel={formatDuration(reportData.totalLogged)}
          targetLabel={formatDuration(reportData.totalTarget)}
          coveragePct={reportData.pct}
        />
      )}

      {canSend && (
        <ReportComposerPanel
          recipient={recipient}
          subject={subject}
          summaryNote={summaryNote}
          footerNote={footerNote}
          reportThemeMode={reportThemeMode}
          sections={sections}
          onRecipientChange={setRecipientDraft}
          onSubjectChange={setSubjectDraft}
          onSummaryChange={setSummaryNote}
          onFooterChange={setFooterNote}
          onThemeModeChange={setReportThemeMode}
          onToggleSection={(key) =>
            setSections((prev) => ({ ...prev, [key]: !prev[key] }))
          }
          onAutoDraft={() => {
            setSummaryNote(buildAutoDraftNote(reportMode, reportData))
            toast.success('Draft note generated')
          }}
        />
      )}

      {canSend && previewHtml && (
        <div className="chrono-card p-2">
          <div className="flex items-center gap-2 px-2 pb-2 text-[11px] font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            <Eye className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            Email Preview
          </div>
          <iframe
            title="Email report preview"
            sandbox=""
            srcDoc={previewHtml}
            className="w-full h-[520px] rounded-lg border"
            style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
          />
        </div>
      )}

      {canSend && digestLogs.length > 0 && (
        <div className="chrono-card">
          <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
            Drafts &amp; Sent History
          </h2>
          <div className="space-y-2">
            {digestLogs.slice(0, 8).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 text-xs rounded-lg border px-3 py-2"
                style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
              >
                <span className="truncate" style={{ color: 'var(--ink)' }}>
                  {log.subject} → <span style={{ color: 'var(--ink-muted)' }}>{log.recipient}</span>
                </span>
                <span className="chrono-pill uppercase shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  {log.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
