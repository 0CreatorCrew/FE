import { requireCapaIncident } from './capaQueryData'
import { ROLE } from './role'

export function capaIncidentTarget(id, kind = 'report', query = {}, state = {}) {
  if (!['report', 'completion', 'evaluation'].includes(kind)) throw new Error('보고서 경로를 확인해 주세요')
  const context = Object.fromEntries(['qaIncidentOrigin', 'qaReportOrigin', 'qaCapaReturn', 'notificationDocumentOrigin'].filter(key => state[key]).map(key => [key, state[key]]))
  return { path: `/qa/capa/incidents/${requireCapaIncident(id)}/${kind}`, query: { ...query }, state: context }
}
const BACK_PATHS = ['/qa/reports', '/qa/monitoring', '/qa/monitoring/history']
const record = value => !!value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value))
const validId = value => Number.isSafeInteger(value) && value > 0
const queryValue = value => value === null || typeof value === 'string'
function originQuery(value) {
  if (value === undefined) return {}
  if (!record(value)) return null
  const entries = Object.entries(value).filter(([, item]) => item !== undefined)
  if (!entries.every(([, item]) => queryValue(item) || Array.isArray(item) && item.every(queryValue))) return null
  return Object.fromEntries(entries.map(([key, item]) => [key, Array.isArray(item) ? [...item] : item]))
}
function originMatches(origin, data, user) {
  if (!record(origin) || !validId(user?.personId) || user.role !== ROLE.QUALITY || origin.personId !== user.personId ||
      'role' in origin && origin.role !== user.role || !validId(data?.incident_id) || origin.incidentId !== data.incident_id || !BACK_PATHS.includes(origin.path)) return false
  if ('identity' in origin && !record(origin.identity)) return false
  const identity = origin.identity ?? {}
  if ('role' in identity && identity.role !== user.role || !['code', 'batch'].every(key => typeof data.report?.[key] === 'string' && data.report[key].length > 0)) return false
  return [[identity, 'code', 'code'], [identity, 'batch', 'batch'], [origin, 'code', 'code'], [origin, 'batch', 'batch'],
    [origin, 'productCode', 'code'], [origin, 'batchNo', 'batch']].every(([source, key, field]) => !(key in source) ||
    typeof source[key] === 'string' && source[key].length > 0 && source[key] === data.report?.[field])
}
export function capaIncidentBack(data, _query = {}, state = {}, user) {
  const origin = state?.qaIncidentOrigin ?? state?.qaReportOrigin
  const restoredQuery = originMatches(origin, data, user) ? originQuery(origin.query) : null
  return restoredQuery !== null
    ? { label: origin.path === '/qa/reports' ? '보고서 관리' : '수율 대시보드', to: { path: origin.path, query: restoredQuery } }
    : { label: '보고서 관리', to: { path: '/qa/reports' } }
}
