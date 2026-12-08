import { normalizeReportListStatuses } from './reportListStatus'
const strings = value => Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : []
const SORTS = ['type', 'code', 'batch', 'status', 'owner', 'changed']
export function readProcessReportListQuery(query = {}) {
  let parsed = {}, opened = []
  try { parsed = JSON.parse(query.filters ?? '{}') ?? {}; if (typeof parsed !== 'object') parsed = {} } catch { /* 잘못된 조건은 초기화한다. */ }
  try { opened = JSON.parse(query.opened ?? '[]') } catch { /* 잘못된 펼침은 초기화한다. */ }
  return { search: typeof query.search === 'string' ? query.search : '', summary: ['inc', 'rca'].includes(query.summary) ? query.summary : '', pending: parsed.pending === true,
    filters: { type: strings(parsed.type), code: strings(parsed.code), status: normalizeReportListStatuses(parsed.status) },
    sort: SORTS.includes(query.sort) ? query.sort : 'changed', direction: query.direction === 'asc' ? 1 : -1, opened: strings(opened) }
}
export function processReportListQuery(state, query = {}) {
  return { ...query, search: state.search || undefined, summary: state.summary || undefined, filters: JSON.stringify({ ...state.filters, pending: state.pending }),
    sort: state.sort, direction: state.direction > 0 ? 'asc' : 'desc', opened: JSON.stringify([...state.opened]) }
}
