import { reviewKey } from './reviews'
import { emptyQaReportFilters, qaReportProgressValue } from './qaReportListState'
import { reportListStatusValue } from './reportListStatus'
import { filterQaReports } from './qaReports'
import { filterProcessReports } from './processReportList'

const unique = matches => matches.length === 1 ? matches[0] : null
export function qaListFocus(groups, identity) {
  return identity?.code && identity?.batch && identity?.submission ? unique(groups.filter(row => String(row.code) === String(identity.code) && String(row.batch) === String(identity.batch) && row.identity.submission === identity.submission && (!identity.docNo || reviewKey(row.identity) === reviewKey(identity)))) : null
}
export function processListFocus(groups, identity) {
  return identity?.docNo ? unique(groups.filter(row => String(row.code) === String(identity.code) && String(row.batch) === String(identity.batch) && row.docs.some(doc => doc.id === identity.docNo))) : null
}
export function revealQaList(state, row) {
  const filters = { ...state.filters }
  if (filters.pending && !row.pending) filters.pending = false
  for (const [key, value] of [['type', row.type], ['code', String(row.code)], ['progress', reportListStatusValue(qaReportProgressValue(row.status))]]) {
    if (filters[key].length && !filters[key].includes(value)) filters[key] = []
  }
  return { ...state, filters, summary: state.summary && !row[state.summary] ? '' : state.summary,
    search: filterQaReports([row], emptyQaReportFilters(), state.search).length ? state.search : '', opened: [...new Set([...state.opened, row.id])] }
}
export function revealProcessList(state, row, me) {
  const filters = { ...state.filters }, mine = row.owner === me
  for (const [key, value] of [['type', row.type], ['code', `Code ${row.code}`], ['status', reportListStatusValue(row.status)]]) {
    if (filters[key].length && !filters[key].includes(value)) filters[key] = []
  }
  const searchOnly = { ...state, filters: { type: [], code: [], status: [] }, pending: false, summary: '' }
  return { ...state, filters, pending: state.pending && mine && row.status !== '완료', summary: mine && state.filters.status.includes(reportListStatusValue(row.status)) ? state.summary : '',
    search: filterProcessReports([row], searchOnly, me).length ? state.search : '', opened: [...new Set([...state.opened, row.id])] }
}
