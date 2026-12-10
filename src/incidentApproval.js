import { ApiError } from './http'
import { copyIncident, requireIncidentId } from './incidentReportData'
import { INCIDENT_STATUS } from './incidentQuery'
import { serverIncidentDashboard } from './incidentReportNavigation'
import { ROLE } from './role'

const RUN_LABELS = { running: '진행 중', done: '완료', failed: '실패', cancelled: '취소' }
const REQUIRED_LABELS = { reported_at: '보고 일시', department: '관할 부서', reporter_id: '보고자',
  initial_action: '초기 조치 내용', initial_action_from: '초기 조치 시작 일시', initial_action_person_id: '초기 조치 담당자', disposition: '제품 처분 상태' }
const text = value => typeof value === 'string' && value.length > 0
const id = value => Number.isSafeInteger(value) && value > 0
const time = value => text(value) && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))
const uuid = value => text(value) && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
export function readIncidentApproval(body, incidentId) {
  const run = body?.rca?.run
  const validRun = body?.rca === null || (body?.rca?.incident_id === incidentId && run && uuid(run.run_id) && id(run.run_no) &&
    Object.hasOwn(RUN_LABELS, run.status) && time(run.started_at))
  if (!body || body.incident_id !== requireIncidentId(incidentId) || body.status !== INCIDENT_STATUS.RCA_RUNNING ||
      !time(body.updated_at) || !time(body.approved_at) || !id(body.approver?.person_id) ||
      !(body.approver.person_name === null || typeof body.approver.person_name === 'string') || !validRun ||
      !(body.rca_error === null || typeof body.rca_error === 'string')) throw new ApiError(202, '승인 응답의 사건·승인·RCA 정보를 확인하지 못했습니다', '')
  return { incidentId: body.incident_id, status: body.status, updatedAt: body.updated_at, approvedAt: body.approved_at,
    approver: copyIncident(body.approver), rca: copyIncident(body.rca), rcaError: body.rca_error }
}
export function approvedIncidentSnapshot(report, result) {
  const next = copyIncident(report)
  Object.assign(next.serverIncident, { status: result.status, updated_at: result.updatedAt, approved_at: result.approvedAt,
    approver: result.approver, can_edit: false, can_approve: false })
  return Object.assign(next, { incidentApproved: true, status: result.status, doneLabel: result.status })
}
export const uncertainApprovalError = error => !error.status || error.status >= 500 || (error.status >= 200 && error.status < 300)
export function incidentApprovalError(error) {
  if (error.status === 422) {
    const fields = (error.missingFields ?? []).map(field => REQUIRED_LABELS[field] ?? field)
    return fields.length ? `승인에 필요한 값을 확인해 주세요: ${fields.join(', ')}` : `승인 입력을 확인해 주세요. ${error.message}`
  }
  if (error.status === 401) return '로그인이 만료되어 승인 결과를 확인하지 못했습니다. 다시 로그인한 뒤 보고서를 확인해 주세요.'
  if (error.status === 403) return '이 사건을 승인할 권한이 없습니다. 보고서를 다시 불러와 주세요.'
  if (error.status === 404) return '승인할 사건을 찾지 못했습니다. 보고서 진입 정보를 확인해 주세요.'
  if (error.status === 409) return error.code === 'rca_running'
    ? '서버에서 RCA가 실행 중입니다. 이 승인 요청의 결과로 단정하지 않고 보고서를 다시 확인합니다.'
    : `현재 사건 상태에서 승인할 수 없습니다. 보고서를 다시 확인해 주세요. ${error.message}`
  return '승인 요청의 서버 반영 여부를 확인하지 못했습니다. 승인 요청은 다시 보내지 않고 보고서 상태만 확인합니다.'
}
export function incidentApprovalDestination(state, actor) {
  const result = state.approval, report = state.report
  if (actor !== ROLE.PROCESS || !result || state.approvalUncertain || state.needsRefresh || state.error || result.rcaError ||
      !['running', 'done'].includes(result.rca?.run?.status) || !report?.realIncident || !report.incidentApproved || report.incidentId !== result.incidentId) return null
  const target = serverIncidentDashboard(report, false)
  return { ...target, state: { ...target.state, processApprovalRcaFocus: { incidentId: report.incidentId, code: report.code, batch: report.batch } } }
}
export function incidentApprovalNotice(state) {
  if (state.approvalUncertain) return '승인 결과를 확인하지 못했습니다. 다시 승인하지 말고 보고서를 불러와 주세요.'
  if (!state.approval) return ''
  if (state.approval.rcaError) return '승인은 반영됐지만 RCA를 시작하지 못했습니다. 담당자에게 확인해 주세요.'
  if (!state.approval.rca) return '승인은 반영됐지만 RCA 시작 정보를 확인하지 못했습니다.'
  if (['failed', 'cancelled'].includes(state.approval.rca.run.status)) return `승인은 반영됐습니다. RCA 상태: ${RUN_LABELS[state.approval.rca.run.status]}.`
  return ''
}
