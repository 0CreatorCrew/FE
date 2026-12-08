import { expect, it } from 'vitest'
import { qaListFocus, processListFocus, revealQaList, revealProcessList } from './reportListReturn'
import { reportListScrollTop } from './reportListScroll'
import { createReportListFocus } from './reportListFocus'
import { readQaReportListQuery, qaReportListQuery, emptyQaReportFilters } from './qaReportListState'
import { readProcessReportListQuery, processReportListQuery } from './processReportListState'
import { filterQaReports } from './qaReports'
import { filterProcessReports, processReportGroups } from './processReportList'
const identity = { code: 13, batch: 851, docNo: 'RCA', submission: 'sent' }
const row = { id: 'correct', ...identity, identity, type: '수율 일탈', status: 'RCA 검토 대기', pending: true, rcaPending: true, documents: [{ docNo: 'RCA' }] }
it('같은 배치라도 제품·문서·제출이 다른 행과 불완전·중복 식별은 오인하지 않는다', () => {
  const groups = [row, ...['code', 'docNo', 'submission'].map(key => ({ ...row, id: key, identity: { ...identity, [key]: key === 'code' ? 17 : 'other' }, ...(key === 'code' ? { code: 17 } : {}) }))]
  expect(qaListFocus(groups, identity)).toBe(row)
  expect(qaListFocus(groups, { ...identity, submission: 'missing' })).toBeNull()
  expect(qaListFocus(groups, { code: 13, batch: 851, submission: 'sent' })).toBeNull()
  expect(qaListFocus([row, row], identity)).toBeNull()
  const process = processReportGroups([{ id: 'INC', code: 13, batch: 851, changed: '', status: '완료' }, { id: 'INC', code: 17, batch: 851, changed: '', status: '완료' }])
  expect(process).toHaveLength(2)
  expect(new Set(process.map(group => group.id)).size).toBe(2)
  expect(processListFocus(process, { code: 17, batch: 851, docNo: 'INC' }).code).toBe(17)
  expect(processListFocus(process, { code: 17, batch: 851, docNo: 'missing' })).toBeNull()
})
it('QA 대상에 맞는 조건·검색·정렬·기존 펼침은 보존하고 가리는 조건만 명시적으로 해제한다', () => {
  const state = { ...readQaReportListQuery(), search: 'RCA', summary: 'rcaPending', sort: 'batch', direction: 'asc', opened: ['old'],
    filters: { ...emptyQaReportFilters(), pending: true, type: ['수율 일탈'], code: ['17'], progress: ['완료'] } }
  const before = structuredClone(state), next = revealQaList(state, row)
  expect(next).toMatchObject({ search: 'RCA', summary: 'rcaPending', sort: 'batch', direction: 'asc', opened: ['old', row.id], filters: { pending: true, type: ['수율 일탈'], code: [], progress: [] } })
  expect(filterQaReports([row], next.filters, next.search, next.summary)).toEqual([row])
  expect(readQaReportListQuery(qaReportListQuery(next))).toEqual(next)
  const blocked = revealQaList({ ...state, search: 'missing', summary: 'capaPending' }, { ...row, pending: false })
  expect(blocked).toMatchObject({ search: '', summary: '', filters: { pending: false } })
  expect(state).toEqual(before)
})
it('공정 목록의 query 복원과 대상 공개도 실제 필터·선택 표시만 정규화한다', () => {
  const source = { id: 'case', code: 13, batch: 851, type: '수율 일탈', status: '완료', owner: '다른 담당자', docs: [{ id: 'INC' }], changed: '' }
  const state = readProcessReportListQuery({ search: 'missing', summary: 'rca', filters: '{"pending":true,"type":["수율 일탈"],"code":["Code 17"],"status":["RCA 진행 중"]}', opened: '["old"]', sort: 'batch', direction: 'asc' })
  const next = revealProcessList(state, source, '나')
  expect(next).toMatchObject({ search: '', summary: '', pending: false, filters: { type: ['수율 일탈'], code: [], status: [] }, opened: ['old', 'case'] })
  expect(filterProcessReports([source], next, '나')).toEqual([source])
  expect(readProcessReportListQuery(processReportListQuery(next))).toEqual(next)
  for (const filters of ['null', '[]', '"bad"', '{']) expect(() => readProcessReportListQuery({ filters })).not.toThrow()
})
it('DOM 준비 전 실패는 재시도하고 성공한 요청은 목록 갱신에서 다시 스크롤하지 않는다', () => {
  const focus = createReportListFocus(identity)
  expect(focus.take([], qaListFocus)).toBeNull()
  expect(focus.take([row], qaListFocus)).toBe(row)
  expect(focus.take([row], qaListFocus)).toBeNull()
  focus.complete(false)
  expect(focus.take([row], qaListFocus)).toBe(row)
  focus.complete(true)
  expect(focus.take([row], qaListFocus)).toBeNull()
})
it('실제 컨테이너의 현재 스크롤과 고정 헤더 높이로 행의 목표 위치를 계산한다', () => {
  expect(reportListScrollTop({ scrollTop: 500, targetTop: 300, headerBottom: 88 })).toBe(712)
  expect(reportListScrollTop({ scrollTop: 200, targetTop: 350, containerTop: 100, headerBottom: 140 })).toBe(410)
  expect(reportListScrollTop({ scrollTop: 0, targetTop: 20, headerBottom: 88 })).toBe(0)
})
