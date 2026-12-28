function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export interface DigestDayRow {
  label: string
  logged: string
  target: string
  pct: number
}

export interface DigestCategoryRow {
  category: string
  duration: string
  pct: number
}

export interface DigestSessionRow {
  dateKey: string
  title: string
  category: string
  duration: string
  billable: boolean
}

export interface DigestSections {
  kpis: boolean
  dailyBreakdown: boolean
  categoryMix: boolean
  leaveSummary: boolean
  sessionLog: boolean
  customNote: boolean
}

export interface DigestThemeColors {
  mode: 'dark' | 'light'
  canvas: string
  surface: string
  elevated: string
  border: string
  ink: string
  inkMuted: string
  accent: string
  accentInk: string
  covered: string
  warning: string
}

export function renderDigestHtml(input: {
  brandName: string
  periodLabel: string
  totalLogged: string
  totalTarget: string
  deltaLabel: string
  coveragePct: number
  leaveLabel: string
  summaryNote: string
  footerNote?: string
  sections: DigestSections
  theme: DigestThemeColors
  days: DigestDayRow[]
  categories: DigestCategoryRow[]
  sessions: DigestSessionRow[]
}): string {
  const t = input.theme

  const kpiHtml = input.sections.kpis
    ? `<table role="presentation" style="width:100%;border-collapse:separate;border-spacing:10px 0;margin:0 -10px 22px;">
        <tr>
          <td style="width:33.3%;background:${t.elevated};border:1px solid ${t.border};border-radius:10px;padding:14px;">
            <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:${t.inkMuted};font-family:ui-monospace,monospace;">Logged</div>
            <div style="font-size:20px;font-weight:700;color:${t.ink};font-family:ui-monospace,monospace;margin-top:4px;">${escapeHtml(input.totalLogged)}</div>
          </td>
          <td style="width:33.3%;background:${t.elevated};border:1px solid ${t.border};border-radius:10px;padding:14px;">
            <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:${t.inkMuted};font-family:ui-monospace,monospace;">Coverage</div>
            <div style="font-size:20px;font-weight:700;color:${input.coveragePct >= 100 ? t.covered : t.accent};font-family:ui-monospace,monospace;margin-top:4px;">${Math.round(input.coveragePct)}%</div>
          </td>
          <td style="width:33.3%;background:${t.elevated};border:1px solid ${t.border};border-radius:10px;padding:14px;">
            <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:${t.inkMuted};font-family:ui-monospace,monospace;">Balance</div>
            <div style="font-size:16px;font-weight:700;color:${t.ink};font-family:ui-monospace,monospace;margin-top:6px;">${escapeHtml(input.deltaLabel)}</div>
          </td>
        </tr>
      </table>`
    : ''

  const dayRows = input.days
    .map(
      (d) => `
      <tr>
        <td style="padding:9px 0;font-size:12px;color:${t.inkMuted};font-family:ui-monospace,monospace;white-space:nowrap;">${escapeHtml(d.label)}</td>
        <td style="padding:9px 14px;width:48%;">
          <div style="height:6px;border-radius:999px;background:${t.border};overflow:hidden;">
            <div style="height:100%;width:${Math.max(0, Math.min(100, Math.round(d.pct)))}%;background:${d.pct >= 100 ? t.covered : t.accent};border-radius:999px;"></div>
          </div>
        </td>
        <td style="padding:9px 0;text-align:right;font-size:12px;font-family:ui-monospace,monospace;color:${t.ink};white-space:nowrap;">${escapeHtml(d.logged)} <span style="color:${t.inkMuted};">/ ${escapeHtml(d.target)}</span></td>
      </tr>`,
    )
    .join('')

  const dailyHtml = input.sections.dailyBreakdown
    ? `<div style="margin-bottom:22px;">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.12em;color:${t.inkMuted};font-family:ui-monospace,monospace;margin-bottom:8px;">Daily Breakdown</div>
        <table role="presentation" style="width:100%;border-collapse:collapse;border-top:1px solid ${t.border};border-bottom:1px solid ${t.border};">
          ${dayRows}
        </table>
      </div>`
    : ''

  const catHtml =
    input.sections.categoryMix && input.categories.length > 0
      ? `<div style="margin-bottom:22px;">
          <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.12em;color:${t.inkMuted};font-family:ui-monospace,monospace;margin-bottom:8px;">Focus Mix</div>
          ${input.categories
            .map(
              (c) => `<div style="margin-bottom:8px;">
                <table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:3px;">
                  <tr>
                    <td style="font-size:12px;color:${t.ink};">${escapeHtml(c.category)}</td>
                    <td style="text-align:right;font-size:12px;color:${t.inkMuted};font-family:ui-monospace,monospace;">${escapeHtml(c.duration)} (${Math.round(c.pct)}%)</td>
                  </tr>
                </table>
                <div style="height:5px;border-radius:999px;background:${t.border};overflow:hidden;">
                  <div style="height:100%;width:${Math.max(2, Math.min(100, Math.round(c.pct)))}%;background:${t.accent};border-radius:999px;"></div>
                </div>
              </div>`,
            )
            .join('')}
        </div>`
      : ''

  const leaveHtml = input.sections.leaveSummary
    ? `<div style="margin-bottom:22px;padding:12px 14px;border-radius:10px;background:${t.elevated};border:1px solid ${t.border};font-size:12px;color:${t.inkMuted};">
        <strong style="color:${t.covered};">Leave &amp; Time Off:</strong> ${escapeHtml(input.leaveLabel)}
      </div>`
    : ''

  const sessionRows = input.sessions
    .slice(0, 20)
    .map(
      (s) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid ${t.border};font-size:11px;font-family:ui-monospace,monospace;color:${t.inkMuted};white-space:nowrap;">${escapeHtml(s.dateKey)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid ${t.border};font-size:12px;color:${t.ink};">${escapeHtml(s.title)}${s.billable ? ` <span style="color:${t.covered};font-size:10px;">$</span>` : ''}</td>
        <td style="padding:8px 8px;border-bottom:1px solid ${t.border};font-size:11px;color:${t.inkMuted};">${escapeHtml(s.category)}</td>
        <td style="padding:8px 0;border-bottom:1px solid ${t.border};text-align:right;font-size:12px;font-family:ui-monospace,monospace;color:${t.ink};white-space:nowrap;">${escapeHtml(s.duration)}</td>
      </tr>`,
    )
    .join('')

  const sessionHtml =
    input.sections.sessionLog && input.sessions.length > 0
      ? `<div style="margin-bottom:22px;">
          <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.12em;color:${t.inkMuted};font-family:ui-monospace,monospace;margin-bottom:8px;">Session Log (${input.sessions.length})</div>
          <table role="presentation" style="width:100%;border-collapse:collapse;">
            ${sessionRows}
          </table>
        </div>`
      : ''

  const noteHtml =
    input.sections.customNote && input.summaryNote.trim()
      ? `<div style="padding:14px 16px;border-left:3px solid ${t.accent};background:${t.elevated};border-radius:6px;margin-bottom:20px;font-size:13px;line-height:1.6;color:${t.ink};">
          ${escapeHtml(input.summaryNote)}
        </div>`
      : ''

  return `<!doctype html>
<html>
<body style="margin:0;padding:28px 16px;background:${t.canvas};font-family:Inter,-apple-system,Segoe UI,Roboto,sans-serif;color:${t.ink};">
  <div style="max-width:600px;margin:0 auto;background:${t.surface};border:1px solid ${t.border};border-radius:14px;overflow:hidden;">
    <div style="height:4px;background:${t.accent};"></div>
    <div style="padding:28px;">
      <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:${t.accent};font-family:ui-monospace,monospace;">${escapeHtml(input.brandName)} · Report</div>
      <h1 style="margin:8px 0 4px;font-size:24px;letter-spacing:-0.02em;color:${t.ink};">${escapeHtml(input.periodLabel)}</h1>
      <p style="margin:0 0 22px;font-size:13px;color:${t.inkMuted};">Target: ${escapeHtml(input.totalTarget)} · Generated cleanly with theme-aligned report formatting</p>
      ${kpiHtml}
      ${noteHtml}
      ${dailyHtml}
      ${catHtml}
      ${leaveHtml}
      ${sessionHtml}
      <div style="padding-top:16px;border-top:1px solid ${t.border};font-size:11px;color:${t.inkMuted};display:flex;justify-content:space-between;">
        <span>${escapeHtml(input.footerNote || `Sent by ${input.brandName}`)}</span>
      </div>
    </div>
  </div>
</body>
</html>`
}
