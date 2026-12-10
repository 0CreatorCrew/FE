import { afterEach, expect, it, vi } from 'vitest'
const transport = vi.hoisted(() => ({ rcaResult: vi.fn(), rcaEvidence: vi.fn(), rcaEvents: vi.fn() }))
const scopes = []
const notificationStops = []
vi.mock('./api', () => ({ api: transport }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: vi.fn() }))
vi.mock('./auth', async () => {
  const { reactive } = await import('vue')
  return { AUTH_STATE: { READY: 'ready' }, auth: reactive({ status: 'ready', user: { personId: 7, role: 'process' }, pending: false, reloading: false, recoverable: false,
    get recoveryIdentity() { return this.recoverable && this.user ? { personId: this.user.personId, role: this.user.role, version: 1 } : null }, version: () => 1 }) }
})
afterEach(() => { scopes.splice(0).forEach(scope => scope.stop()); notificationStops.splice(0).forEach(stop => stop()); vi.unstubAllEnvs(); vi.resetModules(); vi.resetAllMocks() })
async function setup(mode = 'real', withTab = false, waiting = () => false) {
  vi.stubEnv('VITE_AUTH_MODE', mode)
  const { effectScope, ref } = await import('vue')
  const { auth } = await import('./auth')
  Object.assign(auth, { status: 'ready', user: { personId: 7, role: 'process' }, pending: false, reloading: false, recoverable: false })
  const { useRcaRead } = await import('./useRcaRead')
  const id = ref(null), tab = ref(withTab ? 'method' : null), scope = effectScope()
  scopes.push(scope)
  const state = scope.run(() => useRcaRead(() => id.value, () => tab.value, { awaitingRun: waiting }))
  return { id, tab, scope, state, auth }
}
it('실제 화면 composable은 route 사건 ID로 API를 읽고 인증 해제 시 자료를 비운다', async () => {
  transport.rcaResult.mockResolvedValue({ incident_id: 9, batch: '717', run: null })
  const { id, state, auth, scope } = await setup()
  id.value = '9'; await vi.waitFor(() => expect(state.data?.result.batch).toBe('717'))
  expect(transport.rcaResult).toHaveBeenCalledWith('9', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  auth.user = null
  expect(state).toMatchObject({ data: null, loading: false })
  scope.stop()
})
it('실제 근거 화면은 route 범주를 보내며 metadata·evidence만 읽는다', async () => {
  transport.rcaResult.mockResolvedValue({ incident_id: 9, rca_id: 3, rcaNo: 'RCA', batch: '717', run: null })
  transport.rcaEvidence.mockResolvedValue({ id: 'method', table: { rows: [] } })
  const { id, state, scope } = await setup('real', true)
  id.value = '9'; await vi.waitFor(() => expect(state.data?.evidence.id).toBe('method'))
  expect(transport.rcaEvidence).toHaveBeenCalledWith('9', 'method', expect.objectContaining({ batch: '717' }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
  scope.stop()
})
it('인증 mock 설정 오류는 재시도해도 빈 정상 화면이나 실제 요청으로 바뀌지 않는다', async () => {
  const { id, state, scope } = await setup('mock')
  id.value = '9'; expect(state.error.message).toContain('VITE_AUTH_MODE=real')
  await state.reload(); expect(state.error.message).toContain('VITE_AUTH_MODE=real')
  expect(state.loading).toBe(false); expect(transport.rcaResult).not.toHaveBeenCalled()
  scope.stop()
})
const run = status => ({ run_id: '00112233-4455-6677-8899-aabbccddeeff', run_no: 2, status, started_at: '2026-12-09T00:00:00Z', finished_at: null })
const progressEvent = status => ({ type: 'progress', content: { incident_id: 9, run: run(status), stage: 1, stage_label: '자료 모으기', five_why_done: 0, five_why_total: 0, six_m: [], steps: [] } })
const resultFor = status => ({ incident_id: 9, rca_id: 3, rcaNo: 'RCA', batch: '717', run: status ? run(status) : null })
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
function mockEvents() {
  const calls = []
  transport.rcaEvents.mockImplementation((id, receive, options) => new Promise((resolve, reject) => { calls.push({ id, receive, options, resolve, reject }) }))
  return calls
}
it('717의 events 404는 run=null 저장 결과·근거를 지우거나 새 실행으로 만들지 않는다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  transport.rcaEvents.mockRejectedValue({ status: 404 })
  transport.rcaResult.mockResolvedValue(resultFor())
  transport.rcaEvidence.mockResolvedValue({ id: 'method', table: { rows: ['저장 근거'] } })
  const { id, state } = await setup('real', true)
  id.value = '9'; await vi.waitFor(() => expect(state.data?.evidence.table.rows).toEqual(['저장 근거']))
  expect(state.data.result.run).toBeNull(); expect(state.progress.snapshot).toBeNull()
  expect(state.progress.connection).toBe('missing')
  expect(transport.rcaEvents).toHaveBeenCalledTimes(1)
})
it('done이면 현재 근거까지 한 번 다시 읽고 반복 terminal과 범주 전환은 구독을 늘리지 않는다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents()
  transport.rcaResult.mockResolvedValue(resultFor())
  transport.rcaEvidence.mockImplementation(async (_id, tab) => ({ id: tab, table: { rows: [] } }))
  const { id, tab, state } = await setup('real', true)
  id.value = '9'; await vi.waitFor(() => expect(state.data?.evidence.id).toBe('method'))
  calls[0].receive(progressEvent('running'))
  expect(state.data).toBeNull()
  const before = transport.rcaResult.mock.calls.length
  transport.rcaResult.mockResolvedValue(resultFor('done'))
  calls[0].receive(progressEvent('done'))
  await vi.waitFor(() => expect(state.data?.result.run.status).toBe('done'))
  expect(transport.rcaResult).toHaveBeenCalledTimes(before + 2)
  calls[0].receive(progressEvent('done')); calls[0].resolve(); await Promise.resolve()
  expect(transport.rcaResult).toHaveBeenCalledTimes(before + 2)
  tab.value = 'machine'; await vi.waitFor(() => expect(state.data?.evidence.id).toBe('machine'))
  expect(transport.rcaEvents).toHaveBeenCalledTimes(1)
  expect(calls[0].options.signal.aborted).toBe(true)
})
it.each(['failed', 'cancelled'])('%s는 이전 결과·근거를 비우고 결과 재조회·분석 실행을 유발하지 않는다', async status => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents()
  transport.rcaResult.mockResolvedValue(resultFor())
  const { id, state } = await setup()
  id.value = '9'; await vi.waitFor(() => expect(state.data?.result.batch).toBe('717'))
  const count = transport.rcaResult.mock.calls.length
  calls[0].receive(progressEvent(status))
  expect(state).toMatchObject({ data: null, error: null, loading: false })
  expect(state.progress.snapshot.run.status).toBe(status)
  expect(transport.rcaResult).toHaveBeenCalledTimes(count)
})
it('진행 done과 다른 실행의 결과는 결과 조회 오류로 분리한다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents(); transport.rcaResult.mockResolvedValue(resultFor())
  const { id, state } = await setup()
  id.value = '9'; await vi.waitFor(() => expect(state.data).not.toBeNull())
  calls[0].receive(progressEvent('done'))
  await vi.waitFor(() => expect(state.error?.message).toContain('일치하지'))
  expect(state.progress.snapshot.run.status).toBe('done')
  expect(state.progress.connection).toBe('finished'); expect(state.data).toBeNull()
  transport.rcaResult.mockResolvedValue(resultFor('done')); await state.reload()
  expect(state.data.result.run.status).toBe('done')
})
it('done 후 늦은 결과와 구독 콜백은 로그아웃 뒤 표시되지 않는다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents(); transport.rcaResult.mockResolvedValue(resultFor())
  const { id, state, auth } = await setup('real', true)
  transport.rcaEvidence.mockResolvedValue({ id: 'method' })
  id.value = '9'; await vi.waitFor(() => expect(state.data).not.toBeNull())
  const later = deferred(); transport.rcaResult.mockReturnValue(later.promise)
  calls[0].receive(progressEvent('done')); auth.user = null
  later.resolve(resultFor('done')); calls[0].receive(progressEvent('running')); calls[0].reject({ status: 503 })
  await Promise.resolve(); await Promise.resolve()
  expect(state).toMatchObject({ data: null, error: null, loading: false })
  expect(state.progress).toMatchObject({ snapshot: null, connection: 'idle', error: null })
})
it('화면 이탈은 진행·결과 요청을 모두 취소하고 늦은 응답을 버린다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents(), later = deferred(); transport.rcaResult.mockReturnValue(later.promise)
  const { id, state, scope } = await setup()
  id.value = '9'; await vi.waitFor(() => expect(calls).toHaveLength(1))
  scope.stop(); later.resolve(resultFor()); calls[0].receive(progressEvent('done')); calls[0].resolve()
  await Promise.resolve(); await Promise.resolve()
  expect(state.data).toBeNull(); expect(calls[0].options.signal.aborted).toBe(true)
  expect(transport.rcaResult.mock.calls[0][1].signal.aborted).toBe(true)
})
it('done 뒤 결과 통신 실패는 진행 failed가 되지 않으며 이전 성공 자료도 남기지 않는다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents(); transport.rcaResult.mockResolvedValue(resultFor())
  const { id, state } = await setup()
  id.value = '9'; await vi.waitFor(() => expect(state.data).not.toBeNull())
  transport.rcaResult.mockRejectedValue({ status: 503, message: '조회 실패' })
  calls[0].receive(progressEvent('done'))
  await vi.waitFor(() => expect(state.error?.status).toBe(503))
  expect(state.progress.snapshot.run.status).toBe('done'); expect(state.data).toBeNull()
})
it('근거를 기다리던 계정이 바뀌면 이전 근거와 종료 콜백을 새 계정에 반영하지 않는다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents(), oldEvidence = deferred()
  transport.rcaResult.mockResolvedValue(resultFor())
  transport.rcaEvidence.mockResolvedValue({ id: 'method', owner: 'initial' })
  const { id, state, auth } = await setup('real', true)
  id.value = '9'; await vi.waitFor(() => expect(state.data?.evidence.owner).toBe('initial'))
  transport.rcaResult.mockResolvedValue(resultFor('done'))
  transport.rcaEvidence.mockReturnValue(oldEvidence.promise)
  calls[0].receive(progressEvent('done'))
  await vi.waitFor(() => expect(transport.rcaEvidence).toHaveBeenCalledTimes(2))
  transport.rcaResult.mockResolvedValue(resultFor())
  transport.rcaEvidence.mockResolvedValue({ id: 'method', owner: 'quality' })
  auth.user = { personId: 8, role: 'quality' }
  await vi.waitFor(() => expect(state.data?.evidence.owner).toBe('quality'))
  oldEvidence.resolve({ id: 'method', owner: 'old-process' }); calls[0].receive(progressEvent('failed')); calls[0].resolve()
  await Promise.resolve(); await Promise.resolve()
  expect(state.data.evidence.owner).toBe('quality')
  expect(state.progress.snapshot).toBeNull(); expect(transport.rcaEvents).toHaveBeenCalledTimes(2)
})
it('인증 복구 차단 중 RCA 요청·구독을 정리하고 복구 뒤 새 구독만 수락한다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents(); transport.rcaResult.mockResolvedValue(resultFor())
  const { id, state, auth } = await setup()
  id.value = '9'; await vi.waitFor(() => expect(state.data).not.toBeNull())
  auth.recoverable = true
  expect(state).toMatchObject({ data: null, loading: false, error: null })
  expect(calls[0].options.signal.aborted).toBe(true)
  const before = transport.rcaResult.mock.calls.length
  await state.reload(); expect(transport.rcaResult).toHaveBeenCalledTimes(before)
  auth.recoverable = false
  await vi.waitFor(() => expect(calls).toHaveLength(2))
  calls[0].receive(progressEvent('done')); calls[0].reject({ status: 503 })
  await vi.waitFor(() => expect(state.data).not.toBeNull())
  expect(state.progress.snapshot).toBeNull(); expect(state.progress.error).toBeNull()
})
it('전역 알림 SSE와 RCA SSE는 범주 전환·재연결·인증 복구에서 독립적으로 정리된다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const calls = mockEvents(), noticeCalls = []
  transport.rcaResult.mockResolvedValue(resultFor())
  transport.rcaEvidence.mockImplementation(async (_id, tab) => ({ id: tab }))
  const { id, tab, state, auth, scope } = await setup('real', true)
  const { createNotificationCenter } = await import('./notificationCenter')
  const { useNotificationSession } = await import('./notificationUi')
  const notices = { notificationPage: vi.fn(async () => ({ items: [{ id: 9, recipientId: 7, read: true, unread: false,
    createdAt: '2026-12-08T00:00:00Z', target: { incidentId: 1, report: 'rca' } }], unreadCount: 0, nextBeforeId: null })), notificationUnreadCount: vi.fn(async () => 0),
    notificationEvents: vi.fn((handlers, options) => new Promise((resolve, reject) => { noticeCalls.push({ handlers, options, resolve, reject }); handlers.onOpen() })) }
  const center = createNotificationCenter(notices, { live: true })
  notificationStops.push(useNotificationSession(auth, center, 'ready'))
  id.value = '9'; await vi.waitFor(() => expect(state.data?.evidence.id).toBe('method'))
  await vi.waitFor(() => expect(noticeCalls).toHaveLength(1))
  tab.value = 'machine'; await vi.waitFor(() => expect(state.data?.evidence.id).toBe('machine'))
  expect(calls).toHaveLength(1); expect(noticeCalls).toHaveLength(1)
  state.progress.reconnect(); await vi.waitFor(() => expect(calls).toHaveLength(2))
  expect(calls[0].options.signal.aborted).toBe(true); expect(noticeCalls[0].options.signal.aborted).toBe(false)
  auth.recoverable = true
  expect(calls[1].options.signal.aborted).toBe(true); expect(noticeCalls[0].options.signal.aborted).toBe(true)
  auth.recoverable = false
  await vi.waitFor(() => expect(calls).toHaveLength(3)); await vi.waitFor(() => expect(noticeCalls).toHaveLength(2))
  expect(noticeCalls[1].options.afterId).toBe(9)
  calls[0].receive(progressEvent('done')); noticeCalls[0].resolve()
  scope.stop()
  expect(calls[2].options.signal.aborted).toBe(true); expect(noticeCalls[1].options.signal.aborted).toBe(false)
  auth.user = null
  expect(noticeCalls[1].options.signal.aborted).toBe(true)
})

it('진행 중 최초 404는 소유 구독만 유한 재연결하고 화면 이탈 시 예약을 취소한다', async () => {
 vi.stubEnv('VITE_RCA_READ_API', 'real')
 vi.useFakeTimers()
 try {
  transport.rcaEvents.mockRejectedValue({ status: 404 })
  const { id, scope, state } = await setup('real', false, () => true)
  id.value = '9'
  await vi.advanceTimersByTimeAsync(0)
  expect(state.progress.connection).toBe('missing')
  expect(transport.rcaResult).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1000)
  expect(transport.rcaEvents).toHaveBeenCalledTimes(2)
  scope.stop()
  await vi.advanceTimersByTimeAsync(20000)
  expect(transport.rcaEvents).toHaveBeenCalledTimes(2)
 } finally { vi.useRealTimers() }
})
