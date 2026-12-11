import { capaCauseHeading } from './capaCauseHeading'
import { analysisListBatchVisible } from './analysisListVisibility'
import { markRaw } from 'vue'
import { ROLE } from './role'
import { CAPA_STATE, capaIdentity, capaPath } from './qaCapa'
import { QA_REVIEW, reviewKey } from './reviews'
import { capaCauses } from './qaCapaView'
import { INCIDENT_STATUS } from './incidentQuery'
import { reportDateTime, REPORT_DATE_MISSING } from './reportDateTime'
import { COMPLETION_REPORT_STATE } from './qaCompletionReport'
import { isCapaEvaluationCompleted } from './qaCapaEvaluation'

export const CAPA_LIST_STATUSES = [INCIDENT_STATUS.CAPA_WRITING, INCIDENT_STATUS.CAPA_RUNNING, INCIDENT_STATUS.COMPLETION, INCIDENT_STATUS.CLOSED]
const labels = { [CAPA_STATE.STARTING]: '분석 요청 중', [CAPA_STATE.RUNNING]: '분석 중', [CAPA_STATE.READY]: '분석 끝', [CAPA_STATE.ACTIVE]: '조치 중', [CAPA_STATE.FAILED]: '분석 실패', [CAPA_STATE.EMPTY]: '분석 자료 없음' }
export function mockCapaListRow(request, record) {
  if (!analysisListBatchVisible(request.report?.batch) || request.review?.status !== QA_REVIEW.APPROVED) return null
  const identity = capaIdentity(request), status = record?.status
  const done = [CAPA_STATE.READY, CAPA_STATE.ACTIVE].includes(status)
  return { key: reviewKey(identity), ...identity, type: request.incident?.type ?? '',
    cause: done ? capaCauses(record).map(cause => cause.title ?? cause.name).filter(Boolean).join(', ') : '',
    at: done && Number.isFinite(record?.readyAt) ? reportDateTime(record.readyAt) : REPORT_DATE_MISSING,
    statusLabel: record?.completionReport?.status === COMPLETION_REPORT_STATE.COMPLETED ? '완료' : isCapaEvaluationCompleted(record) ? '평가 완료' : labels[status] ?? '분석 기록 없음',
    running: [CAPA_STATE.STARTING, CAPA_STATE.RUNNING].includes(status), failed: status === CAPA_STATE.FAILED,
    closed: record?.completionReport?.status === COMPLETION_REPORT_STATE.COMPLETED, to: capaPath(identity), server: true }
}
export function serverCapaListRow(incident, report = null, rca = null) {
  if (!analysisListBatchVisible(incident.batchNo) || !CAPA_LIST_STATUSES.includes(incident.status)) return null
  if (report && (report.incident_id !== incident.incidentId || report.report.code !== incident.productCode || report.report.batch !== incident.batchNo)) throw new Error('CAPA 목록의 사건·제품·배치가 보고서와 일치하지 않습니다.')
  return { key: String(incident.incidentId), incidentId: incident.incidentId, code: incident.productCode, batch: incident.batchNo,
    type: incident.incidentTypeLabel, cause: report?.sections.plan.root_causes.map(cause => capaCauseHeading(cause.label, report, rca, { real: true, code: incident.productCode, no: incident.batchNo, incident: { incident_id: incident.incidentId } })).filter(Boolean).join(', ') ?? '',
    at: REPORT_DATE_MISSING, statusLabel: incident.status, closed: incident.status === INCIDENT_STATUS.CLOSED, server: true,
    to: { path: `/qa/capa/incidents/${incident.incidentId}/analysis`, query: { code: incident.productCode, batch: incident.batchNo } } }
}
// API가 제공한 순서를 유지하고 사건/제출 식별자로만 중복을 제거한다.
export const uniqueCapaRows = rows => [...new Map(rows.filter(Boolean).map(row => [row.key, row])).values()]
export async function readServerCapaList(api, options) {
  const rows = []; let offset = 0, total = 0
  do {
    const page = await api.incidents({ status: CAPA_LIST_STATUSES, pending_only: false, sort: 'updated_at', order: 'desc', limit: 100, offset }, options)
    if (page.offset !== offset || page.limit !== 100 || (!page.items.length && page.total > offset)) throw new Error('CAPA 사건 목록의 페이지 응답을 확인해 주세요.')
    for (const incident of page.items) {
      if (!analysisListBatchVisible(incident.batchNo) || !CAPA_LIST_STATUSES.includes(incident.status)) continue
      const document = incident.documents.find(doc => doc.kind === 'capa' && doc.available)
      const report = document ? await api.capaReport(incident.incidentId, options) : null
      const rca = report ? await api.rcaResult(incident.incidentId, options) : null
      rows.push(serverCapaListRow(incident, report, rca))
    }
    offset += page.limit; total = page.total
  } while (offset < total)
  return uniqueCapaRows(rows)
}

export function capaListTarget(row, user) {
  if (!row.incidentId || user?.role !== ROLE.QUALITY || !user.personId) return row
  // History state는 반응형 Proxy를 복제할 수 없다.
  return { ...row, to: markRaw({ ...row.to, state: { qaCapaListOrigin: {
    personId: user.personId, incidentId: row.incidentId, code: row.code, batch: row.batch,
  } } }) }
}
export function capaListBack(data, state, user) {
  const origin = state?.qaCapaListOrigin
  return user?.role === ROLE.QUALITY && user.personId && origin?.personId === user.personId &&
    origin.incidentId === data?.incident_id && origin.code === data?.report?.code && origin.batch === data?.report?.batch
    ? { label: 'CAPA 관리', to: { path: '/qa/capa' } } : null
}

export function capaAnalysisReportOrigin(data, route, user, state = {}) {
  if (user?.role !== ROLE.QUALITY || !user.personId || route.path !== `/qa/capa/incidents/${data?.incident_id}/analysis`) return {}
  return { qaCapaAnalysisOrigin: { personId: user.personId, incidentId: data.incident_id,
    code: data.report.code, batch: data.report.batch, docNo: data.capa_no,
    query: JSON.parse(JSON.stringify(route.query)),
    ...(capaListBack(data, state, user) ? { list: { ...state.qaCapaListOrigin } } : {}) } }
}
export function capaAnalysisReportBack(data, state, user) {
  const origin = state?.qaCapaAnalysisOrigin
  if (user?.role !== ROLE.QUALITY || !user.personId || origin?.personId !== user.personId ||
    origin.incidentId !== data?.incident_id || origin.code !== data?.report?.code || origin.batch !== data?.report?.batch || origin.docNo !== data?.capa_no) return null
  return { label: 'CAPA 관리', to: { path: `/qa/capa/incidents/${data.incident_id}/analysis`, query: { ...origin.query, code: origin.code, batch: origin.batch },
    state: origin.list ? { qaCapaListOrigin: { ...origin.list } } : {} } }
}
