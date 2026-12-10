import { ROLE } from './role'

const paths = ['/qa/monitoring', '/qa/monitoring/history']
const stages = { incident: '#qa-incident-stage', rca: '#qa-rca-analysis', capa: '#qa-capa-analysis', complete: '#qa-deviation-complete' }
const validId = value => Number.isSafeInteger(value) && value > 0
const text = value => typeof value === 'string' && value.length > 0
const queryCopy = query => Object.fromEntries(Object.entries(query ?? {}).filter(([, value]) => value === undefined || value === null || typeof value === 'string' || Array.isArray(value) && value.every(item => item === null || typeof item === 'string')).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]))
export function qaServerWorkflowTarget(identity, user, origin = {}, stage = 'capa') {
  if (!validId(user?.personId) || user.role !== ROLE.QUALITY || !validId(identity?.incidentId) || !text(identity.code) || !text(identity.batch) || !stages[stage]) return null
  return { path: paths.includes(origin.path) ? origin.path : paths[0],
    query: { ...queryCopy(origin.query), code: identity.code, batch: identity.batch },
    state: { qaServerWorkflowFocus: { personId: user.personId, role: user.role, incidentId: identity.incidentId, code: identity.code, batch: identity.batch, stage } } }
}
export function qaServerWorkflowFocus(history, card, user) {
  const focus = history?.qaServerWorkflowFocus
  if (!card?.real || !validId(user?.personId) || user.role !== ROLE.QUALITY || focus?.personId !== user.personId || focus.role !== user.role ||
    !validId(focus.incidentId) || focus.incidentId !== card.incident?.incident_id || focus.code !== card.code || focus.batch !== card.no || !stages[focus.stage]) return null
  return { ...focus, selector: stages[focus.stage] }
}
export function consumeQaServerWorkflowFocus(history, card, user, focus) {
  const current = qaServerWorkflowFocus(history.state, card, user)
  if (!current || JSON.stringify(current) !== JSON.stringify(focus)) return false
  const next = { ...history.state }; delete next.qaServerWorkflowFocus
  history.replaceState(next, '')
  return true
}

export const QA_SERVER_FOCUS_EVENT = 'qa-server-workflow-focus'
export function repeatQaServerWorkflowFocus(target, owner, history, surface) {
  const focus = target?.state?.qaServerWorkflowFocus
  if (!paths.includes(target?.path) || owner.role !== ROLE.QUALITY || focus?.personId !== owner.personId || focus.role !== owner.role ||
      !validId(focus.incidentId) || !stages[focus.stage] || focus.code !== target.query?.code || focus.batch !== target.query?.batch) return false
  history.replaceState({ ...history.state, ...target.state }, '')
  surface.dispatchEvent(new Event(QA_SERVER_FOCUS_EVENT))
  return true
}
