import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SHORT_TIME_TEMPLATE,
  getSampleTemplateVariables,
  renderEmailTemplate,
} from './index'

describe('renderEmailTemplate', () => {
  it('interpolates variables in subject and body', () => {
    const rendered = renderEmailTemplate(
      DEFAULT_SHORT_TIME_TEMPLATE,
      getSampleTemplateVariables(),
    )
    expect(rendered.subject).toContain('8h 30m')
    expect(rendered.html).toContain('Aarav Sharma')
    expect(rendered.html).toContain('StevesAI Labs')
  })

  it('escapes HTML in user variables to prevent injection', () => {
    const rendered = renderEmailTemplate(DEFAULT_SHORT_TIME_TEMPLATE, {
      ...getSampleTemplateVariables(),
      employeeName: '<script>alert(1)</script>',
    })
    expect(rendered.html).not.toContain('<script>')
    expect(rendered.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('drops non-http CTA links', () => {
    const rendered = renderEmailTemplate(
      {
        ...DEFAULT_SHORT_TIME_TEMPLATE,
        ctaLabel: 'Click',
        ctaUrl: 'javascript:alert(1)',
      },
      getSampleTemplateVariables(),
    )
    expect(rendered.html).not.toContain('javascript:')
  })
})
