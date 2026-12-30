'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { EmailPreviewPane } from '@/components/notifications/EmailPreviewPane'
import { EmailTemplateEditor } from '@/components/notifications/EmailTemplateEditor'
import { ShortTimeAlertConfigCard } from '@/components/notifications/ShortTimeAlertConfigCard'
import { API_ROUTES } from '@/core/config/constants'
import type {
  EmailTemplateRecord,
  ShortTimeAlertConfig,
} from '@/modules/notifications/domain'

export function OrgEmailAlertsPanel() {
  const [template, setTemplate] = useState<EmailTemplateRecord | null>(null)
  const [config, setConfig] = useState<ShortTimeAlertConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingConfig, setSavingConfig] = useState(false)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [runningCron, setRunningCron] = useState(false)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.ADMIN_EMAIL_TEMPLATES)
      .then((res) => res.json())
      .then((data: { template?: EmailTemplateRecord; config?: ShortTimeAlertConfig; error?: string }) => {
        if (!active) return
        if (data.error) {
          toast.error(data.error)
        } else {
          setTemplate(data.template ?? null)
          setConfig(data.config ?? null)
        }
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        toast.error('Unable to load email alert settings.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSaveConfig = async () => {
    if (!config) return
    setSavingConfig(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_EMAIL_TEMPLATES, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'config',
          enabled: config.enabled,
          minShortfallMinutes: config.minShortfallMinutes,
          scheduleDays: config.scheduleDays,
          notifyEmployee: config.notifyEmployee,
          notifyAdmin: config.notifyAdmin,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; config?: ShortTimeAlertConfig; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to save schedule rule.')
        return
      }
      if (data.config) setConfig(data.config)
      toast.success('Short-time alert rule saved')
    } catch {
      toast.error('Network error saving alert rule.')
    } finally {
      setSavingConfig(false)
    }
  }

  const handleSaveTemplate = async () => {
    if (!template) return
    setSavingTemplate(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_EMAIL_TEMPLATES, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'template',
          templateKey: 'short_time_alert',
          name: template.name,
          subject: template.subject,
          heading: template.heading,
          bodyText: template.bodyText,
          ctaLabel: template.ctaLabel,
          ctaUrl: template.ctaUrl,
          accentColor: template.accentColor,
          footerText: template.footerText,
          enabled: template.enabled,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; template?: EmailTemplateRecord; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to save email template.')
        return
      }
      if (data.template) setTemplate(data.template)
      toast.success('Email template saved')
    } catch {
      toast.error('Network error saving template.')
    } finally {
      setSavingTemplate(false)
    }
  }

  const handleRunNow = async () => {
    setRunningCron(true)
    try {
      const res = await fetch(API_ROUTES.CRON_SHORT_TIME_ALERT, { method: 'POST' })
      const data = (await res.json()) as {
        ok?: boolean
        employeesFlagged?: number
        emailsSent?: number
        emailsPreviewed?: number
        executedAt?: string
        error?: string
      }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Short-time alert run failed.')
        return
      }
      if (config && data.executedAt) {
        setConfig({ ...config, lastRunAt: new Date(data.executedAt).getTime() })
      }
      toast.success(
        `Done: ${data.employeesFlagged ?? 0} flagged, ${data.emailsSent ?? 0} sent, ${data.emailsPreviewed ?? 0} previewed`,
      )
    } catch {
      toast.error('Network error running short-time alert.')
    } finally {
      setRunningCron(false)
    }
  }

  if (loading || !template || !config) {
    return (
      <p className="font-mono-tabular text-xs py-6" style={{ color: 'var(--ink-muted)' }}>
        Loading email alert designer...
      </p>
    )
  }

  return (
    <div className="space-y-5">
      <ShortTimeAlertConfigCard
        config={config}
        saving={savingConfig}
        running={runningCron}
        onChange={setConfig}
        onSave={() => void handleSaveConfig()}
        onRunNow={() => void handleRunNow()}
      />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <EmailTemplateEditor
          template={template}
          saving={savingTemplate}
          onChange={setTemplate}
          onSave={() => void handleSaveTemplate()}
        />
        <EmailPreviewPane template={template} />
      </div>
    </div>
  )
}
