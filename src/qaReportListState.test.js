import { expect, it } from 'vitest'
import { emptyQaReportFilters, normalizeQaReportFilters, readQaReportListQuery, qaReportListQuery, sameQaReportQuery } from './qaReportListState'

it('검색·요약·복수 조건·정렬·펼침 문맥을 query로 왕복하고 목록 밖 문맥도 보존한다', () => {
  const state = { search: 'CAPA-851', summary: 'capaPending', filters: { ...emptyQaReportFilters(), code: ['13', '17'], progress: ['CAPA 진행 중'] },
    sort: 'batch', direction: 'asc', opened: ['제출 건 1', '제출 건 2'] }
  const query = qaReportListQuery(state, { code: '13', batch: '851', submission: 'sent' })
  expect(readQaReportListQuery(query)).toEqual(state)
  expect(query).toMatchObject({ code: '13', batch: '851', submission: 'sent' })
  expect(sameQaReportQuery(query, qaReportListQuery(readQaReportListQuery(query), query))).toBe(true)
})
it.each(['null', '[]', '1', '"text"', '{', '{"pending":"true","kind":[null,1],"status":{}}'])('잘못된 필터 %s는 안전한 초기값으로 복원한다', value => {
  expect(normalizeQaReportFilters(value)).toEqual(emptyQaReportFilters())
  expect(readQaReportListQuery({ filters: value }).filters).toEqual(emptyQaReportFilters())
})
it('배열 query·잘못된 정렬·요약·펼침을 무시하고 선택값은 중복만 제거한다', () => {
  const query = { search: ['wrong'], summary: 'owner', sort: 'unknown', direction: 'bad', opened: '{}', filters: '{"code":["13","13","old",null]}' }
  expect(readQaReportListQuery(query)).toEqual({ search: '', summary: '', sort: 'updatedAt', direction: 'desc', opened: [], filters: { ...emptyQaReportFilters(), code: ['13', 'old'] } })
  expect(readQaReportListQuery({ opened: '["one",null,1,"one"]' }).opened).toEqual(['one'])
  expect(emptyQaReportFilters().code).not.toBe(emptyQaReportFilters().code)
})
it('같은 화면의 query 교체·초기화는 이전 선택을 남기지 않으며 정규화가 반복돼도 같다', () => {
  const previous = readQaReportListQuery({ search: '851', filters: '{"pending":true}', opened: '["old"]' })
  const next = readQaReportListQuery({ search: '13', filters: 'null' })
  expect(next.search).not.toBe(previous.search)
  expect(next.filters.pending).toBe(false)
  expect(next.opened).toEqual([])
  const once = qaReportListQuery(next), twice = qaReportListQuery(readQaReportListQuery(once))
  expect(sameQaReportQuery(once, twice)).toBe(true)
  expect(sameQaReportQuery({ search: undefined }, {})).toBe(true)
})

it('과거 종류·문서 상태·완료 카드 query를 제거하고 검색·정렬·펼침·진입 식별자는 보존한다', () => {
  const legacy = { code: '13', batch: '851', submission: 'sent', search: 'CAPA-851', sort: 'batch', direction: 'asc', opened: '["case-851"]', summary: 'capaCompleted',
    filters: JSON.stringify({ pending: true, type: ['수율 일탈'], code: ['13'], progress: ['CAPA 진행 중'], kind: ['completion'], status: ['작성 완료'] }) }
  const state = readQaReportListQuery(legacy), next = qaReportListQuery(state, legacy)
  expect(state.filters).toEqual({ pending: true, type: ['수율 일탈'], code: ['13'], progress: ['CAPA 진행 중'] })
  expect(state.summary).toBe('')
  expect(JSON.parse(next.filters)).not.toHaveProperty('kind')
  expect(JSON.parse(next.filters)).not.toHaveProperty('status')
  expect(next.summary).toBeUndefined()
  expect(next).toMatchObject({ code: '13', batch: '851', submission: 'sent', search: 'CAPA-851', sort: 'batch', direction: 'asc', opened: '["case-851"]' })
  expect(sameQaReportQuery(next, qaReportListQuery(readQaReportListQuery(next), next))).toBe(true)
  const direct = qaReportListQuery({ ...state, filters: { ...state.filters, kind: ['rca'], status: ['작성 중'] }, summary: 'completionCompleted' })
  expect(JSON.parse(direct.filters)).toEqual(state.filters)
  expect(direct.summary).toBeUndefined()
})
it('문서 조건만 있는 과거 query는 활성 필터를 남기지 않는다', () => {
  const state = readQaReportListQuery({ filters: '{"kind":["rca"],"status":["품질 담당자 검토 중"]}' })
  expect(state.filters).toEqual(emptyQaReportFilters())
})
it('최초 진입의 자동 펼침과 명시적으로 접은 query를 구분해 보존한다', () => {
  const query = { code: '13', batch: '851', submission: 'sent' }, state = readQaReportListQuery(query)
  expect(qaReportListQuery(state, query).opened).toBeUndefined()
  expect(qaReportListQuery(state, { ...query, opened: '[]' }).opened).toBe('[]')
})

