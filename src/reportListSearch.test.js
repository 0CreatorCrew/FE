import { expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createReportListSearch } from './reportListSearch'
import { incidentRequestQuery, incidentRouteQuery, incidentOpened, readIncidentQuery } from './incidentQuery'

const response = () => ({ items: [{ incidentId: 1 }], total: 1, limit: 20, offset: 0, summary: { total: 2 }, products: [{ code: '17' }] })
it.each(['Code 17', 'code 17', 'CODE 17', 'cOdE 17', '  code   17  '])('%s는 문서 검색어 대신 같은 제품 조건으로 서버에 전달한다', async q => {
  const read = vi.fn().mockResolvedValue(response()), search = createReportListSearch(read)
  const query = readIncidentQuery({ q, sort: 'batch', order: 'asc', offset: 40 }), signal = new AbortController().signal
  await search(query, { signal })
  expect(read).toHaveBeenCalledOnce()
  expect(read).toHaveBeenCalledWith({ ...query, q: '', product_code: ['17'] }, { signal })
  expect(incidentRequestQuery(read.mock.calls[0][0]).q).toBeUndefined()
  expect(query.q).toBe(q)
})
it.each(['717', 'INC-SIM-17-717', 'CAPA-SIM-17-717', 'Code 17 717', 'barcode 17', ''])('일반 문서·배치 검색 %s는 기존 검색 계약을 유지한다', async q => {
  const read = vi.fn().mockResolvedValue(response()), query = readIncidentQuery({ q })
  const result = await createReportListSearch(read)(query)
  expect(read.mock.calls[0][0]).toBe(query)
  expect(result).toEqual(response())
})
it('여러 제품 필터와 제품 검색은 교집합으로 처리하고 다른 필터·정렬·페이지를 보존한다', async () => {
  const read = vi.fn().mockResolvedValue(response()), query = readIncidentQuery({ q: 'code 17', product_code: ['13', '17'], status: ['완료'], display_status: ['완료'],
    incident_type: ['수율 일탈'], pending_only: true, sort: 'batch', order: 'asc', limit: 50, offset: 100 })
  await createReportListSearch(read)(query)
  expect(read.mock.calls[0][0]).toEqual({ ...query, q: '', product_code: ['17'] })
  expect(query.product_code).toEqual(['13', '17'])
})
it('제품 필터와 검색이 충돌하면 전체 제품으로 확대하지 않고 요약·제품·페이지 계약을 보존한 빈 목록을 반환한다', async () => {
  const result = response(), read = vi.fn().mockResolvedValue(result), query = readIncidentQuery({ q: 'Code 17', product_code: ['13'] })
  const filtered = await createReportListSearch(read)(query)
  expect(read.mock.calls[0][0]).toEqual({ ...query, q: '', product_code: ['13'] })
  expect(filtered).toEqual({ ...result, items: [], total: 0 })
  expect(result.items).toEqual([{ incidentId: 1 }])
  expect(filtered.summary).toBe(result.summary)
  expect(filtered.products).toBe(result.products)
})
it('제품 코드 앞자리 0을 임의로 제거하지 않는다', async () => {
  const read = vi.fn().mockResolvedValue(response())
  await createReportListSearch(read)(readIncidentQuery({ q: 'code 0017' }))
  expect(read.mock.calls[0][0].product_code).toEqual(['0017'])
})
it('화면 입력과 복귀 URL에는 원래 검색어·다중 펼침을 유지하고 동결된 query도 변형하지 않는다', async () => {
  const query = readIncidentQuery({ q: 'code 17', product_code: ['17'], sort: 'batch', order: 'asc' })
  Object.values(query).filter(Array.isArray).forEach(Object.freeze); Object.freeze(query)
  const context = incidentRouteQuery(query, ['incident:1', 'incident:2']), read = vi.fn().mockResolvedValue(response())
  await createReportListSearch(read)(query)
  expect(context.q).toBe('code 17')
  expect(incidentOpened(context)).toEqual(new Set(['incident:1', 'incident:2']))
})
it('충돌 조건에서도 서버 실패를 정상 빈 결과나 mock으로 바꾸지 않는다', async () => {
  const error = Object.assign(new Error('조회 실패'), { status: 503 }), read = vi.fn().mockRejectedValue(error)
  await expect(createReportListSearch(read)(readIncidentQuery({ q: 'code 17', product_code: ['13'] }))).rejects.toBe(error)
})
it('목록 화면은 인증 경계 안에서 검색 보완을 사용하고 입력·URL query는 기존 상태를 쓴다', () => {
  const view = readFileSync(new URL('./views/IncidentReportList.vue', import.meta.url), 'utf8')
  expect(view).toContain('authenticatedReportQuery(createReportListSearch(api.reportQuery), () => auth.ensure(), identity)')
  expect(view).toContain(':search="query.q"')
  expect(view).toContain('incidentRouteQuery(query.value, opened.value)')
})
