import { afterEach, expect, it, vi } from 'vitest'
import { createReportEventsSubscription, reportEventsRetry } from './reportEventsSubscription'
import { ApiError } from './http'
import { ReportStreamError } from './reportEvents'

const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve() }
const subscriptions = []
function setup() {
  let owner = { personId: 7, role: 'process', version: 1 }
  const connections = [], changed = vi.fn()
  const api = { incidentEvents: vi.fn((handlers, options) => {
    const pending = Promise.withResolvers(); connections.push({ handlers, options, pending }); return pending.promise
  }) }
  const subscription = createReportEventsSubscription(api, () => owner, changed); subscriptions.push(subscription)
  return { api, subscription, connections, changed, setOwner: value => { owner = value } }
}
afterEach(() => { subscriptions.splice(0).forEach(s => s.dispose()); vi.useRealTimers() })
it('같은 사용자·역할에서 sync·query·행·알림 조작은 단일 연결을 유지한다', () => {
  const { api, subscription, connections, changed } = setup()
  subscription.sync(); for (let i = 0; i < 10; i++) subscription.sync()
  expect(api.incidentEvents).toHaveBeenCalledTimes(1)
  expect(connections[0].options).toEqual({ signal: expect.any(AbortSignal) })
  expect(changed).not.toHaveBeenCalled()
  connections[0].handlers.onChange(); expect(changed).toHaveBeenCalledExactlyOnceWith()
})
it('정상 종료 후 retry만큼 기다리고 재연결의 첫 신호로 최신 GET을 요청한다', async () => {
  vi.useFakeTimers()
  const { api, subscription, connections, changed } = setup()
  subscription.sync(); connections[0].handlers.onRetry(0); connections[0].handlers.onChange()
  connections[0].pending.resolve(); await flush()
  await vi.advanceTimersByTimeAsync(999); expect(api.incidentEvents).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1); expect(api.incidentEvents).toHaveBeenCalledTimes(2)
  expect(changed).toHaveBeenCalledTimes(1)
  connections[1].handlers.onChange(); expect(changed).toHaveBeenCalledTimes(2)
  expect(reportEventsRetry(999999, 5)).toBe(30000)
})
it('일시 실패는 bounded backoff이고 새 신호 후 기본 간격으로 복귀한다', async () => {
  vi.useFakeTimers()
  const { api, subscription, connections } = setup(); subscription.sync()
  connections[0].pending.reject(new ApiError(503, 'failure')); await flush()
  await vi.advanceTimersByTimeAsync(3000); expect(api.incidentEvents).toHaveBeenCalledTimes(2)
  connections[1].pending.reject(new ApiError(0, 'network')); await flush()
  await vi.advanceTimersByTimeAsync(5999); expect(api.incidentEvents).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1); connections[2].handlers.onChange(); connections[2].pending.resolve(); await flush()
  await vi.advanceTimersByTimeAsync(3000); expect(api.incidentEvents).toHaveBeenCalledTimes(4)
})
it.each([401, 403, 404, 422, 'protocol'])('%s는 자동 반복이나 query sync로 재시작하지 않는다', async status => {
  vi.useFakeTimers()
  const { api, subscription, connections } = setup(); subscription.sync()
  connections[0].pending.reject(status === 'protocol' ? new ReportStreamError() : new ApiError(status, 'failure')); await flush()
  subscription.sync(); await vi.advanceTimersByTimeAsync(120000)
  expect(api.incidentEvents).toHaveBeenCalledTimes(1)
})
it.each(['account', 'role', 'generation', 'logout', 'offline', 'leave'])('%s 경계 뒤 옛 이벤트·재연결 예약을 폐기한다', async kind => {
  vi.useFakeTimers()
  const { api, subscription, connections, changed, setOwner } = setup(); subscription.sync()
  const old = connections[0]
  old.pending.reject(new ApiError(0, 'disconnected')); await flush()
  if (kind === 'account') setOwner({ personId: 8, role: 'process', version: 2 })
  else if (kind === 'role') setOwner({ personId: 7, role: 'quality', version: 1 })
  else if (kind === 'generation') setOwner({ personId: 7, role: 'process', version: 2 })
  else setOwner(null)
  subscription.sync(); const count = api.incidentEvents.mock.calls.length
  expect(old.options.signal.aborted).toBe(true)
  old.handlers.onChange(); old.handlers.onRetry(1000); await vi.advanceTimersByTimeAsync(120000)
  expect(changed).not.toHaveBeenCalled(); expect(api.incidentEvents).toHaveBeenCalledTimes(count)
})
it('동일 사용자 offline 복구는 새 연결에서 재조회하고 해제 뒤 늦은 신호는 무시한다', () => {
  const { api, subscription, connections, changed, setOwner } = setup(); subscription.sync()
  setOwner(null); subscription.sync()
  setOwner({ personId: 7, role: 'process', version: 1 }); subscription.sync()
  expect(api.incidentEvents).toHaveBeenCalledTimes(2)
  connections[0].handlers.onChange(); expect(changed).not.toHaveBeenCalled()
  connections[1].handlers.onChange(); expect(changed).toHaveBeenCalledOnce()
  subscription.dispose(); connections[1].handlers.onChange(); subscription.sync()
  expect(changed).toHaveBeenCalledOnce(); expect(connections[1].options.signal.aborted).toBe(true)
})
it('watch가 처리되기 전이라도 달라진 사용자 콜백은 버린다', () => {
  const { subscription, connections, changed, setOwner } = setup(); subscription.sync()
  setOwner(null); connections[0].handlers.onChange(); expect(changed).not.toHaveBeenCalled()
})
