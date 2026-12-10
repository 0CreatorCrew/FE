import { expect, it } from 'vitest'
import { cascadeDelays, cascadeFilled } from './timelineCascade'

const all = (active, prev, n = 4) => Array.from({ length: n }, (_, i) => cascadeDelays(i, active, prev))

it('아무것도 없다가 채워지면 위에서 아래로 0.08초씩 늦고, 선은 표시보다 0.04초 늦다', () => {
  expect(all(3, null)).toEqual([{ dot: 0, line: 0.04 }, { dot: 0.08, line: 0.12 }, { dot: 0.16, line: 0.2 }, { dot: 0.24, line: 0.28 }])
})

it('더 아래로 늘어나면 이미 채워진 단계는 그대로 두고 앞의 끝에서부터 번진다', () => {
  expect(all(3, 1)).toEqual([{ dot: 0, line: 0 }, { dot: 0, line: 0 }, { dot: 0.08, line: 0.12 }, { dot: 0.16, line: 0.2 }])
})

it('줄어들면 아래에서 위로 돌아간다', () => {
  expect(all(1, 3)).toEqual([{ dot: 0, line: 0 }, { dot: 0, line: 0.12 }, { dot: 0.08, line: 0.04 }, { dot: 0, line: 0 }])
})

it('바뀌지 않으면 늦춤이 없다', () => {
  expect(all(2, 2)).toEqual(Array(4).fill({ dot: 0, line: 0 }))
})

it('표시는 지금 단계까지, 선은 지금 단계 앞까지 채워진다', () => {
  expect([0, 1, 2, 3].map((i) => cascadeFilled(i, 1))).toEqual([{ dot: true, line: true }, { dot: true, line: false }, { dot: false, line: false }, { dot: false, line: false }])
  expect(cascadeFilled(0, null)).toEqual({ dot: false, line: false })
})

it('모두 비워질 때는 끝에서 위로 차례로 돌아간다', () => {
  expect([0, 1, 2].map((i) => cascadeDelays(i, null, 2).dot)).toEqual([0.16, 0.08, 0])
  expect([0, 1].map((i) => cascadeDelays(i, null, 2).line)).toEqual([0.12, 0.04])
  expect(cascadeFilled(0, null)).toEqual({ dot: false, line: false })
})

it('단계가 하나뿐이면 늦춤이 없고 선도 채우지 않는다', () => {
  expect(cascadeDelays(0, 0, null)).toEqual({ dot: 0, line: 0.04 })
  expect(cascadeFilled(0, 0)).toEqual({ dot: true, line: false })
})
