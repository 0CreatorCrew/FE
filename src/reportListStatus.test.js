import { expect, it } from 'vitest'
import { STATUSES } from './status'
import { normalizeReportListStatuses, reportListStatusLabel, reportListStatusValue, reportListStatusOptions } from './reportListStatus'

it('선택지에서 작성 중 하나만 제외하고 나머지 내부 값·순서와 새 표시명을 유지한다', () => {
  const before = [...STATUSES], options = reportListStatusOptions(STATUSES)
  expect(options.map(item => item.label)).toEqual(['발생 보고서 검토 중', 'RCA 진행 중', 'RCA 보고서 검토 중', '보완 필요', '수정 중', '재검토 중', 'CAPA 진행 중', 'CAPA 보고서 검토 중', '완료 보고서 검토 중', '완료'])
  expect(options.map(item => item.value)).toEqual(['발생보고서 확인 중', 'RCA 진행 중', 'RCA 보고서 검토 중', '보완 필요', '수정 중', '재검토 중', 'CAPA 진행 중', 'CAPA 보고서 작성 중', '완료보고서 작성 중', '완료'])
  expect(STATUSES).toEqual(before)
})
it.each([
  ['발생보고서 확인 중', '발생 보고서 검토 중'],
  ['CAPA 보고서 작성 중', 'CAPA 보고서 검토 중'],
  ['완료보고서 작성 중', '완료 보고서 검토 중'],
])('이전 값 %s와 새 표시명 %s를 같은 내부 값으로 복원한다', (value, label) => {
  expect(reportListStatusLabel(value)).toBe(label)
  expect(reportListStatusLabel(label)).toBe(label)
  expect(reportListStatusValue(label)).toBe(value)
  expect(normalizeReportListStatuses([value, label])).toEqual([value])
})
it('복수 선택의 제거 조건만 해제하고 전체·빈 값 및 나머지 상태는 유지한다', () => {
  const selected = ['발생보고서 작성 중', 'RCA 진행 중', 'CAPA 보고서 검토 중', 'CAPA 보고서 작성 중']
  expect(normalizeReportListStatuses(selected)).toEqual(['RCA 진행 중', 'CAPA 보고서 작성 중'])
  expect(normalizeReportListStatuses(['발생보고서 작성 중'])).toEqual([])
  expect(normalizeReportListStatuses([])).toEqual([])
  expect(normalizeReportListStatuses(null)).toEqual([])
  expect(normalizeReportListStatuses(['RCA 검토 대기', null, 1, ''])).toEqual([])
  expect(reportListStatusLabel('발생보고서 작성 중')).toBe('발생보고서 작성 중')
  expect(normalizeReportListStatuses(['constructor', '__proto__'])).toEqual([])
})
