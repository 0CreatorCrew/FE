import { expect, it } from 'vitest'
import { withQuery } from './http'
import { INCIDENT_DISPLAY_STATUSES, readIncidentQuery, incidentRequestQuery, changeIncidentQuery, incidentRouteQuery, incidentOpened, incidentQueryError, incidentPageOffset, sameIncidentStatuses } from './incidentQuery'
import { incidentStatusFilter, incidentFilterChange, incidentFilterValues } from './incidentStatusFilter'
import { reportListStatusOptions } from './reportListStatus'
import { reportFilterDraft, reportFilterSelection } from './reportListUi'
import { reportQueryReference, reportQueryBack } from './reportQueryNavigation'

it('다중 조건은 쉼표 결합 없이 반복 쿼리로 직렬화하고 false·0과 검색 문자를 보존한다', () => {
  const path = withQuery('/incidents', incidentRequestQuery(readIncidentQuery({ status: ['RCA 진행 중', '완료'], incident_type: ['수율 이상', '수율 일탈'], product_code: ['013', '17'], q: ' INC & 851 ', pending_only: false, offset: 0 })))
  const params = new URL('http://test' + path).searchParams
  expect(params.getAll('status')).toEqual(['RCA 진행 중', '완료'])
  expect(params.getAll('incident_type')).toEqual(['수율 이상', '수율 일탈'])
  expect(params.getAll('product_code')).toEqual(['013', '17'])
  expect(params.get('q')).toBe('INC & 851')
  expect(params.get('pending_only')).toBe('false')
  expect(params.get('offset')).toBe('0')
  expect(withQuery('/incidents', { status: [], empty: null })).toBe('/incidents')
})
it.each([{ q: 'new' }, { status: ['완료'] }, { display_status: ['완료'] }, { product_code: ['13'] }, { incident_type: ['수율 일탈'] }, { pending_only: true }, { sort: 'batch' }, { order: 'asc' }, { limit: 100 }])('조건 변경 %j은 첫 페이지로 돌아간다', change => {
  expect(changeIncidentQuery(readIncidentQuery({ offset: 40 }), change).offset).toBe(0)
})
it('페이지 이동은 조회 조건을 유지하고 URL·펼친 사건을 왕복한다', () => {
  const value = changeIncidentQuery(readIncidentQuery({ status: ['완료'], product_code: '013', limit: '7' }), { offset: 14 })
  const route = incidentRouteQuery(value, ['incident:2', '851', 'incident:-1'])
  expect(readIncidentQuery(route)).toEqual(value)
  expect([...incidentOpened(route)]).toEqual(['incident:2'])
  expect(value).toMatchObject({ status: ['완료'], product_code: ['013'], limit: 7, offset: 14 })
  expect(sameIncidentStatuses(['완료', 'RCA 진행 중'], ['RCA 진행 중', '완료'])).toBe(true)
})
it.each([401, 403, 404, 422, 0])('HTTP %s 오류는 빈 목록 대신 구분되는 안내를 제공한다', status => {
  const message = incidentQueryError({ status, message: '서버 오류' })
  expect(message).toContain(({ 401: '로그인', 403: '권한', 404: 'API', 422: '조회 조건', 0: '서버 오류' })[status])
})
it('본문 안내는 로그인 중·다른 사용자·다른 사건/문서의 이전 이동 정보를 읽지 않는다', () => {
  const reference = { personId: 7, incidentId: 2, kind: 'rca', documentNo: 'RCA-X', returnTo: { path: '/reports', query: { offset: '20', product_code: ['013'], opened: ['incident:2'] } } }
  const params = { incidentId: '2', kind: 'rca' }
  expect(reportQueryReference(reference, 7, params)).toBe(reference)
  for (const [value, person, route] of [[null, undefined, params], [reference, 8, params], [reference, 7, { ...params, incidentId: '851' }], [reference, 7, { ...params, kind: 'capa' }]]) expect(reportQueryReference(value, person, route)).toBeNull()
  expect(reportQueryBack(reference, false)).toMatchObject({ path: '/reports', query: { offset: '20', product_code: ['013'], opened: ['incident:2'] } })
  expect(reportQueryBack(reference, true)).toEqual({ path: '/qa/reports' })
  expect(reportQueryBack({ returnTo: { path: 'https://outside.invalid' } }, false)).toEqual({ path: '/reports' })
})

it.each([[0, 20, 40, 0], [41, 20, 40, 40], [21, 20, 40, 20], [40, 20, 40, 20]])('전체 %s건의 사라진 페이지 위치만 보정한다', (total, limit, offset, expected) => {
  expect(incidentPageOffset(total, limit, offset)).toBe(expected)
})

