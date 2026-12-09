import { expect, it } from 'vitest'
import { reportFilterDraft, reportFilterSelection, reportListColumns, reportListDocumentColumns, reportListDate } from './reportListUi'

it('공통 필터의 임시 선택과 적용 이벤트는 원래 선택값이나 다른 역할의 상태를 변경하지 않는다', () => {
  const process = { status: ['공정 검토 중'] }, qa = { status: ['QA 검토 중'] }
  const draft = reportFilterDraft(process, 'status')
  draft.push('추가 선택')
  const event = reportFilterSelection('status', draft)
  draft.length = 0
  expect(process.status).toEqual(['공정 검토 중'])
  expect(qa.status).toEqual(['QA 검토 중'])
  expect(event).toEqual({ key: 'status', values: ['공정 검토 중', '추가 선택'] })
  expect(reportFilterDraft({}, 'code')).toEqual([])
})
it('공통 열의 시간 필드 설정이 다른 페이지의 정렬 키를 바꾸지 않는다', () => {
  const process = reportListColumns('changed'), qa = reportListColumns('updatedAt')
  expect(process.at(-1).key).toBe('changed')
  expect(qa.at(-1).key).toBe('updatedAt')
  qa[0].label = '다른 이름'
  expect(process[0].label).toBe('사건 유형')
})

it('두 역할은 같은 순서·필드·정렬 방식의 문서 열을 공유하며 설정 배열은 서로 변경하지 않는다', () => {
  const process = reportListDocumentColumns(), qa = reportListDocumentColumns()
  expect(qa).toEqual(process)
  expect(process.map(column => [column.key, column.label])).toEqual([
    ['number', '문서번호'], ['kindLabel', '보고서 종류'], ['status', '문서 상태'], ['changed', '최근 변경일'],
  ])
  expect(process.filter(column => column.numeric).map(column => column.key)).toEqual(['number', 'changed'])
  expect(process.find(column => column.key === 'kindLabel')).not.toHaveProperty('links')
  qa[0].label = '변경'; qa.push({ key: '추가' })
  expect(process).toHaveLength(4); expect(process[0].label).toBe('문서번호')
  expect(reportListColumns('changed').map(column => column.label)).toEqual(reportListColumns('updatedAt').map(column => column.label))
})
it('실제 저장 시각은 공정과 같은 표시로 변환하고 없거나 잘못된 값은 기록 없음으로 둔다', () => {
  const savedAt = Date.parse('2021-01-22T04:12:00+09:00')
  expect(reportListDate(savedAt)).toBe('2021-01-22 04:12')
  expect(reportListDate('2021.01.22 04:10')).toBe('2021-01-22 04:10')
  for (const value of [undefined, null, '', ' ', NaN, Infinity, 1e30]) expect(reportListDate(value)).toBe('기록 없음')
})
