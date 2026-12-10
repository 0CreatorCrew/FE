import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { toast } from './toast'
import { qaServerWorkflowTarget, repeatQaServerWorkflowFocus } from './qaServerWorkflowNavigation'
import { ROLE } from './role'
import { repeatProcessCapaFocus } from './processCapaFocus'
import { REAL_INCIDENT_REPORT } from './incidentReportConfig'
import { serverIncidentTarget } from './incidentReportNavigation'
import { notificationCapaEnabled, notificationCapaTarget } from './notificationCapaNavigation'
import { notificationRcaEnabled, notificationRcaTarget } from './notificationRcaNavigation'

const positive = value => Number.isSafeInteger(value) && value > 0
const cloneQuery = query => Object.fromEntries(Object.entries(query ?? {}).filter(([,v]) => typeof v === 'string' || Array.isArray(v) && v.every(x => typeof x === 'string')).map(([k,v]) => [k,Array.isArray(v) ? [...v] : v]))
const identityError = () => new Error('알림의 제품·배치·공정·사건 식별자를 확인하지 못했습니다')
function validate(item, owner) {
  const target = item?.target
  if (item?.recipientId !== owner.personId || !positive(item.id) || !target || !positive(target.orderId) ||
      typeof target.batchNo !== 'string' || !target.batchNo || target.stepNo !== null && !positive(target.stepNo) ||
      target.incidentId !== null && !positive(target.incidentId)) throw identityError()
  return target
}
async function findIncident(api, target, batch, options) {
  const matches = []; let offset = 0, total
  do {
    options.signal.throwIfAborted()
    const page = await api.incidents({ q: target.batchNo, product_code: [batch.productCode], limit: 100, offset }, options)
    if (page.offset !== offset || page.limit !== 100 || !Array.isArray(page.items) || !Number.isSafeInteger(page.total) || page.total < 0 || (!page.items.length && offset < page.total)) throw identityError()
    matches.push(...page.items.filter(item => item.orderId === target.orderId && item.batchNo === target.batchNo && item.productCode === batch.productCode && (target.stepNo === null ? positive(item.stepNo) : item.stepNo === target.stepNo) && (target.incidentId === null || item.incidentId === target.incidentId)))
    total = page.total; offset += page.limit
  } while (offset < total)
  const unique = [...new Map(matches.map(item => [item.incidentId, item])).values()]
  if (unique.length !== 1 || !positive(unique[0].incidentId)) throw identityError()
  return unique[0]
}
export async function notificationDocumentTarget(api, router, item, owner, origin, options, enabled = REAL_INCIDENT_REPORT) {
  const kind = item.target?.report
  if (kind === 'incident' ? !enabled : kind === 'rca' ? !notificationRcaEnabled(api) : !notificationCapaEnabled(kind)) return null
  if (![ROLE.PROCESS, ROLE.QUALITY].includes(owner.role)) throw identityError()
  const target = validate(item, owner)
  // 사건과 공정이 모두 없으면 배치 검색의 단일 결과도 알림의 사건 근거가 아니다.
  if (target.incidentId === null && target.stepNo === null) return null
  const batch = await api.notificationBatch(target.batchNo, options)
  options.signal.throwIfAborted()
  if (batch.orderId !== target.orderId || batch.batchNo !== target.batchNo || !batch.productCode) throw identityError()
  const incident = await findIncident(api, target, batch, options)
  options.signal.throwIfAborted()
  if (kind === 'incident' && item.type === '수율 일탈') {
    const identity = { incidentId: incident.incidentId, code: batch.productCode, batch: batch.batchNo }
    const destination = owner.role === ROLE.QUALITY
      ? qaServerWorkflowTarget(identity, owner, {}, 'incident')
      : { path: '/monitoring', query: { code: identity.code, batch: identity.batch }, state: { processIncidentFocus: { code: identity.code, batch: identity.batch, docNo: incident.incidentNo } } }
    return router.resolve(destination).matched?.some(record => record.meta?.menu === 'monitoring' && Boolean(record.meta.qa) === (owner.role === ROLE.QUALITY)) ? destination : null
  }
  if (kind === 'rca' && item.type === 'RCA 완료' && !item.reviewRequestConfirmed) {
    let report
    try { report = await api.serverRcaReport({ incidentId: incident.incidentId, code: batch.productCode, batch: batch.batchNo }, options) }
    catch (error) { if ([403, 404].includes(error.status)) return null; throw error }
    options.signal.throwIfAborted()
    if (!report?.realRcaReport || report.incidentId !== incident.incidentId || report.code !== batch.productCode || report.batch !== batch.batchNo || !report.docNo) throw identityError()
    const destination = owner.role === ROLE.QUALITY
      ? qaServerWorkflowTarget({ incidentId: incident.incidentId, code: batch.productCode, batch: batch.batchNo }, owner, {}, 'rca')
      : { path: '/monitoring', query: { code: batch.productCode, batch: batch.batchNo }, state: { processRcaFocus: { code: batch.productCode, batch: batch.batchNo, docNo: report.docNo } } }
    return router.resolve(destination).matched?.some(record => !record.redirect && record.components?.default && record.meta?.missing !== true) ? destination : null
  }
  if (kind === 'rca') return notificationRcaTarget(api, router, target, owner, origin, incident, batch, options)
  if (kind !== 'incident') return notificationCapaTarget(api, router, target, owner, origin, incident, batch, options, item.type)
  const report = await api.incidentReport({ incidentId: incident.incidentId, code: batch.productCode, batch: target.batchNo, docNo: incident.incidentNo }, options)
  options.signal.throwIfAborted()
  if (!report.realIncident || report.incidentId !== incident.incidentId || report.code !== batch.productCode || report.batch !== target.batchNo || report.docNo !== incident.incidentNo) throw identityError()
  const document = report.serverIncident?.documents?.find(document => document.kind === 'incident')
  if (!document?.available || document.document_no !== report.docNo) return null
  const quality = owner.role === ROLE.QUALITY
  const destination = serverIncidentTarget({ real: true, code: report.code, no: report.batch, incident: { incident_id: report.incidentId, incident_no: report.docNo } }, origin, quality)
  const resolved = destination && router.resolve(destination)
  if (!resolved?.matched?.some(record => record.meta?.serverIncident === true && Boolean(record.meta.qa) === quality && !record.redirect && record.path.endsWith('/incident'))) return null
  destination.state.incidentReportOrigin.personId = owner.personId
  if (origin.path === (quality ? '/qa/reports' : '/reports')) destination.state = { reportQueryTarget: { personId: owner.personId, incidentId: report.incidentId, kind: 'incident', productCode: report.code, batchNo: report.batch, documentNo: report.docNo, returnTo: { path: origin.path, query: cloneQuery(origin.query) } } }
  return destination
}
export function captureNotificationNavigation(api, router, session, route, visible, readyStatus) {
  const key = () => session.status === readyStatus && positive(session.user?.personId) && [ROLE.PROCESS, ROLE.QUALITY].includes(session.user.role) && !session.pending && !session.reloading && !session.recoverable
    ? JSON.stringify([session.user.personId, session.user.role, session.version()]) : null
  const captured = key(), owner = { personId: session.user?.personId, role: session.user?.role, version: session.version() }
  const origin = { path: route.path, query: cloneQuery(route.query), fullPath: route.fullPath }
  const current = () => !!captured && captured === key() && visible()
  return {
    current, valid: () => current() && route.fullPath === origin.fullPath,
    resolve: (item, options) => notificationDocumentTarget(api, router, item, owner, origin, options),
    async navigate(target) {
      if (!current() || route.fullPath !== origin.fullPath) return false
      const failure = await router.push(target)
      if (!current()) return false
      if (isNavigationFailure(failure, NavigationFailureType.cancelled)) throw new DOMException('화면 이동이 취소됐습니다', 'AbortError')
      if (isNavigationFailure(failure, NavigationFailureType.aborted)) throw new Error('화면 이동이 중단됐습니다. 입력과 현재 화면을 확인해 주세요')
      if (isNavigationFailure(failure, NavigationFailureType.duplicated)) {
        const resolved = router.resolve(target)
        if (router.currentRoute.value.fullPath !== resolved.fullPath || route.fullPath !== origin.fullPath) return false
        if (target.state?.processIncidentFocus && typeof window !== 'undefined' && target.path === '/monitoring') {
          window.history.replaceState({ ...window.history.state, ...target.state }, '')
          window.dispatchEvent(new Event('process-incident-focus'))
          return current()
        }
        if (target.state?.processCapaFocus && typeof window !== 'undefined' && repeatProcessCapaFocus(target, owner, window.history, window)) return current()
        if (target.state?.qaServerWorkflowFocus && typeof window !== 'undefined' && repeatQaServerWorkflowFocus(target, owner, window.history, window)) return current()
        toast.show('ok', '현재 해당 페이지에 있습니다.')
        return current() && route.fullPath === origin.fullPath
      }
      if (failure || router.currentRoute.value.path !== target.path) throw new Error('문서로 이동하지 못했습니다. 읽음 상태는 유지됩니다')
      return true
    },
  }
}
