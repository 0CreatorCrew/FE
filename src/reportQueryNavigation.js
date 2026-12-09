import { incidentOpened, incidentRouteQuery, readIncidentQuery, REPORT_KINDS } from './incidentQuery'

export function reportQueryReference(value, personId, params) {
  if (!value || !Number.isSafeInteger(personId) || personId <= 0 || value.personId !== personId) return null
  if (!Number.isSafeInteger(value.incidentId) || String(value.incidentId) !== params.incidentId || value.kind !== params.kind || !REPORT_KINDS.includes(value.kind)) return null
  return value
}
export function reportQueryBack(reference, quality) {
  const path = quality ? '/qa/reports' : '/reports'
  if (reference?.returnTo?.path !== path) return { path }
  const query = reference.returnTo.query ?? {}
  return { path, query: incidentRouteQuery(readIncidentQuery(query), incidentOpened(query)),
    state: { reportQueryListFocus: { personId: reference.personId, incidentId: reference.incidentId } } }
}
