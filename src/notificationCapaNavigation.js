import { qaServerWorkflowTarget } from './qaServerWorkflowNavigation'
import { ROLE } from './role'
import { capaIncidentTarget } from './capaFinalReportNavigation'

const modes = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(value => value.trim()))
const kinds = { capa: ['capaReport', 'report', 'capaFinalReport'], effectiveness: ['capaEffectiveness', 'evaluation', 'capaQuery'], completion: ['completionReport', 'completion', 'capaCompletionQuery'] }
const fail = () => { throw new Error('알림의 실제 문서·제품·배치·사건 식별자를 확인하지 못했습니다') }
export const notificationCapaEnabled = kind => !!kinds[kind] && modes.has(kinds[kind][0])
const cloneQuery = query => Object.fromEntries(Object.entries(query ?? {}).filter(([, value]) => typeof value === 'string' || Array.isArray(value) && value.every(item => typeof item === 'string')).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]))
function identity(value, kind) {
  return kind === 'effectiveness' ? { code: value.product_code, batch: value.batch_no, docNo: value.capa_no }
    : { code: value.report?.code, batch: value.report?.batch, docNo: value.report?.docNo }
}
function matchDocument(value, kind, incident, batch) {
  const body = identity(value, kind), number = kind === 'completion' ? value.completion_no : value.capa_no
  if (value.real !== true || value.incident_id !== incident.incidentId || body.code !== batch.productCode || body.batch !== batch.batchNo ||
      typeof number !== 'string' || !number || body.docNo !== number || typeof value.can_edit !== 'boolean' || typeof value.can_approve !== 'boolean') fail()
  if (kind === 'capa' && value.sections?.plan?.incident_no !== incident.incidentNo) fail()
  if (kind === 'completion' && !value.sections?.basic?.linked_documents?.some(item => item.kind === 'incident' && item.document_no === incident.incidentNo)) fail()
  const documents = value.documents?.filter(document => document.kind === kind)
  if (!documents || documents.length !== 1) fail()
  if (documents[0].available !== true) return false
  if (documents[0].document_no !== number) fail()
  return true
}
export async function notificationCapaTarget(api, router, target, owner, origin, incident, batch, options, type) {
  const kind = target.report, [method, suffix, flag] = kinds[kind]
  let value
  try { value = await api[method](incident.incidentId, options) }
  catch (error) { if ([403, 404].includes(error.status)) return null; throw error }
  options.signal.throwIfAborted()
  if (!matchDocument(value, kind, incident, batch)) return null
  if (kind === 'capa' && type === 'CAPA 완료') {
    const selection = { incidentId: incident.incidentId, code: batch.productCode, batch: batch.batchNo }
    const destination = owner.role === ROLE.QUALITY
      ? qaServerWorkflowTarget(selection, owner, {}, 'capa')
      : { path: '/monitoring', query: { code: selection.code, batch: selection.batch }, state: { processCapaFocus: { ...selection, personId: owner.personId, role: owner.role, stage: 'capa' } } }
    return router.resolve(destination).matched?.some(record => record.meta?.menu === 'monitoring' && Boolean(record.meta.qa) === (owner.role === ROLE.QUALITY)) ? destination : null
  }
  if (owner.role === ROLE.PROCESS) {
    const destination = { path: type === 'CAPA 승인' ? '/monitoring' : `/reports/incidents/${incident.incidentId}/${kind === 'capa' ? 'capa' : suffix}`,
      query: { code: batch.productCode, batch: batch.batchNo, ...(type === 'CAPA 승인' ? {} : { docNo: kind === 'completion' ? value.completion_no : value.capa_no }) } }
    if (type === 'CAPA 승인') destination.state = { processCapaFocus: { personId: owner.personId, role: owner.role, incidentId: incident.incidentId, code: batch.productCode, batch: batch.batchNo, stage: 'capa' } }
    if (type === 'CAPA 승인') return router.resolve(destination).matched?.some(record => record.meta?.menu === 'monitoring' && !record.meta.qa) ? destination : null
    if (!router.resolve(destination).matched?.some(record => record.meta?.processCapaQuery === kind && !record.meta.qa)) return null
    destination.state = { processCapaOrigin: { personId: owner.personId, role: owner.role, incidentId: incident.incidentId, kind,
      code: batch.productCode, batch: batch.batchNo, docNo: destination.query.docNo, returnTo: { path: origin.path, query: cloneQuery(origin.query) } } }
    return destination
  }
  const destination = capaIncidentTarget(incident.incidentId, suffix, { code: batch.productCode, batch: batch.batchNo, docNo: kind === 'completion' ? value.completion_no : value.capa_no })
  const resolved = router.resolve(destination)
  if (!resolved?.matched?.some(record => record.meta?.qa === true && record.meta.capaQuery === true && record.meta[flag] === true && !record.redirect && record.path.endsWith('/' + suffix))) return null
  destination.state.notificationDocumentOrigin = { personId: owner.personId, role: owner.role, incidentId: incident.incidentId,
    productCode: batch.productCode, batchNo: batch.batchNo, kind, returnTo: { path: origin.path, query: cloneQuery(origin.query) } }
  return destination
}
export function notificationCapaBack(data, state, user) {
  const origin = state?.notificationDocumentOrigin
  if (!origin) return null
  const fallback = { label: '보고서 관리', to: { path: '/qa/reports' } }
  const body = data?.report ?? { code: data?.product_code, batch: data?.batch_no }
  const path = origin.returnTo?.path
  if (!data || !user || user.role !== ROLE.QUALITY || origin.role !== user.role || origin.personId !== user.personId ||
      !Number.isSafeInteger(user.personId) || user.personId <= 0 || origin.incidentId !== data.incident_id ||
      origin.productCode !== body.code || origin.batchNo !== body.batch || !kinds[origin.kind] ||
      typeof path !== 'string' || !path.startsWith('/qa/') || /[?#]|\.\.|\\/.test(path)) return fallback
  const to = { path, query: cloneQuery(origin.returnTo.query) }
  if (path === '/qa/reports') to.state = { reportQueryListFocus: { personId: user.personId, incidentId: data.incident_id } }
  return { label: path === '/qa/reports' ? '보고서 관리' : path.includes('/monitoring') ? '수율 대시보드' : '이전 화면', to }
}
