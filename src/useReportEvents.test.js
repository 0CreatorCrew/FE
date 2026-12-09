import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, reactive } from 'vue'
const hooks = vi.hoisted(() => ({ unmount: [], activate: [], deactivate: [] }))
const api = vi.hoisted(() => ({ incidentEvents: vi.fn() }))
vi.mock('./api', () => ({ api }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: fn => hooks.unmount.push(fn), onActivated: fn => hooks.activate.push(fn), onDeactivated: fn => hooks.deactivate.push(fn) }))
let scope
beforeEach(() => {
  vi.resetModules(); vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_REPORT_QUERY_MODE', 'real')
  Object.values(hooks).forEach(list => { list.length = 0 }); api.incidentEvents.mockReset().mockImplementation(() => new Promise(() => {})); scope = effectScope()
})
afterEach(() => { hooks.unmount.forEach(fn => fn()); scope.stop(); vi.unstubAllEnvs() })
it('인증된 목록 진입 한 연결·query 불변·목록 이탈/해제 정리를 적용한다', async () => {
  const { useReportEvents } = await import('./useReportEvents'), state = reactive({ ready: true, personId: 7, role: 'process', version: 1, path: '/reports', query: '717' }), changed = vi.fn()
  const identity = () => state.ready && state.path === '/reports' ? { personId: state.personId, role: state.role, version: state.version } : null
  scope.run(() => useReportEvents(identity, changed))
  expect(api.incidentEvents).toHaveBeenCalledTimes(1)
  state.query = '716'; expect(api.incidentEvents).toHaveBeenCalledTimes(1)
  const first = api.incidentEvents.mock.calls[0]
  state.path = '/reports/incidents/1/incident'; expect(first[1].signal.aborted).toBe(true)
  first[0].onChange(); expect(changed).not.toHaveBeenCalled()
  state.path = '/reports'; expect(api.incidentEvents).toHaveBeenCalledTimes(2)
  hooks.unmount.forEach(fn => fn()); expect(api.incidentEvents.mock.calls[1][1].signal.aborted).toBe(true)
})
it('일시 인증 실패·동일 사용자 복구·역할 전환마다 이전 연결을 버리고 새 연결 하나를 연다', async () => {
  const { useReportEvents } = await import('./useReportEvents'), state = reactive({ ready: false, personId: 7, role: 'process', version: 1 }), changed = vi.fn()
  scope.run(() => useReportEvents(() => state.ready ? { personId: state.personId, role: state.role, version: state.version } : null, changed))
  expect(api.incidentEvents).not.toHaveBeenCalled()
  state.ready = true; const first = api.incidentEvents.mock.calls[0]
  state.ready = false; expect(first[1].signal.aborted).toBe(true)
  state.ready = true; expect(api.incidentEvents).toHaveBeenCalledTimes(2)
  state.role = 'quality'; expect(api.incidentEvents.mock.calls[1][1].signal.aborted).toBe(true)
  expect(api.incidentEvents).toHaveBeenCalledTimes(3)
  first[0].onChange(); expect(changed).not.toHaveBeenCalled()
})
it('비활성화는 연결을 닫고 재활성화 중복 호출도 한 연결만 유지한다', async () => {
  const { useReportEvents } = await import('./useReportEvents')
  scope.run(() => useReportEvents(() => ({ personId: 7, role: 'process', version: 1 }), vi.fn()))
  hooks.activate.forEach(fn => fn()); expect(api.incidentEvents).toHaveBeenCalledTimes(1)
  hooks.deactivate.forEach(fn => fn()); expect(api.incidentEvents.mock.calls[0][1].signal.aborted).toBe(true)
  hooks.activate.forEach(fn => fn()); hooks.activate.forEach(fn => fn()); expect(api.incidentEvents).toHaveBeenCalledTimes(2)
})
it.each([['mock', 'real'], ['real', 'mock']])('auth=%s query=%s면 활성화하지 않는다', async (auth, query) => {
  vi.stubEnv('VITE_AUTH_MODE', auth); vi.stubEnv('VITE_REPORT_QUERY_MODE', query)
  const { useReportEvents } = await import('./useReportEvents')
  scope.run(() => useReportEvents(() => ({ personId: 7, role: 'process', version: 1 }), vi.fn()))
  expect(api.incidentEvents).not.toHaveBeenCalled()
})
