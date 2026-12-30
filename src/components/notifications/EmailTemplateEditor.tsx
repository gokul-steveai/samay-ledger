'use client'

import { RotateCcw, Save } from 'lucide-react'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import {
  DEFAULT_TEMPLATES_BY_KEY,
  TEMPLATE_VARIABLES_BY_KEY,
  type EmailTemplateRecord,
} from '@/modules/notifications/domain'

interface EmailTemplateEditorProps {
  template: EmailTemplateRecord
  saving: boolean
  onChange: (next: EmailTemplateRecord) => void
  onSave: () => void
}

export function EmailTemplateEditor({
  template,
  saving,
  onChange,
  onSave,
}: EmailTemplateEditorProps) {
  const appendToken = (token: string) => {
    onChange({
      ...template,
      bodyText: template.bodyText ? `${template.bodyText} ${token}` : token,
    })
  }

  const variables = TEMPLATE_VARIABLES_BY_KEY[template.templateKey]

  const resetDefaults = () => {
    onChange({
      ...template,
      ...DEFAULT_TEMPLATES_BY_KEY[template.templateKey],
    })
  }

  return (
    <section className="chrono-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Template Designer
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Customize copy, branding color, and dynamic variables used by the cron job.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetDefaults}
            className="chrono-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Template'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <label className="block space-y-1 text-xs">
          <span style={{ color: 'var(--ink-muted)' }}>Subject Line</span>
          <input
            type="text"
            value={template.subject}
            onChange={(event) => onChange({ ...template, subject: event.target.value })}
            className="w-full rounded-lg border px-3 py-2 text-xs"
            style={FIELD_STYLE}
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span style={{ color: 'var(--ink-muted)' }}>Email Heading</span>
          <input
            type="text"
            value={template.heading}
            onChange={(event) => onChange({ ...template, heading: event.target.value })}
            className="w-full rounded-lg border px-3 py-2 text-xs"
            style={FIELD_STYLE}
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Insert Dynamic Variable
          </span>
          <div className="flex flex-wrap gap-1.5">
            {variables.map((spec) => (
              <button
                key={spec.token}
                type="button"
                onClick={() => appendToken(spec.token)}
                className="font-mono-tabular rounded-md border px-2 py-0.5 text-[10px] cursor-pointer"
                style={{
                  borderColor: 'var(--border)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--accent)',
                }}
                title={`Sample: ${spec.sample}`}
              >
                {spec.token}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1 text-xs">
          <span style={{ color: 'var(--ink-muted)' }}>Message Body</span>
          <textarea
            rows={7}
            value={template.bodyText}
            onChange={(event) => onChange({ ...template, bodyText: event.target.value })}
            className="w-full rounded-lg border px-3 py-2 text-xs leading-relaxed"
            style={FIELD_STYLE}
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span style={{ color: 'var(--ink-muted)' }}>Button Label (optional)</span>
            <input
              type="text"
              value={template.ctaLabel}
              onChange={(event) => onChange({ ...template, ctaLabel: event.target.value })}
              placeholder="Open My Timesheet"
              className="w-full rounded-lg border px-3 py-2 text-xs"
              style={FIELD_STYLE}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span style={{ color: 'var(--ink-muted)' }}>Button URL (https://...)</span>
            <input
              type="url"
              value={template.ctaUrl}
              onChange={(event) => onChange({ ...template, ctaUrl: event.target.value })}
              placeholder="https://your-app.vercel.app"
              className="w-full rounded-lg border px-3 py-2 text-xs"
              style={FIELD_STYLE}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="space-y-1 text-xs">
            <span style={{ color: 'var(--ink-muted)' }}>Accent Color</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={template.accentColor}
                onChange={(event) => onChange({ ...template, accentColor: event.target.value })}
                className="h-8 w-10 rounded border cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
                aria-label="Template accent color"
              />
              <input
                type="text"
                value={template.accentColor}
                onChange={(event) => onChange({ ...template, accentColor: event.target.value })}
                className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular"
                style={FIELD_STYLE}
              />
            </div>
          </label>
          <label className="sm:col-span-2 space-y-1 text-xs">
            <span style={{ color: 'var(--ink-muted)' }}>Footer Text</span>
            <input
              type="text"
              value={template.footerText}
              onChange={(event) => onChange({ ...template, footerText: event.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-xs"
              style={FIELD_STYLE}
            />
          </label>
        </div>
      </div>
    </section>
  )
}
