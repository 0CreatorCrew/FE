import { beforeEach, expect, it } from 'vitest'
import { askChartReplay, chartReplay, leaveChart, shouldPlayChart } from './chartReplay'

beforeEach(() => { chartReplay.played = null })

it('같은 화면과 같은 조건이면 그래프를 한 번만 편다', () => {
  expect(shouldPlayChart('["/monitoring","13",null,null]')).toBe(true)
  expect(shouldPlayChart('["/monitoring","13",null,null]')).toBe(false)
})
it('제품이나 달이 바뀌면 다시 편다', () => {
  shouldPlayChart('["/monitoring","13",null,null]')
  expect(shouldPlayChart('["/monitoring","17",null,null]')).toBe(true)
})
it('다른 화면으로 떠났다가 오면 다시 펴고, 같은 주소 안에서 다시 그려진 것이면 펴지 않는다', () => {
  shouldPlayChart('k')
  leaveChart('/monitoring', '/monitoring')
  expect(shouldPlayChart('k')).toBe(false)
  leaveChart('/monitoring', '/reports')
  expect(shouldPlayChart('k')).toBe(true)
})
it('알림에서 확인하러 오면 요청 횟수가 하나 는다', () => {
  const before = chartReplay.asked
  askChartReplay()
  expect(chartReplay.asked).toBe(before + 1)
})
