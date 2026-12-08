import { STATUSES } from './status'

const HIDDEN_STATUS = '발생보고서 작성 중'
const STATUS_LABELS = {
  '발생보고서 확인 중': '발생 보고서 검토 중',
  'CAPA 보고서 작성 중': 'CAPA 보고서 검토 중',
  '완료보고서 작성 중': '완료 보고서 검토 중',
}
const SELECTABLE_STATUSES = STATUSES.filter(value => value !== HIDDEN_STATUS)
const STATUS_VALUES = Object.fromEntries(Object.entries(STATUS_LABELS).map(([value, label]) => [label, value]))

export const reportListStatusLabel = value => Object.hasOwn(STATUS_LABELS, value) ? STATUS_LABELS[value] : value
export const reportListStatusValue = value => Object.hasOwn(STATUS_VALUES, value) ? STATUS_VALUES[value] : value
export function normalizeReportListStatuses(values) {
  if (!Array.isArray(values)) return []
  return [...new Set(values.filter(value => typeof value === 'string' && value).map(reportListStatusValue).filter(value => SELECTABLE_STATUSES.includes(value)))]
}
export const reportListStatusOptions = (values = SELECTABLE_STATUSES) => normalizeReportListStatuses(values).map(value => ({ value, label: reportListStatusLabel(value) }))
