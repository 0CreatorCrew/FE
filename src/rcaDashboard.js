import { INCIDENT_STATUS } from './incidentQuery'

const stages = new Set([INCIDENT_STATUS.RCA_RUNNING, INCIDENT_STATUS.RCA_WRITING, INCIDENT_STATUS.RCA_REVIEW,
  INCIDENT_STATUS.CAPA_WRITING, INCIDENT_STATUS.CAPA_RUNNING, INCIDENT_STATUS.COMPLETION, INCIDENT_STATUS.CLOSED])
export function rcaDashboardIdentity(recordState, query = {}) {
  const card = recordState?.data, incident = card?.incident
  if (!card?.real || recordState.loading || recordState.error || recordState.current === false ||
    !Number.isSafeInteger(incident?.incident_id) || incident.incident_id <= 0 || !stages.has(incident.status)) return null
  if (typeof card.code !== 'string' || !card.code || typeof card.no !== 'string' || !card.no ||
    query.code != null && String(query.code) !== card.code || query.batch != null && String(query.batch) !== card.no) return null
  return { incidentId: incident.incident_id, code: card.code, batch: card.no }
}
export function rcaDashboardResult(result, identity) {
  if (!result || !identity) return null
  if (result.incident_id !== identity.incidentId || String(result.batch) !== identity.batch ||
    result.focus?.product_code != null && String(result.focus.product_code) !== identity.code) return null
  return result
}
