import { beforeEach, expect, it } from 'vitest'
import { entranceOnce, firstEntrance, nextVisit } from './entrance'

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

it('조각별 답을 기억해 다시 물어도 바뀌지 않고, 새로 만든 쪽은 같은 방문에서 거짓을 받는다', () => {
  const first = entranceOnce('bcase-wave:851:')
  expect(first('Man')).toBe(true)
  expect(first('Man')).toBe(true)
  expect(first('Machine')).toBe(true)
  const remounted = entranceOnce('bcase-wave:851:')
  expect(remounted('Man')).toBe(false)
  expect(remounted('Method')).toBe(true)
  nextVisit()
  expect(entranceOnce('bcase-wave:851:')('Man')).toBe(true)
})
