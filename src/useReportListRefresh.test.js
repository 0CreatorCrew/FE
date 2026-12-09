import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { useReportListRefresh } from './useReportListRefresh'
import { reportListChanges } from './reportListChanges'

const hooks = vi.hoisted(() => ({ mount: [], unmount: [], activate: [], deactivate: [] }))
vi.mock('vue', async original => ({ ...await original(),
  onMounted: fn => hooks.mount.push(fn), onBeforeUnmount: fn => hooks.unmount.push(fn),
  onActivated: fn => hooks.activate.push(fn), onDeactivated: fn => hooks.deactivate.push(fn),
}))
let scope, events
beforeEach(() => {
  Object.values(hooks).forEach(list => { list.length = 0 })
  vi.useFakeTimers(); vi.setSystemTime(10000)
  events = new EventTarget(); vi.stubGlobal('window', events); scope = effectScope()
})
afterEach(() => { hooks.unmount.forEach(fn => fn()); scope.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })
it('1초 안의 창 복귀는 하나로 제한하되 업무 갱신·pageshow는 놓치지 않는다', async () => {
  const refresh = vi.fn(); scope.run(() => useReportListRefresh(refresh)); hooks.mount.forEach(fn => fn())
  for (let i = 0; i < 5; i++) { vi.setSystemTime(10000 + i * 100); events.dispatchEvent(new Event('focus')) }
  expect(refresh).toHaveBeenCalledTimes(1)
  reportListChanges.invalidate(); await nextTick(); expect(refresh).toHaveBeenCalledTimes(2)
  events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })); expect(refresh).toHaveBeenCalledTimes(3)
  vi.setSystemTime(11000); events.dispatchEvent(new Event('focus')); expect(refresh).toHaveBeenCalledTimes(4)
})
it('비활성 화면과 해제한 화면은 창 복귀로 재조회하지 않는다', () => {
  const refresh = vi.fn(); scope.run(() => useReportListRefresh(refresh)); hooks.mount.forEach(fn => fn())
  hooks.deactivate.forEach(fn => fn()); events.dispatchEvent(new Event('focus')); expect(refresh).not.toHaveBeenCalled()
  hooks.activate.forEach(fn => fn())
  vi.setSystemTime(12000); events.dispatchEvent(new Event('focus')); expect(refresh).toHaveBeenCalledTimes(1)
  hooks.unmount.forEach(fn => fn()); events.dispatchEvent(new Event('focus')); expect(refresh).toHaveBeenCalledTimes(1)
})

it('#79 업무 갱신·focus·목록 SSE가 겹쳐도 현재 조회 뒤 한 번만 조용히 갱신한다', async () => {
  const { createReportQueryRefresh } = await import('./reportQueryRefresh')
  const pending = Promise.withResolvers(), load = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(undefined)
  const refreshes = createReportQueryRefresh(load, () => ({ personId: 7, role: 'process', version: 1 }), () => ({ q: '717' }))
  scope.run(() => useReportListRefresh(refreshes.refresh)); hooks.mount.forEach(fn => fn())
  const initial = refreshes.load()
  reportListChanges.invalidate(); events.dispatchEvent(new Event('focus')); refreshes.refresh()
  await nextTick(); await vi.advanceTimersByTimeAsync(50)
  expect(load).toHaveBeenCalledTimes(1)
  pending.resolve(); await initial; await vi.advanceTimersByTimeAsync(50)
  expect(load.mock.calls).toEqual([[false], [true]])
  refreshes.dispose()
})
