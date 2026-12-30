'use client'

import { useMemo } from 'react'
import { Eye } from 'lucide-react'
import {
  getSampleTemplateVariables,
  renderEmailTemplate,
  type EmailTemplateRecord,
} from '@/modules/notifications/domain'

export function EmailPreviewPane({ template }: { template: EmailTemplateRecord }) {
  const sampleVariables = useMemo(
    () => getSampleTemplateVariables(template.templateKey),
    [template.templateKey],
  )
  const rendered = useMemo(
    () => renderEmailTemplate(template, sampleVariables),
    [template, sampleVariables],
  )

  return (
    <section className="chrono-card flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2
          className="text-sm font-semibold flex items-center gap-1.5"
          style={{ color: 'var(--ink)' }}
        >
          <Eye className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          Live Preview
        </h2>
        <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          Sample employee data
        </span>
      </div>

      <div
        className="rounded-lg border px-3 py-2 text-xs"
        style={{
          borderColor: 'var(--border)',
          background: 'var(--surface-elevated)',
        }}
      >
        <span style={{ color: 'var(--ink-muted)' }}>Subject: </span>
        <span className="font-medium" style={{ color: 'var(--ink)' }}>
          {rendered.subject}
        </span>
      </div>

      <iframe
        title="Email template preview"
        sandbox=""
        srcDoc={rendered.html}
        className="w-full h-[460px] rounded-xl border"
        style={{ borderColor: 'var(--border)', background: '#f8fafc' }}
      />
    </section>
  )
}
