import { afterEach, expect, it, vi } from 'vitest'
import { effectScope, reactive, ref } from 'vue'
import { rcaSidebarItem, rcaSidebarOwner, useRcaSidebar } from './rcaSidebar'
import { auth } from './auth'

const injected = vi.hoisted(() => ({ value: null }))
vi.mock('vue', async original => ({ ...await original(), inject: () => injected.value }))
vi.mock('./auth', async () => {
  const { reactive } = await import('vue')
  return { AUTH_STATE: { READY: 'ready' }, auth: reactive({ status: 'ready', user: { personId: 7, role: 'process' }, version: () => 1, recoverable: false }) }
})

afterEach(() => vi.restoreAllMocks())
it('화면 응답을 공유하고 인증 복구·사건 전환·해제 시 이전 문맥을 격리한다', () => {
  const context = ref(null), state = reactive({ id: '2', result: { incident_id: 2, batch: '851' } }), scope = effectScope()
  injected.value = context
  scope.run(() => useRcaSidebar(() => state.id, () => state.result))
  expect(context.value.batch).toBe('851')
  state.id = '1'
  expect(rcaSidebarItem('1', context.value, rcaSidebarOwner(auth)).batch).toBeNull()
  state.result = { incident_id: 1, batch: '717' }
  expect(context.value.batch).toBe('717')
  auth.recoverable = true; expect(context.value).toBeNull()
  auth.recoverable = false; expect(context.value.batch).toBe('717')
  scope.stop(); expect(context.value).toBeNull()
  state.result = { incident_id: 2, batch: '851' }; expect(context.value).toBeNull()
  injected.value = null
})
it('현재 사건의 같은 계정 응답만 배치 문맥으로 쓰고 실제 사건 경로를 유지한다', () => {
  const session = { status: 'ready', user: { personId: 7, role: 'process' }, version: () => 1 }
  const owner = rcaSidebarOwner(session), context = { owner, incidentId: '2', batch: '851' }
  expect(rcaSidebarItem('2', context, owner)).toEqual({ incidentId: '2', batch: '851', to: '/rca/incidents/2' })
  expect(rcaSidebarItem('1', context, owner)).toEqual({ incidentId: '1', batch: null, to: '/rca/incidents/1' })
  expect(rcaSidebarItem('2', context, 'other account').batch).toBeNull()
  expect(rcaSidebarOwner({ ...session, recoverable: true })).toBeNull()
  expect(rcaSidebarItem('2', null, owner).batch).toBeNull()
})
