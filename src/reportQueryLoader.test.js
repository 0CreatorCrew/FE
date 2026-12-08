import { afterEach, expect, it, vi } from 'vitest'
import { createReportQueryLoader } from './reportQueryLoader'
import { readIncidentQuery } from './incidentQuery'
import { http } from './http'

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const result = (incidentId = 2, changes = {}) => ({ items: [{ incidentId }], total: 1, limit: 20, offset: 0, summary: { role: '공정 엔지니어' }, products: [], ...changes })
const owner = () => ({ personId: 7, role: 'process', version: 1 })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('빠른 조건 변경은 이전 요청을 취소하고 늦은 목록·요약을 버린다', async () => {
  const first = deferred(), second = deferred(), transport = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const loader = createReportQueryLoader(transport, owner)
  const old = loader.load(readIncidentQuery({ q: 'first' })), next = loader.load(readIncidentQuery({ q: 'second' }))
  expect(transport.mock.calls[0][1].signal.aborted).toBe(true)
  second.resolve(result(8)); await next
  first.resolve(result(2)); await old
  expect(loader.data.items[0].incidentId).toBe(8)
  expect(loader.loading).toBe(false)
})
it('사용자 전환은 대기 중에도 이전 자료를 비우고 이전 계정 응답·실패를 무시한다', async () => {
  let identity = owner()
  const pending = deferred(), transport = vi.fn().mockResolvedValueOnce(result()).mockReturnValueOnce(pending.promise)
  const loader = createReportQueryLoader(transport, () => identity)
  await loader.load(readIncidentQuery())
  identity = { ...identity, personId: 8, version: 2 }
  const next = loader.load(readIncidentQuery())
  expect(loader.data).toBeNull()
  identity = null; loader.invalidate()
  pending.resolve(result(8)); await next
  expect(loader).toMatchObject({ data: null, error: null, loading: false, status: 'idle' })
})
it('같은 사용자라도 인증 세대가 바뀐 늦은 응답은 반영하지 않는다', async () => {
  let identity = owner(); const pending = deferred(), loader = createReportQueryLoader(() => pending.promise, () => identity)
  const request = loader.load(readIncidentQuery()); identity = { ...identity, version: 3 }
  pending.resolve(result()); await request
  expect(loader).toMatchObject({ data: null, loading: false, status: 'idle' })
})
it('화면 이탈은 취소하고 이후 응답과 재조회도 무시한다', async () => {
  const pending = deferred(), transport = vi.fn(() => pending.promise), loader = createReportQueryLoader(transport, owner)
  const request = loader.load(readIncidentQuery()); loader.dispose()
  expect(transport.mock.calls[0][1].signal.aborted).toBe(true)
  pending.resolve(result()); await request; await loader.load(readIncidentQuery())
  expect(loader.data).toBeNull(); expect(transport).toHaveBeenCalledOnce()
})
it.each([401, 403, 404, 422, 0])('HTTP %s·통신 실패는 오류로 끝나고 재시도할 수 있다', async status => {
  const transport = vi.fn().mockRejectedValueOnce(Object.assign(new Error('조회 실패'), { status })).mockResolvedValueOnce(result())
  const loader = createReportQueryLoader(transport, owner)
  await loader.load(readIncidentQuery()); expect(loader).toMatchObject({ data: null, loading: false, status: 'error', error: { status } })
  await loader.load(readIncidentQuery()); expect(loader).toMatchObject({ loading: false, status: 'ready' })
})
it('인증 미확정은 조회하지 않고 요약 역할·페이지 불일치는 정상 진입으로 처리하지 않는다', async () => {
  const transport = vi.fn(async () => result()), missing = createReportQueryLoader(transport, () => null)
  await missing.load(readIncidentQuery()); expect(transport).not.toHaveBeenCalled()
  for (const data of [result(2, { summary: { role: '품질 담당자' } }), result(2, { offset: 20 }), result(2, { limit: 100 })]) {
    const loader = createReportQueryLoader(async () => data, owner)
    await loader.load(readIncidentQuery()); expect(loader).toMatchObject({ data: null, loading: false, status: 'error' })
  }
})
it('시간 초과는 기존 HTTP 제한 시간으로 중단되고 로딩이 종료된다', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn((_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true }))))
  const loader = createReportQueryLoader((query, options) => http.get('/incidents', query, { ...options, timeout: 50 }), owner)
  const request = loader.load(readIncidentQuery()); await vi.advanceTimersByTimeAsync(50); await request
  expect(loader).toMatchObject({ data: null, loading: false, status: 'error', error: { status: 0, message: '서버가 제때 답하지 않았습니다' } })
})

it('하나의 병렬 조회가 실패하면 나머지도 중단하고 취소 오류 뒤 재시도를 허용한다', async () => {
  const aborted = Object.assign(new Error('취소'), { name: 'AbortError' })
  const transport = vi.fn().mockRejectedValueOnce(aborted).mockResolvedValueOnce(result())
  const loader = createReportQueryLoader(transport, owner)
  await loader.load(readIncidentQuery())
  expect(transport.mock.calls[0][1].signal.aborted).toBe(true)
  expect(loader).toMatchObject({ data: null, loading: false, status: 'error' })
  await loader.load(readIncidentQuery())
  expect(loader.status).toBe('ready')
})
