import { http, ApiError } from './http'
import { readIncidentReport, requireIncidentId, incidentReportPatch, canApproveServerIncident, assertIncidentIdentity } from './incidentReportData'
import { readIncidentApproval } from './incidentApproval'

async function resolveIdentity(transport, identity, options) {
  if (identity?.incidentId != null) return { ...identity, incidentId: requireIncidentId(identity.incidentId) }
  if (!identity?.batch) throw new ApiError(404, '연결된 서버 사건 식별자가 없습니다')
  const card = await transport.get(`/batches/${encodeURIComponent(identity.batch)}/card`, undefined, options)
  if (String(card?.batch_no) !== String(identity.batch) || identity.code != null && String(card.product_code) !== String(identity.code)) throw new Error('선택한 제품과 배치가 일치하지 않습니다')
  if (card.incident?.incident_id == null) throw new ApiError(404, '이 배치에 연결된 발생보고서가 없습니다')
  return { ...identity, incidentId: requireIncidentId(card.incident.incident_id), code: card.product_code, docNo: identity.docNo ?? card.incident.incident_no }
}
export function createIncidentReportApi(transport = http, actor) {
  return {
    async read(identity, options) {
      const target = await resolveIdentity(transport, identity, options)
      options?.signal?.throwIfAborted()
      const body = await transport.get(`/incidents/${target.incidentId}/report`, undefined, options)
      options?.signal?.throwIfAborted()
      return readIncidentReport(body, target)
    },
    async save({ base, report }, options) {
      const patch = incidentReportPatch(base, report, actor())
      if (!Object.keys(patch).length) return null
      const id = requireIncidentId(base.incidentId)
      options?.signal?.throwIfAborted()
      const body = await transport.patch(`/incidents/${id}/report`, patch, options)
      options?.signal?.throwIfAborted()
      try { return readIncidentReport(body, { incidentId: id, code: base.code, batch: base.batch, docNo: base.docNo }) }
      catch (error) { error.patchCommitted = true; throw error }
    },
    async approve(report, options) {
      if (!canApproveServerIncident(report, actor())) throw new Error('최초 발생보고서 승인 권한이 없거나 이미 승인된 사건입니다')
      const id = requireIncidentId(report.incidentId)
      assertIncidentIdentity(report.serverIncident, { incidentId: id, code: report.code, batch: report.batch, docNo: report.docNo })
      options?.signal?.throwIfAborted()
      const body = await transport.post(`/incidents/${id}/approve`, undefined, { ...options, expectedStatus: 202 })
      options?.signal?.throwIfAborted()
      return readIncidentApproval(body, id)
    },
  }
}