it('실제 목록도 기준 UI의 순서·이름과 cols:3인 상태 선택지 7개만 제공한다', () => {
  const filter = incidentStatusFilter()
  expect(filter.cols).toBe(3)
  expect(filter.values.map(option => option.label)).toEqual(['발생 보고서 검토 중', 'RCA 진행 중', 'RCA 보고서 검토 중', 'CAPA 진행 중', 'CAPA 보고서 검토 중', '완료 보고서 검토 중', '완료'])
  expect(filter.values.some(option => ['발생보고서 작성 중', 'RCA 보고서 작성 중'].includes(option.value))).toBe(false)
})
it.each([
  ['발생보고서 확인 중', '발생 보고서 검토 중'], ['RCA 진행 중', 'RCA 진행 중'],
  ['RCA 보고서 검토 중', 'RCA 보고서 검토 중'], ['CAPA 진행 중', 'CAPA 진행 중'],
  ['CAPA 보고서 작성 중', 'CAPA 보고서 검토 중'], ['완료보고서 작성 중', '완료 보고서 검토 중'], ['완료', '완료'],
])('UI 상태 %s는 업무 status 대신 서버 display_status=%s로 요청한다', (selected, display) => {
  const change = incidentFilterChange({ key: 'status', values: [selected] })
  const query = changeIncidentQuery(readIncidentQuery({ offset: 40, q: '717' }), change)
  const params = new URL('http://test' + withQuery('/incidents', incidentRequestQuery(query))).searchParams
  expect(params.getAll('display_status')).toEqual([display])
  expect(params.has('status')).toBe(false)
  expect(query).toMatchObject({ offset: 0, q: '717' })
  expect(incidentFilterValues(query).status).toEqual([selected])
})
it('임시 다중 선택은 적용 전 서버 조건을 바꾸지 않고 전체·초기화는 status만 해제한다', () => {
  const query = readIncidentQuery({ status: ['RCA 보고서 작성 중'], product_code: ['17'], q: '717', offset: 20 })
  const values = incidentFilterValues(query), draft = reportFilterDraft(values, 'status')
  draft.push('CAPA 진행 중')
  expect(query.status).toEqual(['RCA 보고서 작성 중'])
  expect(incidentFilterChange(reportFilterSelection('status', draft))).toEqual({ display_status: ['RCA 보고서 검토 중', 'CAPA 진행 중'], status: [] })
  const reset = changeIncidentQuery(query, incidentFilterChange(reportFilterSelection('status', [])))
  expect(reset).toMatchObject({ status: [], display_status: [], offset: 0, product_code: ['17'], q: '717' })
  expect(new URL('http://test' + withQuery('/incidents', incidentRequestQuery(reset))).searchParams.has('status')).toBe(false)
  expect(incidentFilterChange({ key: 'product_code', values: ['013'] })).toEqual({ product_code: ['013'] })
})
it('카드의 정확한 서버 상태와 필터·펼침 복귀는 UI 표시 변환으로 넓히거나 변경하지 않는다', () => {
  const query = readIncidentQuery({ status: ['발생보고서 작성 중', '발생보고서 확인 중'], offset: 20 })
  expect(incidentFilterValues(query).status).toEqual(['발생보고서 확인 중'])
  expect(readIncidentQuery(incidentRouteQuery(query, ['incident:2']))).toEqual(query)
  const rca = readIncidentQuery({ status: ['RCA 보고서 작성 중'] })
  expect(incidentFilterValues(rca).status).toEqual(['RCA 보고서 검토 중'])
  expect(incidentRequestQuery(rca).status).toEqual(['RCA 보고서 작성 중'])
})

it('develop 보완 상태는 mock 선택지에 보존하고 실제 서버 필터 7개에는 섞지 않는다', () => {
  const extra = ['보완 필요', '수정 중', '재검토 중']
  expect(extra.every(value => reportListStatusOptions().some(option => option.value === value))).toBe(true)
  expect(incidentStatusFilter().values.some(option => extra.includes(option.value))).toBe(false)
  expect(incidentFilterChange({ key: 'status', values: extra }).status).toEqual([])
})

it('첫 표시 상태는 작성 중과 확인 중을 함께 포함하며 요약의 업무 상태 부분집합은 넓히지 않는다', () => {
  expect(INCIDENT_DISPLAY_STATUSES['발생 보고서 검토 중']).toEqual(['발생보고서 작성 중', '발생보고서 확인 중'])
  expect(incidentFilterValues(readIncidentQuery({ status: ['발생보고서 작성 중'] })).status).toEqual(['발생보고서 확인 중'])
  const summary = readIncidentQuery({ status: ['RCA 보고서 작성 중'] })
  expect(incidentRequestQuery(summary).status).toEqual(['RCA 보고서 작성 중'])
  expect(incidentRequestQuery(summary).display_status).toEqual([])
  const filter = changeIncidentQuery(summary, incidentFilterChange({ key: 'status', values: ['RCA 보고서 검토 중', '완료'] }))
  expect(filter).toMatchObject({ status: [], display_status: ['RCA 보고서 검토 중', '완료'] })
})
