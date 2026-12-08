import { expect, it } from 'vitest'
import { reportTocHeight } from './useReportToc'

it('목차 상단부터 화면 하단의 공통 여백까지 남은 높이를 사용한다', () => {
  expect(reportTocHeight(900, 200, 16)).toBe(684)
  expect(reportTocHeight(900, 16, 16)).toBe(868)
})
it('스크롤·낮은 화면·아직 보이지 않는 목차에서도 음수 높이나 문서 전체 높이를 사용하지 않는다', () => {
  expect(reportTocHeight(500, -200, 16)).toBe(468)
  expect(reportTocHeight(320, 280, 16)).toBe(24)
  expect(reportTocHeight(320, 500, 16)).toBe(0)
})