it('과거 상태 선택값은 내부 값으로 유지하고 새 이름도 같은 값으로 정규화한다', () => {
  const query = { search: '851', sort: 'batch', direction: 'asc', opened: '["case"]', summary: 'rcaPending',
    filters: JSON.stringify({ pending: true, type: ['수율 일탈'], code: ['13'], progress: ['발생보고서 작성 중', '발생보고서 확인 중', 'CAPA 보고서 작성 중', '완료보고서 작성 중'] }) }
  const restored = readQaReportListQuery(query)
  expect(restored.filters.progress).toEqual(['발생보고서 확인 중', 'CAPA 보고서 작성 중', '완료보고서 작성 중'])
  const current = readQaReportListQuery({ ...query, filters: JSON.stringify({ ...restored.filters, progress: ['발생 보고서 검토 중', 'CAPA 보고서 검토 중', '완료 보고서 검토 중'] }) })
  expect(current).toEqual(restored)
  const normalized = qaReportListQuery(restored, query)
  expect(normalized).toMatchObject({ search: '851', sort: 'batch', direction: 'asc', opened: '["case"]', summary: 'rcaPending' })
  expect(JSON.parse(normalized.filters)).toEqual(restored.filters)
  expect(sameQaReportQuery(normalized, qaReportListQuery(readQaReportListQuery(normalized), normalized))).toBe(true)
})
it('제거 상태만 들어 있던 query는 상태 조건만 해제한다', () => {
  const before = { ...emptyQaReportFilters(), pending: true, type: ['수율 일탈'], code: ['13'], progress: ['발생보고서 작성 중'] }
  const state = readQaReportListQuery({ search: '851', filters: JSON.stringify(before), opened: '["case"]' })
  expect(state.filters).toEqual({ ...before, progress: [] })
  expect(state.search).toBe('851')
  expect(state.opened).toEqual(['case'])
})

it('과거 QA 진행 상태는 공통 선택값으로 복원하고 선택지에 없는 조건만 해제한다', () => {
  const query = { search: '851', sort: 'batch', direction: 'asc', summary: 'completionPending', opened: '["case"]', code: '13', batch: '851', submission: 'sent',
    filters: JSON.stringify({ pending: true, type: ['수율 일탈'], code: ['13', '17'], progress: ['RCA 검토 대기', '일탈 완료 진행 중', '일탈 완료', 'RCA 보완 요청', '보관된 제출 건'] }) }
  const state = readQaReportListQuery(query)
  expect(state.filters).toEqual({ pending: true, type: ['수율 일탈'], code: ['13', '17'], progress: ['RCA 보고서 검토 중', '완료보고서 작성 중', '완료', '보완 필요'] })
  const normalized = qaReportListQuery(state, query)
  expect(normalized).toMatchObject({ search: '851', sort: 'batch', direction: 'asc', summary: 'completionPending', opened: '["case"]', code: '13', batch: '851', submission: 'sent' })
  expect(readQaReportListQuery(normalized)).toEqual(state)
  expect(readQaReportListQuery({ filters: '{"progress":["RCA 보완 요청","보관된 제출 건"]}' }).filters.progress).toEqual(['보완 필요'])
})
