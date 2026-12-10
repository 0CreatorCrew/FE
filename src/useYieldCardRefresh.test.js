import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive, ref } from 'vue'
import { useYieldBatchCard } from './useYieldDashboard'

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), products: vi.fn(), monitoring: vi.fn(), version: 1,
  hooks: { mount: [], unmount: [], activate: [], deactivate: [] }, auth: null, role: null, route: null }))
vi.mock('vue', async original => ({ ...await original(),
  onMounted: fn => mocks.hooks.mount.push(fn), onBeforeUnmount: fn => mocks.hooks.unmount.push(fn),
  onActivated: fn => mocks.hooks.activate.push(fn), onDeactivated: fn => mocks.hooks.deactivate.push(fn),
}))
vi.mock('./auth', async () => {
  const { reactive } = await import('vue')
  mocks.auth = reactive({ user: null, status: 'ready', pending: false, reloading: false, recoverable: false, version: () => mocks.version, ensure: vi.fn() })
  return { auth: mocks.auth, AUTH_STATE: { READY: 'ready' } }
})
vi.mock('./role', async () => { mocks.role = (await import('vue')).ref('process'); return { role: mocks.role } })
vi.mock('./authConfig', () => ({ REAL_AUTH: true }))
vi.mock('./yieldConfig', () => ({ REAL_YIELD: true }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.route }))
vi.mock('./api', () => ({ api: { yieldBatchCard: mocks.fetch, yieldProducts: mocks.products, monitoring: mocks.monitoring }, useLoad: vi.fn() }))

let scope, events, page, selection, card
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); await nextTick() }
const value = (status = '발생보고서 확인 중', available = true) => ({ incident: { incident_id: 2, status },
  workflow: { stages: [{ id: 'rca', state: status === '완료' ? 'done' : 'current' }], documents: [{ available }] },
  actions: { approve: false, analyze: false }, glance: { y: 94.002, limit: 95 } })
function start() {
  card = scope.run(() => useYieldBatchCard(selection))
  mocks.hooks.mount.forEach(fn => fn())
  return card
}
function signal() { events.dispatchEvent(new Event('focus')) }
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(10000)
  Object.values(mocks.hooks).forEach(list => { list.length = 0 })
  mocks.fetch.mockReset().mockResolvedValue(value()); mocks.products.mockClear(); mocks.monitoring.mockClear(); mocks.version = 1
  mocks.auth.ensure.mockReset().mockResolvedValue(undefined)
  Object.assign(mocks.auth, { user: { personId: 7, role: 'process' }, status: 'ready', pending: false, reloading: false, recoverable: false })
  mocks.role.value = 'process'
  mocks.route = reactive({ path: '/monitoring', query: { code: '13', batch: '851', span: '0', analysis: '1', from: '2021-01-01' } })
  selection = ref({ code: '13', batch: '851' }); scope = effectScope()
  events = new EventTarget(); page = new EventTarget(); page.hidden = false
  vi.stubGlobal('window', events); vi.stubGlobal('document', page)
})
afterEach(() => { mocks.hooks.unmount.forEach(fn => fn()); scope.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })

