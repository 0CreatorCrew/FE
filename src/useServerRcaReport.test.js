import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readRcaReport } from './rcaReportData'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
const { transport, cleanup } = vi.hoisted(() => ({ transport: { serverRcaReport: vi.fn() }, cleanup: [] }))
vi.mock('./api', () => ({ api: transport }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: callback => cleanup.push(callback) }))
vi.mock('./auth', async () => {
  const { reactive } = await import('vue')
  return { AUTH_STATE: { READY: 'ready' }, auth: reactive({ user: { personId: 7, role: 'process' }, status: 'ready', pending: false, reloading: false, recoverable: false, version: () => 1 }) }
})
vi.mock('./role', async original => ({ ...await original(), role: { value: 'process' } }))
let scopes, listeners
const mapped = mutate => { const body = rcaReportFixture(); mutate?.(body); return readRcaReport(body, { incidentId: 2 }) }
beforeEach(async () => {
  scopes = []; listeners = new Map()
  vi.stubGlobal('window', { history: { state: {} }, addEventListener: (key, callback) => listeners.set(key, callback), removeEventListener: key => listeners.delete(key) })
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: (key, callback) => listeners.set(key, callback), removeEventListener: key => listeners.delete(key) })
  transport.serverRcaReport.mockResolvedValue(mapped())
  const { auth } = await import('./auth'); Object.assign(auth, { user: { personId: 7, role: 'process' }, status: 'ready', pending: false })
})
afterEach(() => { cleanup.splice(0).forEach(stop => stop()); scopes.forEach(scope => scope.stop()); vi.unstubAllGlobals(); vi.clearAllMocks() })
async function page() {
  const { effectScope, reactive } = await import('vue'), { useServerRcaReport } = await import('./useServerRcaReport')
  const scope = effectScope(); scopes.push(scope)
  const route = reactive({ fullPath: '/reports/incidents/2/rca', path: '/reports/incidents/2/rca', params: { incidentId: '2' }, query: {}, meta: { qa: false } })
  const result = scope.run(() => useServerRcaReport(route, { push: vi.fn() }))
  await vi.waitFor(() => expect(result.state.report).toBeTruthy()); return result
}
it('초점 복귀의 일반 GET으로 다른 계정의 검토/승인 상태를 반영하고 미저장 입력을 보존한다', async () => {
  const p = await page(); p.actions.edit({ section: 2, key: '관찰된 문제', value: '보존 입력' })
  transport.serverRcaReport.mockResolvedValue(mapped(body => { body.status = 'RCA 보고서 검토 중'; body.status_label = '품질 담당자 검토 중'; body.can_edit = false; body.can_submit = false }))
  listeners.get('focus')(); await vi.waitFor(() => expect(p.state.report.serverRcaReport.status).toBe('RCA 보고서 검토 중'))
  expect(p.state.dirty).toBe(true); expect(p.state.report.sections[1].rows[0].v).toBe('보존 입력'); expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
})
it('focus/visibility 중복은 진행 GET을 공유하며 숨긴 탭·인증 중단에는 요청하지 않는다', async () => {
  const p = await page(); let resolve; transport.serverRcaReport.mockReturnValue(new Promise(done => { resolve = done }))
  listeners.get('focus')(); listeners.get('visibilitychange')(); expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
  resolve(mapped()); await vi.waitFor(() => expect(p.state.loading).toBe(false))
  document.visibilityState = 'hidden'; listeners.get('focus')(); expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
  const { auth } = await import('./auth'); auth.pending = true; document.visibilityState = 'visible'; listeners.get('focus')(); expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
})
it('이탈 시 초점/visibility listener와 이전 요청 상태를 정리한다', async () => {
  const p = await page(); expect(listeners.size).toBe(2); cleanup.splice(0).forEach(stop => stop())
  expect(listeners.size).toBe(0); expect(p.state.report).toBeNull()
})

it('같은 주소 알림 재진입은 실제 registry에서 최신 GET을 호출하고 입력을 보존한다', async () => {
  const p = await page(), { notificationReentry } = await import('./notificationReentry')
  p.actions.edit({ section: 2, key: '관찰된 문제', value: '알림 전 입력' })
  const target = { path: '/reports/incidents/2/rca', params: { incidentId: '2' } }
  expect(await notificationReentry.request(target, { personId: 7, role: 'process', version: 1 })).toBe(true)
  expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
  expect(p.state.report.sections[1].rows[0].v).toBe('알림 전 입력')
  expect(p.state.dirty).toBe(true)
  await expect(notificationReentry.request(target, { personId: 8, role: 'process', version: 1 })).rejects.toThrow()
  await expect(notificationReentry.request({ ...target, params: { incidentId: '3' } }, { personId: 7, role: 'process', version: 1 })).rejects.toThrow()
  expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
})
