export {
  DEFAULT_SHORT_TIME_TEMPLATE,
  DEFAULT_TEMPLATES_BY_KEY,
  EMAIL_TEMPLATE_KEYS,
  SHORT_TIME_TEMPLATE_VARIABLES,
  TEMPLATE_VARIABLES_BY_KEY,
  getSampleTemplateVariables,
  interpolateText,
  renderEmailTemplate,
  type EmailTemplateKey,
  type EmailTemplateRecord,
  type ShortTimeAlertConfig,
  type TemplateVariableSpec,
} from '../domain'

export {
  getOrgEmailTemplate,
  getOrgShortTimeTemplate,
  getTenantShortTimeAlertConfig,
  listOrgEmailTemplates,
  upsertTenantEmailTemplate,
  upsertTenantShortTimeAlertConfig,
} from '../infrastructure'