it('같은 배치 복귀에서 카드·단계·문서 가용성만 갱신하고 선택·query·수율은 유지한다', async () => {
  const selected = selection.value, query = { ...mocks.route.query }
  start(); await flush(); mocks.hooks.activate.forEach(fn => fn())
  expect(mocks.fetch).toHaveBeenCalledTimes(1)
  mocks.fetch.mockResolvedValueOnce(value('완료', false))
  signal(); page.dispatchEvent(new Event('visibilitychange')); events.dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(50)
  expect(mocks.fetch).toHaveBeenCalledTimes(2)
  expect(card.data.value.workflow).toMatchObject({ stages: [{ state: 'done' }], documents: [{ available: false }] })
  expect(card.data.value.glance).toEqual({ y: 94.002, limit: 95 })
  expect(card.data.value.actions).toEqual({ approve: false, analyze: false })
  expect(selection.value).toBe(selected); expect(mocks.route.query).toEqual(query)
  expect(mocks.products).not.toHaveBeenCalled(); expect(mocks.monitoring).not.toHaveBeenCalled()
})
it('겹친 복귀 신호와 조회 중 추가 신호를 각각 한 번으로 합치며 스스로 반복하지 않는다', async () => {
  start(); await flush()
  const pending = Promise.withResolvers(); mocks.fetch.mockReturnValueOnce(pending.promise)
  const before = card.data.value
  signal(); signal(); await vi.advanceTimersByTimeAsync(50)
  expect(card.data.value).toBe(before); expect(card.loading.value).toBe(false)
  expect(card.refreshing.value).toBe(true); expect(card.current.value).toBe(false)
  signal(); page.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(100)
  expect(mocks.fetch).toHaveBeenCalledTimes(2)
  pending.resolve(value('RCA 진행 중')); await flush()
  expect(card.current.value).toBe(false)
  await vi.advanceTimersByTimeAsync(50)
  expect(mocks.fetch).toHaveBeenCalledTimes(3)
  await vi.advanceTimersByTimeAsync(120000); expect(mocks.fetch).toHaveBeenCalledTimes(3)
})
it('정상 인증 재확인 중에도 새 업무 GET은 기다렸다가 같은 선택에 한 번만 보낸다', async () => {
  start(); await flush(); const checked = Promise.withResolvers()
  mocks.auth.ensure.mockReturnValue(checked.promise)
  signal(); page.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(100)
  expect(mocks.fetch).toHaveBeenCalledTimes(1)
  checked.resolve(); await flush(); await vi.advanceTimersByTimeAsync(50)
  expect(mocks.fetch).toHaveBeenCalledTimes(2)
})
it('복귀 인증에서 계정이 바뀌면 새 계정의 최초 조회 외에 옛 복귀 조회를 예약하지 않는다', async () => {
  start(); await flush(); const checked = Promise.withResolvers()
  mocks.auth.ensure.mockReturnValue(checked.promise); signal()
  mocks.auth.status = 'checking'; mocks.auth.user = { personId: 8, role: 'quality' }; mocks.role.value = 'quality'; mocks.version++; mocks.auth.status = 'ready'
  await flush(); checked.resolve(); await flush(); await vi.advanceTimersByTimeAsync(100)
  expect(mocks.fetch).toHaveBeenCalledTimes(2)
})
it('인증 재확인 중 비활성화·재활성화는 옛 복귀 콜백을 무효화한다', async () => {
  start(); await flush(); const checked = Promise.withResolvers()
  mocks.auth.ensure.mockReturnValue(checked.promise); signal()
  mocks.hooks.deactivate.forEach(fn => fn()); mocks.hooks.activate.forEach(fn => fn())
  await flush(); checked.resolve(); await flush(); await vi.advanceTimersByTimeAsync(100)
  expect(mocks.fetch).toHaveBeenCalledTimes(2)
})
it.each(['account', 'role', 'batch', 'view'])('%s 전환은 이전 요청을 취소하고 늦은 응답을 버린다', async kind => {
  const old = Promise.withResolvers(); mocks.fetch.mockReturnValueOnce(old.promise)
  start(); const signal = mocks.fetch.mock.calls[0][0].signal
  if (kind === 'account') {
    mocks.auth.status = 'checking'; mocks.auth.user = { personId: 8, role: 'quality' }; mocks.role.value = 'quality'; mocks.version++; mocks.auth.status = 'ready'
  } else if (kind === 'role') mocks.role.value = 'quality'
  else if (kind === 'batch') selection.value = { code: '17', batch: '717' }
  else mocks.route.path = '/monitoring/history'
  await flush(); expect(signal.aborted).toBe(true)
  const current = card.data.value
  old.resolve({ incident: { incident_id: 999 }, actions: { approve: true } }); await flush()
  expect(card.data.value).toBe(current); expect(card.current.value).toBe(true)
  expect(mocks.fetch).toHaveBeenCalledTimes(2)
})
it('닫힘과 화면 이탈은 예약·요청을 무효화하고 늦은 응답으로 권한을 복원하지 않는다', async () => {
  const old = Promise.withResolvers(); mocks.fetch.mockReturnValueOnce(old.promise)
  start(); const pendingSignal = mocks.fetch.mock.calls[0][0].signal
  signal(); selection.value = null
  old.resolve(value()); await flush(); await vi.advanceTimersByTimeAsync(50)
  expect(pendingSignal.aborted).toBe(true); expect(card.data.value).toBeNull(); expect(card.current.value).toBe(false)
  expect(mocks.fetch).toHaveBeenCalledTimes(1)
  selection.value = { code: '13', batch: '851' }; await flush()
  const late = Promise.withResolvers(); mocks.fetch.mockReturnValueOnce(late.promise)
  signal(); await vi.advanceTimersByTimeAsync(50)
  const signalAfterReturn = mocks.fetch.mock.calls.at(-1)[0].signal
  mocks.hooks.unmount.forEach(fn => fn()); late.resolve(value('완료')); await flush()
  expect(signalAfterReturn.aborted).toBe(true); expect(card.data.value).toBeNull()
  signal(); await vi.advanceTimersByTimeAsync(500); expect(mocks.fetch).toHaveBeenCalledTimes(3)
})
it('유지된 화면의 비활성화는 취소하고 활성화는 중복 최초 조회 없이 한 번 복구한다', async () => {
  start(); await flush(); mocks.hooks.deactivate.forEach(fn => fn()); signal()
  await vi.advanceTimersByTimeAsync(50); expect(mocks.fetch).toHaveBeenCalledTimes(1)
  mocks.hooks.activate.forEach(fn => fn()); await flush()
  expect(mocks.fetch).toHaveBeenCalledTimes(2)
})
it('같은 컴포넌트가 남은 route 이탈도 요청·예약을 취소하고 새 GET을 보내지 않는다', async () => {
  const old = Promise.withResolvers(); mocks.fetch.mockReturnValueOnce(old.promise)
  start(); const requestSignal = mocks.fetch.mock.calls[0][0].signal
  signal(); mocks.route.path = '/reports/incidents/2/incident'
  old.resolve(value('완료')); await flush(); await vi.advanceTimersByTimeAsync(50)
  expect(requestSignal.aborted).toBe(true); expect(card.data.value).toBeNull()
  expect(mocks.fetch).toHaveBeenCalledTimes(1)
  mocks.route.path = '/monitoring'; await flush(); expect(mocks.fetch).toHaveBeenCalledTimes(2)
})
it.each(['checking', 'pending', 'reloading', 'recoverable'])('인증 %s 중 업무 GET을 막고 READY 복구에서 한 번만 조회한다', async kind => {
  const old = Promise.withResolvers(); mocks.fetch.mockReturnValueOnce(old.promise)
  start(); const firstSignal = mocks.fetch.mock.calls[0][0].signal
  if (kind === 'checking') mocks.auth.status = 'checking'
  else mocks.auth[kind] = true
  signal(); events.dispatchEvent(new Event('online')); page.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(50)
  expect(firstSignal.aborted).toBe(true); expect(card.data.value).toBeNull(); expect(mocks.fetch).toHaveBeenCalledTimes(1)
  if (kind === 'checking') mocks.auth.status = 'ready'
  else mocks.auth[kind] = false
  await flush(); old.resolve(value('완료')); await flush()
  expect(mocks.fetch).toHaveBeenCalledTimes(2); expect(card.data.value.incident.status).toBe('발생보고서 확인 중')
})
it('실패는 이전 권한·완료 사본을 지우고 기존 재시도로 같은 선택을 다시 조회한다', async () => {
  start(); await flush(); const selected = selection.value
  const failure = Object.assign(new Error('GET failed'), { status: 503 }); mocks.fetch.mockRejectedValueOnce(failure)
  signal(); await vi.advanceTimersByTimeAsync(50)
  expect(card.data.value).toBeNull(); expect(card.error.value).toBe(failure); expect(card.current.value).toBe(false)
  await vi.advanceTimersByTimeAsync(120000); expect(mocks.fetch).toHaveBeenCalledTimes(2)
  await card.reload(); expect(card.error.value).toBeNull(); expect(card.current.value).toBe(true)
  expect(selection.value).toBe(selected)
})
it('숨긴 탭은 요청하지 않고 visible·bfcache 복귀를 합치며 기간 query만으로 재조회하지 않는다', async () => {
  start(); await flush(); page.hidden = true
  signal(); page.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(50)
  expect(mocks.fetch).toHaveBeenCalledTimes(1)
  page.hidden = false; page.dispatchEvent(new Event('visibilitychange'))
  events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
  await vi.advanceTimersByTimeAsync(50); expect(mocks.fetch).toHaveBeenCalledTimes(2)
  mocks.route.query.span = '6'; mocks.route.query.to = '2021-02-01'; selection.value = { ...selection.value }
  await flush(); expect(mocks.fetch).toHaveBeenCalledTimes(2)
})
