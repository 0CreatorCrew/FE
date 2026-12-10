import { http } from './http'
import { canSubmitRcaReport, canApproveRcaReport, readRcaReport, rcaReportIncidentId, rcaReportPatch, RCA_REPORT_STATUS } from './rcaReportData'
import { rcaApprovalReflected } from './rcaReportApproval'

export const rcaReportIdentity = report => ({ incidentId: report.incidentId, rcaId: report.rcaId, incidentNo: report.incidentNo, docNo: report.docNo, code: report.code, batch: report.batch })
export function createRcaReportApi(transport = http, session) {
  const path = identity => `/rca/${rcaReportIncidentId(identity.incidentId)}/report`
  async function response(body, identity, committed) {
    try { return readRcaReport(body, identity) }
    catch (error) { error.writeUncertain = committed; throw error }
  }
  return {
    async read(identity, options) {
      options?.signal?.throwIfAborted()
      if (session && !session().ready) throw new Error('현재 인증 상태를 확인해 주세요')
      const body = await transport.get(path(identity), undefined, options)
      options?.signal?.throwIfAborted()
      return response(body, identity, false)
    },
    async save({ base, report }, options) {
      const patch = rcaReportPatch(base, report, session())
      if (!Object.keys(patch.fields).length) return null
      const identity = rcaReportIdentity(base)
      options?.signal?.throwIfAborted()
      const body = await transport.patch(path(identity), patch, { ...options, expectedStatus: 200 })
      options?.signal?.throwIfAborted()
      return response(body, identity, true)
    },
    async submit(report, options) {
      if (!canSubmitRcaReport(report, session()) || report.serverRcaReport.missing_fields.length) throw new Error('제출 권한과 필수 항목을 확인해 주세요')
      const identity = rcaReportIdentity(report)
      options?.signal?.throwIfAborted()
      const body = await transport.post(path(identity) + '/submit', undefined, { ...options, expectedStatus: 200 })
      options?.signal?.throwIfAborted()
      const submitted = await response(body, identity, true)
      if (body.status !== RCA_REPORT_STATUS.REVIEW || body.can_edit || body.can_submit) throw Object.assign(new Error('제출 응답의 상태와 권한을 확인하지 못했습니다'), { writeUncertain: true })
      return submitted
    },
    async approve(report, options) {
      if (!canApproveRcaReport(report, session())) throw new Error('현재 담당 QA와 검토 중 보고서의 승인 권한을 확인해 주세요')
      const identity = rcaReportIdentity(report)
      options?.signal?.throwIfAborted()
      const body = await transport.post(path(identity) + '/approve', undefined, { ...options, expectedStatus: 200 })
      options?.signal?.throwIfAborted()
      const approved = await response(body, identity, true)
      if (!rcaApprovalReflected(approved)) throw Object.assign(new Error('승인 응답의 상태와 권한을 확인하지 못했습니다'), { writeUncertain: true })
      return approved
    },
  }
}
