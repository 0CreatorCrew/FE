import { afterEach, expect, it, vi } from 'vitest'
import { createReportQueryRefresh } from './reportQueryRefresh'
import { createReportQueryLoader } from './reportQueryLoader'
import { readIncidentQuery, incidentRouteQuery, incidentPageOffset } from './incidentQuery'

const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve() }
const controllers = []
const page = (query, value = 'old', total = 101) => ({ items: [{ incidentId: 1, status: '완료', updatedAt: value, documents: [{ kind: 'incident', status: value }] }],
  total, limit: query.limit, offset: query.offset, products: [], summary: { role: '공정 엔지니어', total: 105, cards: [{ count: 9 }] } })
function setup() {
  let owner = { personId: 7, role: 'process', version: 1 }
  let query = readIncidentQuery({ q: '717', display_status: ['완료', 'RCA 진행 중'], incident_type: ['수율 일탈', '수율 이상'], product_code: ['17', '13'], pending_only: true, sort: 'batch', order: 'asc', limit: 50, offset: 50 })
  const transport = vi.fn(async query => page(query)), loader = createReportQueryLoader(transport, () => owner)
  const load = vi.fn(async quiet => {
    await loader.load(readIncidentQuery(query), quiet)
    if (loader.data && !loader.loading) {
      const offset = incidentPageOffset(loader.data.total, query.limit, query.offset)
      if (offset !== query.offset) { query = { ...query, offset }; void refreshes.load() }
    }
  })
  const refreshes = createReportQueryRefresh(load, () => owner, () => readIncidentQuery(query))
  controllers.push({ dispose: () => { refreshes.dispose(); loader.dispose() } })
  return { loader, transport, refreshes, load, getQuery: () => query,
    setQuery: value => { query = readIncidentQuery(value) }, setOwner: value => { owner = value } }
}
afterEach(() => { controllers.splice(0).forEach(c => c.dispose()); vi.useRealTimers() })
it('연속 신호는 현재 조건의 조용한 GET 하나로 합치고 검색·펼침 문맥을 초기화하지 않는다', async () => {
  vi.useFakeTimers()
  const { refreshes, transport, loader, getQuery } = setup(); await refreshes.load()
  const context = incidentRouteQuery(getQuery(), ['incident:1']), before = structuredClone(getQuery())
  transport.mockImplementation(async query => page(query, 'new'))
  for (let i = 0; i < 30; i++) refreshes.refresh()
  expect(transport).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(50)
  expect(transport).toHaveBeenCalledTimes(2); expect(transport.mock.calls[1][0]).toEqual(before)
  expect(getQuery()).toEqual(before); expect(incidentRouteQuery(getQuery(), ['incident:1'])).toEqual(context)
  expect(loader.data.items[0]).toMatchObject({ status: '완료', updatedAt: 'new', documents: [{ status: 'new' }] })
  expect(loader.data.summary).toMatchObject({ total: 105, cards: [{ count: 9 }] })
})
it('진행 중 30개 신호는 취소·병렬 폭주 없이 완료 후 최신 GET 한 번으로 반영한다', async () => {
  vi.useFakeTimers()
  const { refreshes, transport } = setup(), pending = Promise.withResolvers()
  transport.mockImplementationOnce(() => pending.promise)
  const first = refreshes.load(), duplicate = refreshes.load()
  expect(first).toBe(duplicate)
  for (let i = 0; i < 30; i++) refreshes.refresh()
  await vi.advanceTimersByTimeAsync(1000)
  expect(transport).toHaveBeenCalledTimes(1); expect(transport.mock.calls[0][1].signal.aborted).toBe(false)
  pending.resolve(page(transport.mock.calls[0][0])); await first
  await vi.advanceTimersByTimeAsync(50); expect(transport).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(60000); expect(transport).toHaveBeenCalledTimes(2)
})
it('최초 신호가 GET보다 빠르면 초기 조회에 합치고 늦으면 안전한 후속 조회 하나만 예약한다', async () => {
  vi.useFakeTimers()
  const { refreshes, transport } = setup()
  refreshes.refresh(); await refreshes.load(); await vi.advanceTimersByTimeAsync(50)
  expect(transport).toHaveBeenCalledTimes(1)
  refreshes.refresh(); await vi.advanceTimersByTimeAsync(50)
  expect(transport).toHaveBeenCalledTimes(2)
})
it('quiet GET 중 새 검색·페이지가 우선하며 옛 응답과 예약 조건을 버린다', async () => {
  vi.useFakeTimers()
  const { refreshes, transport, loader, setQuery } = setup(), old = Promise.withResolvers()
  await refreshes.load(); transport.mockImplementationOnce(() => old.promise)
  refreshes.refresh(); await vi.advanceTimersByTimeAsync(50)
  refreshes.refresh(); setQuery({ q: 'new input', product_code: ['13', '17'], limit: 20, offset: 20, sort: 'updated_at' })
  await refreshes.load()
  expect(transport.mock.calls[1][1].signal.aborted).toBe(true)
  old.resolve(page(transport.mock.calls[1][0], 'late')); await flush(); await vi.advanceTimersByTimeAsync(100)
  expect(transport).toHaveBeenCalledTimes(3)
  expect(transport.mock.calls[2][0]).toMatchObject({ q: 'new input', limit: 20, offset: 20, product_code: ['13', '17'] })
  expect(loader.data.offset).toBe(20); expect(loader.data.items[0].updatedAt).toBe('old')
})
it('예약 후 조건 변경도 예약 당시가 아닌 실제 시작 시점 query로 조회한다', async () => {
  vi.useFakeTimers()
  const { refreshes, transport, setQuery } = setup(); await refreshes.load()
  refreshes.refresh(); setQuery({ q: 'typed now', pending_only: false, limit: 20, offset: 0 })
  await vi.advanceTimersByTimeAsync(50)
  expect(transport.mock.calls[1][0]).toMatchObject({ q: 'typed now', pending_only: false, limit: 20, offset: 0 })
})
it('같은 조건의 SSE 갱신 중 자료·입력·초점을 제거하는 loading으로 바꾸지 않는다', async () => {
  vi.useFakeTimers()
  const { refreshes, transport, loader } = setup(), pending = Promise.withResolvers()
  await refreshes.load(); const before = loader.data
  transport.mockImplementationOnce(() => pending.promise)
  refreshes.refresh(); await vi.advanceTimersByTimeAsync(50)
  expect(loader).toMatchObject({ loading: false, refreshing: true }); expect(loader.data).toBe(before)
  pending.resolve(page(transport.mock.calls[1][0], 'updated')); await flush()
  expect(loader).toMatchObject({ loading: false, refreshing: false })
})
it('건수 감소의 유효하지 않은 offset만 기존 페이지 규칙으로 보정한다', async () => {
  const { refreshes, transport, getQuery, loader } = setup()
  transport.mockImplementation(async query => page(query, 'less', 21))
  await refreshes.load(); await flush()
  expect(getQuery().offset).toBe(0); expect(getQuery().q).toBe('717')
  expect(transport.mock.calls.map(([q]) => q.offset)).toEqual([50, 0])
  expect(loader.data.total).toBe(21)
})
it('GET 실패를 빈 목록이나 mock 성공으로 바꾸지 않고 반복 예약하지 않는다', async () => {
  vi.useFakeTimers()
  const { refreshes, transport, loader } = setup(); await refreshes.load(); const before = loader.data
  transport.mockRejectedValueOnce(Object.assign(new Error('GET failed'), { status: 503 }))
  refreshes.refresh(); await vi.advanceTimersByTimeAsync(50)
  expect(loader.data).toBe(before); expect(loader.stale.message).toBe('GET failed')
  await vi.advanceTimersByTimeAsync(120000); expect(transport).toHaveBeenCalledTimes(2)
})
it.each(['logout', 'account', 'role', 'dispose'])('%s 후 옛 예약·늦은 GET은 새 화면을 변경하지 않는다', async kind => {
  vi.useFakeTimers()
  const { refreshes, loader, transport, setOwner } = setup(), old = Promise.withResolvers()
  transport.mockImplementationOnce(() => old.promise)
  const first = refreshes.load(); refreshes.refresh()
  if (kind === 'dispose') { refreshes.dispose(); loader.dispose() }
  else {
    setOwner(kind === 'logout' ? null : { personId: kind === 'account' ? 8 : 7, role: kind === 'role' ? 'quality' : 'process', version: 2 })
    refreshes.reset(); loader.invalidate()
  }
  old.resolve(page(transport.mock.calls[0][0], 'late')); await first; await vi.advanceTimersByTimeAsync(120000)
  expect(loader.data).toBeNull(); expect(transport).toHaveBeenCalledTimes(1)
})
