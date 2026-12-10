export function timelineCompletionIdentity(card, user) {
  const documents = card?.workflow?.documents?.filter(doc => doc.kind === 'completion' && doc.available === true && doc.document_no)
  if (!card?.real || !['process', 'quality'].includes(user?.role) || !Number.isSafeInteger(user.personId) || user.personId <= 0 || !Number.isSafeInteger(card.incident?.incident_id) || card.incident.incident_id <= 0 || typeof card.code !== 'string' || !card.code || typeof card.no !== 'string' || !card.no || card.workflow?.incident_id !== card.incident.incident_id || card.workflow?.batch_no !== card.no || documents?.length !== 1) return null
  return { incidentId: card.incident.incident_id, code: card.code, batch: card.no, docNo: documents[0].document_no }
}
export function timelineCompletionTarget(identity, user, route) {
  if (!identity || !['process', 'quality'].includes(user?.role)) return null
  const { incidentId, code, batch, docNo } = identity
  return user.role === 'quality' ? { path: `/qa/capa/incidents/${incidentId}/completion`, query: { code, batch, docNo }, state: { qaReportOrigin: { personId: user.personId, role: user.role, incidentId, code, batch, path: route.path, query: { ...route.query } } } }
    : { path: `/reports/incidents/${incidentId}/completion`, query: { code, batch, docNo }, state: { processCapaOrigin: { personId: user.personId, role: user.role, incidentId, kind: 'completion', code, batch, docNo, returnTo: { path: route.path, query: { ...route.query } } } } }
}
export function timelineCompletionData(data, identity) {
  if (!identity || !data?.real || data.incident_id !== identity.incidentId || data.report?.code !== identity.code || data.report?.batch !== identity.batch || data.completion_no !== identity.docNo) throw new Error('선택한 사건·제품·배치와 완료보고서가 일치하지 않습니다')
  return data
}
