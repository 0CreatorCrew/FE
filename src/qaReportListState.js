import { RCA_REVISION_STATUS } from './status'
import { normalizeReportListStatuses } from './reportListStatus'

export const QA_CASE_LABEL = { RCA: 'RCA 검토 대기', CHANGES: 'RCA 보완 요청', CAPA: 'CAPA 진행 중', COMPLETION: '일탈 완료 진행 중', DONE: '일탈 완료', ARCHIVED: '보관된 제출 건' }
const QA_PROGRESS_VALUES = {
  [QA_CASE_LABEL.CHANGES]: RCA_REVISION_STATUS.NEEDED,
  [QA_CASE_LABEL.RCA]: 'RCA 보고서 검토 중',
  [QA_CASE_LABEL.COMPLETION]: '완료보고서 작성 중',
  [QA_CASE_LABEL.DONE]: '완료',
}
export const qaReportProgressValue = value => Object.hasOwn(QA_PROGRESS_VALUES, value) ? QA_PROGRESS_VALUES[value] : value
export const QA_DOCUMENT_LABEL = { CAPA_WAIT: 'CAPA 보고서 작성 대기', COMPLETION_WAIT: '완료보고서 작성 대기' }
export const QA_LIST_SUMMARY = { RCA: 'rcaPending', CAPA: 'capaPending', COMPLETION: 'completionPending' }
export const QA_LIST_SORT = ['type', 'code', 'batch', 'status', 'owner', 'updatedAt']
export const QA_LIST_FILTERS = ['type', 'code', 'progress']
export const emptyQaReportFilters = () => ({ pending: false, ...Object.fromEntries(QA_LIST_FILTERS.map(key => [key, []])) })
const strings = value => Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string' && item))] : []
function object(value) {
  try { const parsed = typeof value === 'string' ? JSON.parse(value) : value; return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {} } catch { return {} }
}
export function normalizeQaReportFilters(value) {
  const parsed = object(value)
  const filters = { pending: parsed.pending === true, ...Object.fromEntries(QA_LIST_FILTERS.map(key => [key, strings(parsed[key])])) }
  return { ...filters, progress: normalizeReportListStatuses(filters.progress.map(qaReportProgressValue)) }
}
export function readQaReportListQuery(query = {}) {
  let opened
  try { opened = typeof query.opened === 'string' ? JSON.parse(query.opened) : [] } catch { opened = [] }
  return { search: typeof query.search === 'string' ? query.search : '', summary: Object.values(QA_LIST_SUMMARY).includes(query.summary) ? query.summary : '',
    filters: normalizeQaReportFilters(query.filters), sort: QA_LIST_SORT.includes(query.sort) ? query.sort : 'updatedAt',
    direction: query.direction === 'asc' ? 'asc' : 'desc', opened: strings(opened) }
}
export function qaReportListQuery(state, query = {}) {
  const opened = [...state.opened]
  return { ...query, search: state.search || undefined, summary: Object.values(QA_LIST_SUMMARY).includes(state.summary) ? state.summary : undefined, filters: JSON.stringify(normalizeQaReportFilters(state.filters)),
    sort: state.sort, direction: state.direction, opened: opened.length || typeof query.opened === 'string' ? JSON.stringify(opened) : undefined }
}
export function sameQaReportQuery(left, right) {
  const entries = value => Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a.localeCompare(b))
  return JSON.stringify(entries(left)) === JSON.stringify(entries(right))
}
