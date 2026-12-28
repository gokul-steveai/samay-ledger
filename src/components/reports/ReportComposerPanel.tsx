'use client'

import { Mail, Sparkles } from 'lucide-react'
import { SegmentedTabs } from '@/components/ui/SegmentedTabs'
import type { DigestSections } from '@/adapters/email/template'

const SECTION_ITEMS: Array<{ key: keyof DigestSections; label: string }> = [
  { key: 'kpis', label: 'KPI Summary' },
  { key: 'dailyBreakdown', label: 'Daily Bars' },
  { key: 'categoryMix', label: 'Focus Mix' },
  { key: 'leaveSummary', label: 'Leave Summary' },
  { key: 'sessionLog', label: 'Session Table' },
  { key: 'customNote', label: 'Draft Note' },
]

export function ReportComposerPanel({
  recipient,
  subject,
  summaryNote,
  footerNote,
  reportThemeMode,
  sections,
  onRecipientChange,
  onSubjectChange,
  onSummaryChange,
  onFooterChange,
  onThemeModeChange,
  onToggleSection,
  onAutoDraft,
}: {
  recipient: string
  subject: string
  summaryNote: string
  footerNote: string
  reportThemeMode: 'match' | 'dark' | 'light'
  sections: DigestSections
  onRecipientChange: (val: string) => void
  onSubjectChange: (val: string) => void
  onSummaryChange: (val: string) => void
  onFooterChange: (val: string) => void
  onThemeModeChange: (val: 'match' | 'dark' | 'light') => void
  onToggleSection: (key: keyof DigestSections) => void
  onAutoDraft: () => void
}) {
  return (
    <div className="chrono-card space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Compose Email
          </h2>
        </div>
        <button
          type="button"
          onClick={onAutoDraft}
          className="chrono-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1 text-xs cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" /> Auto-draft note
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="text-[10px] font-mono-tabular uppercase block mb-1" style={{ color: 'var(--ink-muted)' }}>
            Recipients (comma-separated)
          </span>
          <input
            type="text"
            value={recipient}
            onChange={(e) => onRecipientChange(e.target.value)}
            placeholder="manager@company.com, lead@company.com"
            className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tabular outline-none"
            style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-mono-tabular uppercase block mb-1" style={{ color: 'var(--ink-muted)' }}>
            Subject
          </span>
          <input
            type="text"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[10px] font-mono-tabular uppercase block mb-1" style={{ color: 'var(--ink-muted)' }}>
            Draft Message
          </span>
          <textarea
            rows={3}
            value={summaryNote}
            onChange={(e) => onSummaryChange(e.target.value)}
            placeholder="Write your message or click Auto-draft note..."
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          />
        </label>
      </div>

      <div>
        <p className="text-[10px] font-mono-tabular uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>
          Included Sections
        </p>
        <div className="flex flex-wrap gap-2">
          {SECTION_ITEMS.map((item) => {
            const active = sections[item.key]
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleSection(item.key)}
                className="chrono-pill border cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--accent)' : 'var(--border-strong)',
                  color: active ? 'var(--accent)' : 'var(--ink-muted)',
                }}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
        <div className="sm:col-span-5">
          <p className="text-[10px] font-mono-tabular uppercase mb-1.5" style={{ color: 'var(--ink-muted)' }}>
            Email Theme
          </p>
          <SegmentedTabs
            fullWidth
            value={reportThemeMode}
            onChange={onThemeModeChange}
            options={[
              { value: 'match', label: 'Match' },
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
          />
        </div>
        <label className="sm:col-span-7 block">
          <span className="text-[10px] font-mono-tabular uppercase block mb-1.5" style={{ color: 'var(--ink-muted)' }}>
            Footer Signature
          </span>
          <input
            type="text"
            value={footerNote}
            onChange={(e) => onFooterChange(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          />
        </label>
      </div>
    </div>
  )
}
