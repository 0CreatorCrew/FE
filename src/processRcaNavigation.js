const DASHBOARDS = ['/monitoring', '/monitoring/history']
const QUERY_KEYS = ['code', 'batch', 'month', 'from', 'to', 'span', 'cause', 'analysis', 'sec']
const cleanQuery = query => Object.fromEntries(QUERY_KEYS.filter(key => typeof query?.[key] === 'string').map(key => [key, query[key]]))
const identityOf = value => value && /^\d+$/.test(String(value.code)) && /^\d+$/.test(String(value.batch)) && typeof value.docNo === 'string' && value.docNo
  ? { code: String(value.code), batch: String(value.batch), docNo: value.docNo } : null
const same = (a, b) => !!a && !!b && a.code === b.code && a.batch === b.batch && a.docNo === b.docNo
const selectionMatches = (identity, selection) => identity && identity.code === String(selection.code) && identity.batch === String(selection.batch)

// 복귀 대상은 내부 공정 대시보드와 현재 보고서 식별자로만 구성한다.
export function processRcaOrigin(report, state = {}) {
  const identity = identityOf(report), origin = state?.processReportOrigin
  return identity && DASHBOARDS.includes(origin?.path) && same(identity, identityOf(origin.identity))
    ? { path: origin.path, query: cleanQuery(origin.query), identity } : null
}
export function processRcaReportTarget(report, context, state = {}) {
  const identity = identityOf(report), saved = processRcaOrigin(report, state)
  const origin = identity && DASHBOARDS.includes(context?.path) ? { path: context.path, query: cleanQuery(context.query), identity } : saved
  return { path: `/reports/${report.batch}/rca`, ...(origin ? { query: origin.query, state: { processReportOrigin: origin } } : {}) }
}
export function processRcaBackLink(report, route, state = {}) {
  const identity = identityOf(report), origin = processRcaOrigin(report, state)
  const query = { ...cleanQuery(origin?.query ?? route.query), code: String(report.code), batch: String(report.batch) }
  return { label: '수율 대시보드', to: { path: origin?.path ?? '/monitoring', query, state: identity ? { processRcaFocus: identity } : {} } }
}
export function processRcaAnalysisTarget(report, state) {
  const origin = processRcaOrigin(report, state)
  return { path: `/rca/${report.batch}`, ...(origin ? { query: origin.query, state: { processReportOrigin: origin } } : {}) }
}
export function pendingProcessRcaFocus(state, selection) {
  const identity = identityOf(state?.processRcaFocus)
  return selectionMatches(identity, selection) ? identity : null
}
export function processRcaSelection(data, route, state) {
  if (!DASHBOARDS.includes(route.path)) return null
  const identity = pendingProcessRcaFocus(state, route.query)
  const run = identity && data?.products?.[identity.code]?.runs.find(item => item.batches.some(batch => String(batch.no) === identity.batch && batch.state === 'done'))
  if (!run) return null
  const query = cleanQuery(route.query), month = /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month ?? '') ? query.month : ''
  const dates = /^\d{4}-\d{2}-\d{2}$/
  const period = dates.test(query.from ?? '') && dates.test(query.to ?? '') && query.from <= query.to ? { from: query.from, to: query.to, span: ['0', '3', '6', '12'].includes(query.span) ? Number(query.span) : null } : null
  return { identity, month, period, path: month ? route.path : run.batches.some(batch => batch.state !== 'done') ? '/monitoring' : '/monitoring/history' }
}
// 포커스를 소비한 뒤에도 같은 선택의 일반 스크롤이 덮어쓰지 않게 한다.
export function createProcessRcaFocus() {
  let consumed = null
  return {
    blocksBatchScroll(state, selection) { return !!pendingProcessRcaFocus(state, selection) || !!selectionMatches(consumed, selection) },
    consume(state, selection, readyIdentity, domReady) {
      const pending = pendingProcessRcaFocus(state, selection)
      if (!domReady || !same(pending, identityOf(readyIdentity))) return null
      consumed = pending
      const rest = { ...state }; delete rest.processRcaFocus
      return rest
    },
    reset() { consumed = null },
  }
}
