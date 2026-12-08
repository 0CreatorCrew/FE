const DASHBOARDS = ['/monitoring', '/monitoring/history']
const LIST = '/reports'
const KEYS = ['code', 'batch', 'month', 'from', 'to', 'span', 'cause', 'analysis', 'sec', 'search', 'filters', 'summary', 'sort', 'direction', 'opened']
const clean = query => Object.fromEntries(KEYS.filter(key => typeof query?.[key] === 'string').map(key => [key, query[key]]))
export const processReportIdentity = value => value && /^\d+$/.test(String(value.code)) && /^\d+$/.test(String(value.batch)) && typeof value.docNo === 'string' && value.docNo
  ? { code: String(value.code), batch: String(value.batch), docNo: value.docNo } : null
const same = (a, b) => !!a && !!b && a.code === b.code && a.batch === b.batch && a.docNo === b.docNo
export function processReportState(identity, state = {}) {
  const origin = state?.processReportOrigin, id = processReportIdentity(identity)
  return id && [LIST, ...DASHBOARDS].includes(origin?.path) && same(id, processReportIdentity(origin.identity))
    ? { processReportOrigin: { path: origin.path, query: clean(origin.query), identity: id, stage: origin.stage } } : {}
}
export function processReportTarget(identity, path, route = {}, state = {}, stage = 'rca') {
  const id = processReportIdentity(identity)
  const navigation = id && [LIST, ...DASHBOARDS].includes(route.path)
    ? { processReportOrigin: { path: route.path, query: clean(route.query), identity: id, stage } } : processReportState(identity, state)
  return { path, query: clean(route.query), state: navigation }
}
export function processReportBackLink(identity, state = {}, stage = null) {
  const origin = processReportState(identity, state).processReportOrigin, id = processReportIdentity(identity)
  if (DASHBOARDS.includes(origin?.path)) return { label: '수율 대시보드', to: { path: origin.path, query: { ...origin.query, code: id.code, batch: id.batch }, state: { [(stage ?? origin.stage) === 'incident' ? 'processIncidentFocus' : 'processRcaFocus']: id } } }
  return { label: '보고서 관리', to: { path: LIST, query: origin?.query ?? {}, ...(id ? { state: { processReportListFocus: id } } : {}) } }
}
export const processReportFromDashboard = (identity, state) => DASHBOARDS.includes(processReportState(identity, state).processReportOrigin?.path)
export function processDashboardTarget(identity, stage = 'rca', query = {}) {
  const id = processReportIdentity(identity)
  return { path: '/monitoring', query: { ...Object.fromEntries(Object.entries(clean(query)).filter(([key]) => !['search', 'filters', 'summary', 'sort', 'direction', 'opened'].includes(key))), code: id?.code, batch: id?.batch }, state: { [stage === 'incident' ? 'processIncidentFocus' : 'processRcaFocus']: id } }
}
