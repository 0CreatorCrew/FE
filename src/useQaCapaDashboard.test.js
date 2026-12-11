import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive } from 'vue'
import { planData } from '../tools/fixtures/capaPlanWrite'

const fixture = vi.hoisted(() => ({ auth: null, get: vi.fn(), events: null, dispose: [] }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: fn => fixture.dispose.push(fn) }))
vi.mock('./authConfig', () => ({ REAL_AUTH: true }))
vi.mock('./auth', () => ({ get auth() { return fixture.auth } }))
vi.mock('./api', () => ({ api: { capaReport: (...args) => fixture.get(...args) } }))
vi.mock('./useReportEvents', () => ({ useReportEvents: (owner, changed) => { fixture.events = { owner, changed } } }))
let scope, route, record, page
const flush = async () => { for (let i = 0; i < 35; i++) await Promise.resolve(); await nextTick() }
const card = (id = 29, available = true) => ({ real: true, code: '0013', no: '851', incident: { incident_id: id, status: 'CAPA 보고서 작성 중' }, workflow: { incident_id: id, batch_no: '851', status: 'CAPA 보고서 작성 중', documents: [{ kind: 'capa', document_no: 'CAPA-plan-fixture', available }] } })
beforeEach(async () => {
  vi.useFakeTimers(); fixture.get.mockReset(); fixture.get.mockResolvedValue(planData())
  fixture.auth = reactive({ user: { personId: 8, role: 'quality' }, status: 'ready', pending: false, reloading: false, recoverable: false, version: () => 1 })
  route = reactive({ path: '/qa/monitoring', query: { code: '0013', batch: '851' } })
  record = reactive({ data: card(), loading: false, error: null, reload: vi.fn(async () => {}) })
  const { useQaCapaDashboard } = await import('./useQaCapaDashboard')
  scope = effectScope(); page = scope.run(() => useQaCapaDashboard(() => record, route)); await flush()
})
afterEach(() => { fixture.dispose.splice(0).forEach(fn => fn()); scope.stop(); vi.useRealTimers() })
it('실제 선택 카드의 사건으로 GET하고 공통 보고서에 매핑한 본문/문서 링크를 제공한다', () => {
  expect(fixture.get).toHaveBeenCalledTimes(1)
  expect(fixture.get.mock.calls[0][0]).toBe(29); expect(fixture.get.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  expect(page.state.data.causes[0].groups[0].actions[0].id).toBe('CA-R4-01')
  expect(page.targets.value.report.path).toBe('/qa/capa/incidents/29/report')
  expect(fixture.events.owner()).toMatchObject({ personId: 8, role: 'quality' })
})
it('계정/역할/인증 복구 전환 즉시 이전 본문·링크를 지우며 늦은 응답을 받지 않는다', async () => {
  let resolve; fixture.get.mockReturnValueOnce(new Promise(yes => { resolve = yes }))
  const pending = page.reload(); await flush()
  const signal = fixture.get.mock.calls.at(-1)[1].signal
  fixture.auth.recoverable = true; await flush(); expect(signal.aborted).toBe(true)
  resolve(planData()); await pending; await flush()
  expect(page.state.data).toBeNull(); expect(page.targets.value).toEqual({}); expect(fixture.events.owner()).toBeNull()
  fixture.auth.recoverable = false; fixture.auth.user = { personId: 7, role: 'process' }; await flush()
  expect(page.state.data).toBeNull(); expect(page.identity.value).toBeNull()
})
it('CAPA 미생성은 계획 작성 상태로 표시하고 실제 변경 신호 후 생성된 문서를 조회한다', async () => {
  record.data = card(29, false); await flush(); fixture.get.mockClear()
  expect(page.state.phase).toBe('writing'); expect(page.state.data).toBeNull(); expect(fixture.get).not.toHaveBeenCalled()
  record.reload.mockImplementationOnce(async () => { record.data = card() })
  fixture.events.changed(); await vi.advanceTimersByTimeAsync(55); await flush()
  expect(fixture.get).toHaveBeenCalledTimes(1); expect(page.state.phase).toBe('ready')
})
it.each([403, 404, 500])('문서 존재 표시 후 HTTP%s 오류를 mock/작성 성공으로 대체하지 않는다', async status => {
  fixture.get.mockRejectedValueOnce(Object.assign(new Error('실제 조회 오류'), { status }))
  await page.reload(); expect(page.state.phase).toBe('error'); expect(page.state.error.status).toBe(status)
  expect(page.state.data).toBeNull(); expect(page.targets.value).toEqual({})
})
it('다른 사건 또는 배치 응답은 본문/권한으로 사용하지 않는다', async () => {
  const wrong = planData(); wrong.incident_id = 1; fixture.get.mockResolvedValueOnce(wrong)
  await page.reload(); expect(page.state.phase).toBe('error'); expect(page.state.data).toBeNull()
  record.data = { ...card(), no: '717' }; await flush(); expect(page.identity.value).toBeNull()
})

it('A가 받은 같은 사건 CAPA 본문을 소비하고 중복 GET을 만들지 않는다', async () => {
  fixture.get.mockClear(); record.data = { ...card(), capaExpected: true, capa: planData() }; await flush()
  expect(page.state.phase).toBe('ready'); expect(page.state.data.causes[0].id).toBe('R4'); expect(fixture.get).not.toHaveBeenCalled()
})
it('문서 미생성 단계의 코드 없는 404는 대기이며 문서 존재 후 404는 오류로 유지한다', async () => {
  fixture.get.mockClear()
  record.data = { ...card(29, false), capaExpected: true, capa: null, capaError: Object.assign(new Error('찾을 수 없습니다'), { status: 404 }) }
  await flush()
  expect(page.state.phase).toBe('writing'); expect(page.state.error).toBeNull()
  expect(fixture.get).not.toHaveBeenCalled()
  record.data = { ...card(), capaExpected: true, capa: null, capaError: Object.assign(new Error('찾을 수 없습니다'), { status: 404 }) }
  await flush(); expect(page.state.phase).toBe('error')
})


it('같은 사건 배경 갱신은 본문을 비우지 않고 상태 확인 전 업무 동작을 잠근다', async () => {
  const before = page.state.data, targets = page.targets.value
  record.current = false; record.refreshing = true
  await flush()
  expect(page.state.data).toBe(before)
  expect(page.state.loading).toBe(true)
  expect(page.identity.value).toBeNull()
  expect(page.targets.value).toEqual(targets)
  record.current = true; record.refreshing = false
  await flush()
  expect(page.state.data.report.incident_id).toBe(29)
  expect(page.state.loading).toBe(false)
})
it('같은 사건의 CAPA 재조회 대기에도 본문을 유지하고 실패는 숨기지 않는다', async () => {
  const before = page.state.data, pending = Promise.withResolvers()
  fixture.get.mockReturnValueOnce(pending.promise)
  const job = page.reload(); await flush()
  expect(page.state.data).toBe(before)
  expect(page.state.loading).toBe(true)
  pending.reject(new Error('실제 조회 실패')); await job
  expect(page.state.error.message).toBe('실제 조회 실패')
  expect(page.state.data).toBeNull()
})
