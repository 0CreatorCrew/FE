import { beforeEach, expect, it } from 'vitest'
import { firstEntrance, nextVisit } from './entrance'

beforeEach(() => nextVisit())

it('같은 화면에서는 이름마다 처음 한 번만 움직임을 허락한다', () => {
  expect(firstEntrance('capa-yield')).toBe(true)
  expect(firstEntrance('capa-yield')).toBe(false)
  expect(firstEntrance('capa-metric:R1')).toBe(true)
  expect(firstEntrance('capa-metric:R1')).toBe(false)
})

it('화면을 바꾸면 다시 한 번 허락한다', () => {
  expect(firstEntrance('capa-yield')).toBe(true)
  nextVisit()
  expect(firstEntrance('capa-yield')).toBe(true)
  expect(firstEntrance('capa-yield')).toBe(false)
})
