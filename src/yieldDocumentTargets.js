import { rcaResultPath } from './rcaReadContract'
import { REAL_RCA_REPORT } from './rcaReportConfig'
import { ROLE } from './role'
export function yieldRcaTargets(card, route, quality = false, personId) {
  const result = card?.result
  if (!result) return { report: null, analysis: null }
  const query = { code: card.code, batch: card.no, rcaId: String(result.rca_id), docNo: result.rca_no }
  return { report: REAL_RCA_REPORT ? { path: `${quality ? '/qa' : ''}/reports/incidents/${result.incident_id}/rca`, query, state: { rcaReportOrigin: { personId, incidentId: result.incident_id, code: card.code, batch: card.no, rcaId: result.rca_id, docNo: result.rca_no, path: route.path, query: { ...route.query, code: card.code, batch: card.no } } } } : null,
    analysis: { path: rcaResultPath(result.incident_id, quality), query: { ...route.query, code: card.code, batch: card.no }, state: { rcaAnalysisOrigin: { incidentId: result.incident_id, path: route.path, query: { ...route.query, code: card.code, batch: card.no } } } } }
}
export function yieldCapaTarget(card, route, user, quality = false) {
  const data = card?.capa
  if (!data || !user?.personId || user.role !== (quality ? ROLE.QUALITY : ROLE.PROCESS)) return null
  const id = data.incident_id, query = { code: card.code, batch: card.no, docNo: data.capa_no }
  return quality ? { path: `/qa/capa/incidents/${id}/report`, query,
    state: { qaReportOrigin: { personId: user.personId, incidentId: id, path: route.path, query: { ...route.query } } } }
    : { path: `/reports/incidents/${id}/capa`, query, state: { processCapaOrigin: { personId: user.personId, role: user.role, incidentId: id, kind: 'capa', code: card.code, batch: card.no, docNo: data.capa_no, returnTo: { path: route.path, query: { ...route.query } } } } }
}

export function yieldWorkflowFocusMatches(focus, owner, selection, incidentId) {
  return !!focus && !!owner && owner.role === ROLE.QUALITY && focus.role === owner.role && focus.personId === owner.personId
    && Number.isSafeInteger(focus.incidentId) && focus.incidentId > 0 && focus.stage === 'capa'
    && focus.code === String(selection.code) && focus.batch === String(selection.batch)
    && (incidentId == null || focus.incidentId === incidentId)
}
