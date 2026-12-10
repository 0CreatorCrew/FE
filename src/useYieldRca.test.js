import { afterEach, expect, it, vi } from 'vitest'
const api = vi.hoisted(() => ({ rcaResult: vi.fn(), rcaEvents: vi.fn() }))
vi.mock('./api', () => ({ api }))
vi.mock('./auth', async () => {
  const { reactive } = await import('vue')
  return { AUTH_STATE: { READY: 'ready' }, auth: reactive({ user: { personId: 7, role: 'process' }, status: 'ready', pending: false, reloading: false, recoverable: false, version: () => 1 }) }
})
const scopes = []
afterEach(() => { scopes.splice(0).forEach(s => s.stop()); vi.resetAllMocks(); vi.resetModules(); vi.unstubAllEnvs() })
const card = id => ({ code: '13', no: '851', incident: { incident_id: id, status: 'RCA 보고서 작성 중' }, workflow: { stages: [{ id: 'rca', state: 'done' }] } })
const result = id => ({ incident_id: id, rca_id: 10, batch: '851', focus: { product_code: '13' }, run: null, six: [], steps: [], cards: [] })
async function setup(mode = 'real', options = {}) {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_RCA_READ_API', mode)
  const { ref, effectScope } = await import('vue'), { auth } = await import('./auth')
  Object.assign(auth, { user: { personId: 7, role: 'process' }, status: 'ready', pending: false, reloading: false, recoverable: false })
  const { useYieldRca } = await import('./useYieldRca'), source = ref(null), scope = effectScope(); scopes.push(scope)
  api.rcaEvents.mockRejectedValue({ status: 404 }); api.rcaResult.mockImplementation(async id => result(id))
  const refreshCard = vi.fn(), joined = scope.run(() => useYieldRca(source, refreshCard, options)); return { source, joined, auth, scope, refreshCard }
}
it('실제 카드 최초 진입·같은 배치 복귀에서 RCA를 재조회하고 사건 소멸 시 지운다', async () => {
  const { source, joined } = await setup(); source.value = card(3)
  await vi.waitFor(() => expect(joined.value.result?.incident_id).toBe(3))
  const before = api.rcaResult.mock.calls.length; source.value = card(3)
  await vi.waitFor(() => expect(api.rcaResult.mock.calls.length).toBeGreaterThan(before))
  source.value = { ...card(3), incident: null }; expect(joined.value.result).toBeNull()
})
it('선택·계정 변경과 화면 이탈 뒤 늦은 결과를 버리고 READY에서 다시 읽는다', async () => {
  const { source, joined, auth, scope } = await setup(); let late
  api.rcaResult.mockImplementationOnce(() => new Promise(resolve => { late = resolve }))
  source.value = card(3); await vi.waitFor(() => expect(late).toBeTruthy())
  source.value = card(4); await vi.waitFor(() => expect(joined.value.result?.incident_id).toBe(4))
  late(result(3)); await Promise.resolve(); expect(joined.value.result.incident_id).toBe(4)
  auth.pending = true; expect(joined.value.result).toBeNull()
  auth.pending = false; await vi.waitFor(() => expect(joined.value.result?.incident_id).toBe(4))
  scope.stop(); expect(joined.value.result).toBeNull()
})
it('전용 RCA 모드가 꺼져 있으면 구형 mock·업무 요청으로 대체하지 않는다', async () => {
  const { source, joined } = await setup('mock'); source.value = card(3); await Promise.resolve()
  expect(api.rcaEvents).not.toHaveBeenCalled(); expect(api.rcaResult).not.toHaveBeenCalled()
  expect(joined.value.result).toBeNull(); expect(joined.value.rca.notice).toContain('설정')
})
it('진행 스냅샷을 소비하고 done 후 같은 실제 실행의 결과를 결합한다', async () => {
  const { source, joined, refreshCard } = await setup(); const calls = []
  api.rcaEvents.mockImplementation((id, receive, options) => new Promise(resolve => calls.push({ id, receive, options, resolve })))
  const run = status => ({ run_id: '00112233-4455-6677-8899-aabbccddeeff', run_no: 1, status, started_at: '2026-12-10T01:00:00Z', finished_at: null })
  const event = status => ({ type: 'progress', content: { incident_id: 3, run: run(status), stage: 1, stage_label: '자료 모으기', five_why_done: 0, five_why_total: 0, six_m: [], steps: [] } })
  source.value = card(3); await vi.waitFor(() => expect(calls).toHaveLength(1))
  calls[0].receive(event('running')); expect(joined.value.rca.running).toBe(true); expect(joined.value.result).toBeNull()
  api.rcaResult.mockResolvedValue({ ...result(3), run: run('done') })
  calls[0].receive(event('done'))
  await vi.waitFor(() => expect(joined.value.result?.run.status).toBe('done'))
  expect(calls[0].options.signal.aborted).toBe(true)
  expect(refreshCard).toHaveBeenCalledTimes(1)
  calls[0].receive(event('done')); expect(refreshCard).toHaveBeenCalledTimes(1)
})
it('RCA 조회 실패는 실제 오류로 보이고 카드 재조회에서 복구한다', async () => {
  const { source, joined } = await setup(); api.rcaResult.mockRejectedValueOnce(new Error('실제 조회 실패'))
  source.value = card(3); await vi.waitFor(() => expect(joined.value.rca.error?.message).toBe('실제 조회 실패'))
  expect(joined.value.result).toBeNull(); source.value = card(3)
  await vi.waitFor(() => expect(joined.value.result?.incident_id).toBe(3))
})
it('이탈 후 취소를 무시한 늦은 응답도 폐기한다', async () => {
  const { source, joined, scope } = await setup(); let late
  api.rcaResult.mockImplementationOnce(() => new Promise(resolve => { late = resolve }))
  source.value = card(3); await vi.waitFor(() => expect(late).toBeTruthy()); scope.stop()
  late(result(3)); await Promise.resolve(); expect(joined.value.result).toBeNull()
})

it('QA 외부 상태 대기·갱신·불일치·해제 모두 자식 GET/events를 열지 않는다', async () => {
  const { ref } = await import('vue'), external = ref(null)
  const owner = { personId: 8, role: 'quality', version: 1 }, reload = vi.fn()
  const { source, joined, scope } = await setup('real', { externalOnly: true, external: () => external.value, owner: () => owner })
  source.value = card(3); await Promise.resolve()
  expect(joined.value.result).toBeNull()
  external.value = { owner, identity: { incidentId: 3, code: '13', batch: '851' }, remote: { reload, data: { result: result(3) }, loading: false, error: null, progress: { snapshot: null, connection: 'missing', reconnects: 0 } } }
  expect(joined.value.result?.incident_id).toBe(3); expect(joined.value.rca.connection).toBe('missing')
  source.value = card(3); expect(joined.value.result?.incident_id).toBe(3); expect(reload).toHaveBeenCalledTimes(1)
  external.value = { ...external.value, owner: { ...owner, personId: 7 } }; expect(joined.value.result).toBeNull()
  external.value = { ...external.value, owner: { ...owner, version: 2 } }; expect(joined.value.result).toBeNull()
  external.value = { ...external.value, owner: { ...owner, role: 'process' } }; expect(joined.value.result).toBeNull()
  external.value = { ...external.value, owner, identity: { incidentId: 4, code: '13', batch: '851' } }; expect(joined.value.result).toBeNull()
  external.value = null; source.value = null; scope.stop()
  expect(api.rcaEvents).not.toHaveBeenCalled(); expect(api.rcaResult).not.toHaveBeenCalled()
})
