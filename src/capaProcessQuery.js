import { requireCapaIncident } from './capaQueryData'
import { ROLE } from './role'
import { readIncidentQuery, incidentRouteQuery, incidentOpened } from './incidentQuery'

export const PROCESS_CAPA_KINDS = { capa: 'capa', effectiveness: 'evaluation', completion: 'completion' }
export const processCapaPath = (id, kind) => {
  if (!Object.hasOwn(PROCESS_CAPA_KINDS, kind)) throw new Error('문서 종류를 확인해 주세요')
  return `/reports/incidents/${requireCapaIncident(id)}/${PROCESS_CAPA_KINDS[kind]}`
}
export const capaQualityWriteAllowed = (route, session) => route.meta.qa === true && !route.meta.processCapaQuery &&
  session.user?.role === ROLE.QUALITY && session.status === 'ready' && !session.recoverable && !session.pending && !session.reloading
const invalid = () => { throw new Error('현재 계정·사건·제품·배치·문서의 연결을 확인해 주세요') }
const scalar = value => value == null ? undefined : typeof value === 'string' && value.length ? value : invalid()
export function processCapaReference(route, history, personId, kind) {
  const id = requireCapaIncident(route.params.incidentId), query = route.query ?? {}
  const expected = { code: scalar(query.code), batch: scalar(query.batch), docNo: scalar(query.docNo) }
  const source = history.reportQueryTarget ?? history.processCapaOrigin
  if (!source) return { ...expected, id, personId, kind }
  if (source.personId !== personId || String(source.incidentId) !== String(id) || source.kind !== kind || source.role && source.role !== ROLE.PROCESS) invalid()
  for (const [key, value] of [['code', source.productCode ?? source.code], ['batch', source.batchNo ?? source.batch], ['docNo', source.documentNo ?? source.docNo]]) {
    if (value != null) {
      if (typeof value !== 'string' || expected[key] != null && expected[key] !== value) invalid()
      expected[key] = value
    }
  }
  return { ...expected, id, personId, kind, returnTo: source.returnTo }
}
export function matchProcessCapaDocument(data, reference) {
  if (data == null) return null
  const { id, kind } = reference
  const actual = kind === 'effectiveness' ? { code: data.product_code, batch: data.batch_no, docNo: data.capa_no }
    : { code: data.report?.code, batch: data.report?.batch, docNo: kind === 'capa' ? data.capa_no : data.completion_no }
  if (data.incident_id !== id || Object.values(actual).some(value => typeof value !== 'string' || !value.length)) invalid()
  for (const key of ['code', 'batch', 'docNo']) if (reference[key] != null && reference[key] !== actual[key]) invalid()
  return data
}
const queryValues = query => Object.fromEntries(Object.entries(query ?? {}).filter(([, value]) => typeof value === 'string' || Array.isArray(value) && value.every(item => typeof item === 'string')))
const dashboardQuery = query => Object.fromEntries(Object.entries(queryValues(query)).filter(([key]) => ['code','batch','month','span','from','to'].includes(key)))
export function processCapaBack(data, reference) {
  const path = reference?.returnTo?.path
  if (path === '/reports') return { label: '보고서 관리', to: { path, query: incidentRouteQuery(readIncidentQuery(reference.returnTo.query), incidentOpened(reference.returnTo.query)),
    state: { reportQueryListFocus: { personId: reference.personId, incidentId: reference.id } } } }
  const code = data?.report?.code ?? data?.product_code, batch = data?.report?.batch ?? data?.batch_no
  if (['/monitoring','/monitoring/history'].includes(path)) return { label: '수율 대시보드', to: { path, query: { ...dashboardQuery(reference.returnTo.query), code, batch }, state: { processCapaFocus: { personId: reference.personId, role: ROLE.PROCESS, incidentId: reference.id, code, batch, stage: reference.kind === 'completion' ? 'complete' : 'capa' } } } }
  return { label: '보고서 관리', to: { path: '/reports' } }
}
export const processCapaDashboard = (data, query) => ({ path: '/monitoring', query: { ...dashboardQuery(query), code: data?.report?.code ?? data?.product_code, batch: data?.report?.batch ?? data?.batch_no } })
