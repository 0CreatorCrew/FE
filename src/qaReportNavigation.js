import { reviewKey, reviewLabel } from './reviews'

export function qaViewKey(route) {
  return JSON.stringify([route.matched.at(-1)?.path ?? route.path, Object.entries(route.params).sort(([a], [b]) => a.localeCompare(b))])
}

const DASHBOARDS = ['/qa/monitoring', '/qa/monitoring/history']
const LIST = '/qa/reports'
const QUERY_KEYS = ['code', 'batch', 'submission', 'cause', 'analysis', 'month', 'from', 'to', 'span', 'capaRcaDoc', 'capaCause', 'capaRoot', 'capaDoc', 'capaPreview', 'capaDocSection', 'capaSimilar', 'capaSimilarShut', 'search', 'summary', 'filters', 'sort', 'direction', 'opened']
const cleanQuery = query => Object.fromEntries(QUERY_KEYS.filter(key => typeof query?.[key] === 'string').map(key => [key, query[key]]))
const plainIdentity = value => ({ code: String(value.code), batch: String(value.batch), docNo: String(value.docNo), submission: String(value.submission) })
function validOrigin(origin, identity) {
  return origin && [...DASHBOARDS, LIST].includes(origin.path) && reviewKey(origin.identity ?? {}) === reviewKey(identity)
}
export function reportNavigationState(identity, state = {}) {
  const origin = state?.qaReportOrigin ?? state?.qaCapaReturn
  return validOrigin(origin, identity) ? { qaReportOrigin: { path: origin.path, query: cleanQuery(origin.query), identity: plainIdentity(identity) } } : {}
}
export function reportEntryState(identity, route, state = {}) {
  if ([...DASHBOARDS, LIST].includes(route.path)) return { qaReportOrigin: { path: route.path, query: cleanQuery(route.query), identity: plainIdentity(identity) } }
  return reportNavigationState(identity, state)
}
export function reportBackLink(identity, stage, state, fallback, scope = null) {
  const origin = reportNavigationState(identity, state).qaReportOrigin
  if (!origin || origin.path === LIST) return { label: '보고서 관리', to: { path: LIST, query: origin?.query ?? {}, state: { qaReportListFocus: plainIdentity(identity) } } }
  return { label: '수율 대시보드', to: { path: origin.path,
    query: { ...origin.query, code: String(identity.code), batch: String(identity.batch), submission: identity.submission, capaRcaDoc: identity.docNo },
    state: { qaCapaFocus: plainIdentity(identity), qaCapaFocusStage: stage, ...(scope ? { qaCapaFocusReport: { key: scope.key, revision: scope.revision } } : {}) } } }
}

export const qaReportStatus = (request, review, incident = false) => incident ? '읽기 전용' : reviewLabel(review, !!request?.parentSubmission)
export const reportNotificationState = identity => reportEntryState(identity, { path: LIST, query: {} })
export const reportFromDashboard = (identity, state) => DASHBOARDS.includes(reportNavigationState(identity, state).qaReportOrigin?.path)
export function reportDashboardTarget(identity, stage, query = {}, scope = null) {
  return { path: '/qa/monitoring', query: { ...Object.fromEntries(Object.entries(cleanQuery(query)).filter(([key]) => !['search', 'filters', 'summary', 'sort', 'direction', 'opened'].includes(key))), code: String(identity.code), batch: String(identity.batch), submission: identity.submission, capaRcaDoc: identity.docNo },
    state: { qaCapaFocus: plainIdentity(identity), qaCapaFocusStage: stage, ...(scope ? { qaCapaFocusReport: scope } : {}) } }
}
