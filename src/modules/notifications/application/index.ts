export {
  DEFAULT_SHORT_TIME_TEMPLATE,
  SHORT_TIME_TEMPLATE_VARIABLES,
  getSampleTemplateVariables,
  interpolateText,
  renderEmailTemplate,
  type EmailTemplateKey,
  type EmailTemplateRecord,
  type ShortTimeAlertConfig,
  type TemplateVariableSpec,
} from '../domain'

export {
  getOrgShortTimeTemplate,
  getTenantShortTimeAlertConfig,
  upsertTenantEmailTemplate,
  upsertTenantShortTimeAlertConfig,
} from '../infrastructure'
