import { describe, expect, it } from 'vitest'
import products from './data/yieldRuns.json'
import { pickHistory } from './yieldHistory'

const nos = (got) => got.runs.map((r) => `${r.from}~${r.to}`)

describe('pickHistory', () => {
  it('기간에 걸친 끝난 연속 생산만 준다', () => {
    const got = pickHistory(products, { code: '13', from: '2020-10-22', to: '2021-01-22' })
    expect(nos(got)).toEqual(['828~837'])
    expect(got).toMatchObject({ code: '13', count: 10, below: 0, limit: 97.684 })
  })
  it('기간이 넓어지면 배치 수와 하한 아래 수가 늘어난다', () => {
    expect(pickHistory(products, { code: '13', from: '2020-07-22', to: '2021-01-22' }).count).toBe(26)
    expect(pickHistory(products, { code: '13', from: '2020-01-22', to: '2021-01-22' })).toMatchObject({ count: 43, below: 5 })
  })
  it('from을 비우면 첫 기록부터 주고 그 날짜를 돌려준다', () => {
    const got = pickHistory(products, { code: '13', to: '2021-01-22' })
    expect(got.runs).toHaveLength(12)
    expect(got.count).toBe(83)
    expect(got.from).toBe(got.runs.map((r) => r.batches[0].start.slice(0, 10)).sort()[0])
  })
  it('진행 중인 연속 생산은 넣지 않는다', () => {
    const got = pickHistory(products, { code: '13', to: '2021-01-22' })
    expect(got.runs.flatMap((r) => r.batches).every((b) => b.state === 'done')).toBe(true)
    expect(got.runs.some((r) => r.batches.some((b) => b.no === 851))).toBe(false)
  })
  it('기간에 아무것도 없으면 빈 목록과 0을 준다', () => {
    expect(pickHistory(products, { code: '13', from: '2021-01-20', to: '2021-01-22' })).toMatchObject({ runs: [], count: 0, below: 0 })
  })
  it('없는 제품은 빈 응답을 준다', () => {
    expect(pickHistory(products, { code: '99', from: '2020-01-01', to: '2021-01-22' })).toMatchObject({ runs: [], count: 0, limit: null })
    expect(pickHistory(null, {})).toMatchObject({ runs: [], count: 0 })
  })
  it('제품마다 따로 센다', () => {
    const a = pickHistory(products, { code: '17', to: '2021-01-22' }), b = pickHistory(products, { code: '23', to: '2021-01-22' })
    expect(a.limit).toBe(97.119)
    expect(b.limit).toBe(96.718)
    expect(a.count).not.toBe(b.count)
  })
})
