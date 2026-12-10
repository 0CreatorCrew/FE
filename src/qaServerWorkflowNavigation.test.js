import { expect, it, vi } from 'vitest'
import { qaServerWorkflowTarget, qaServerWorkflowFocus, consumeQaServerWorkflowFocus } from './qaServerWorkflowNavigation'
const user = { personId: 8, role: 'quality' }
const identity = { incidentId: 2, code: '13', batch: '851' }
const card = { real: true, code: '13', no: '851', incident: { incident_id: 2 } }
it('실제 QA 사건 목적지와 조건을 보존하며 렌더 후 소비할 CAPA focus를 전달한다', () => {
  const origin = { path: '/qa/monitoring/history', query: { period: 'all', selected: ['a', 'b'], code: '17', batch: '717', unused: undefined } }
  const before = structuredClone(origin), target = qaServerWorkflowTarget(identity, user, origin)
  expect(target).toMatchObject({ path: origin.path, query: { ...origin.query, code: '13', batch: '851' } })
  const focus = qaServerWorkflowFocus(target.state, card, user)
  expect(focus).toMatchObject({ incidentId: 2, stage: 'capa', selector: '#qa-capa-analysis' })
  const history = { state: { ...target.state, other: 'preserved' }, replaceState: vi.fn(function (next) { this.state = next }) }
  expect(consumeQaServerWorkflowFocus(history, card, user, focus)).toBe(true)
  expect(history.state).toEqual({ other: 'preserved' })
  expect(consumeQaServerWorkflowFocus(history, card, user, focus)).toBe(false)
  expect(origin).toEqual(before)
})
it.each([{ ...user, personId: 7 }, { ...user, role: 'process' }, null])('다른 사용자/역할은 focus와 목적지 생성에서 차단한다: %j', actor => {
  const target = qaServerWorkflowTarget(identity, user)
  expect(qaServerWorkflowFocus(target.state, card, actor)).toBeNull()
  if (actor?.role !== 'quality') expect(qaServerWorkflowTarget(identity, actor)).toBeNull()
})
it.each([null, { ...card, real: false }, { ...card, no: '717' }, { ...card, code: '17' }, { ...card, incident: { incident_id: 1 } }])('실제 사건/배치가 다르거나 로딩 전이면 소비하지 않는다: %j', selected => {
  const target = qaServerWorkflowTarget(identity, user)
  expect(qaServerWorkflowFocus(target.state, selected, user)).toBeNull()
})
it.each([{ ...identity, incidentId: null }, { ...identity, incidentId: '2' }, { ...identity, code: null }, { ...identity, batch: undefined }])('누락 식별자를 추측하지 않는다: %j', value => expect(qaServerWorkflowTarget(value, user)).toBeNull())
