'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { EmailPreviewPane } from '@/components/notifications/EmailPreviewPane'
import { EmailTemplateEditor } from '@/components/notifications/EmailTemplateEditor'
import { ShortTimeAlertConfigCard } from '@/components/notifications/ShortTimeAlertConfigCard'
import { API_ROUTES } from '@/core/config/constants'
import {
  EMAIL_TEMPLATE_KEYS,
  type EmailTemplateKey,
  type EmailTemplateRecord,
  type ShortTimeAlertConfig,
} from '@/modules/notifications/domain'

const TEMPLATE_LABELS: Record<EmailTemplateKey, string> = {
  short_time_alert: 'Short Time Alert',
  weekly_report: 'Weekly Report',
  monthly_report: 'Monthly Report',
  birthday_wish: 'Birthday Wish',
}

export function OrgEmailAlertsPanel() {
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([])
  const [activeKey, setActiveKey] = useState<EmailTemplateKey>('short_time_alert')
  const [config, setConfig] = useState<ShortTimeAlertConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingConfig, setSavingConfig] = useState(false)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [runningCron, setRunningCron] = useState(false)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.ADMIN_EMAIL_TEMPLATES)
      .then((res) => res.json())
      .then(
        (data: {
          templates?: EmailTemplateRecord[]
          template?: EmailTemplateRecord
          config?: ShortTimeAlertConfig
          error?: string
        }) => {
          if (!active) return
          if (data.error) {
            toast.error(data.error)
          } else {
            const loaded =
              data.templates && data.templates.length > 0
                ? data.templates
                : data.template
                  ? [data.template]
                  : []
            setTemplates(loaded)
            setConfig(data.config ?? null)
          }
          setLoading(false)
        },
      )
      .catch(() => {
        if (!active) return
        toast.error('Unable to load email template settings.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const activeTemplate =
    templates.find((item) => item.templateKey === activeKey) ?? templates[0] ?? null

  const updateActiveTemplate = (next: EmailTemplateRecord) => {
    setTemplates((current) =>
      current.map((item) => (item.templateKey === next.templateKey ? next : item)),
    )
  }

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
      const data = (await res.json()) as {
        ok?: boolean
        config?: ShortTimeAlertConfig
        error?: string
      }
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
    if (!activeTemplate) return
    setSavingTemplate(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_EMAIL_TEMPLATES, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'template',
          templateKey: activeTemplate.templateKey,
          name: activeTemplate.name,
          subject: activeTemplate.subject,
          heading: activeTemplate.heading,
          bodyText: activeTemplate.bodyText,
          ctaLabel: activeTemplate.ctaLabel,
          ctaUrl: activeTemplate.ctaUrl,
          accentColor: activeTemplate.accentColor,
          footerText: activeTemplate.footerText,
          enabled: activeTemplate.enabled,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        template?: EmailTemplateRecord
        error?: string
      }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to save email template.')
        return
      }
      if (data.template) updateActiveTemplate(data.template)
      toast.success(`Saved "${activeTemplate.name}" template`)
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

  if (loading || !activeTemplate || !config) {
    return (
      <p className="font-mono-tabular text-xs py-6" style={{ color: 'var(--ink-muted)' }}>
        Loading email template designer...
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

      <div className="flex flex-wrap gap-2">
        {EMAIL_TEMPLATE_KEYS.map((key) => {
          const active = key === activeTemplate.templateKey
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveKey(key)}
              className="rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors"
              style={{
                borderColor: active ? 'var(--accent)' : 'var(--border)',
                background: active ? 'var(--accent-soft)' : 'var(--surface)',
                color: active ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              {TEMPLATE_LABELS[key]}
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <EmailTemplateEditor
          template={activeTemplate}
          saving={savingTemplate}
          onChange={updateActiveTemplate}
          onSave={() => void handleSaveTemplate()}
        />
        <EmailPreviewPane template={activeTemplate} />
      </div>
    </div>
  )
}
