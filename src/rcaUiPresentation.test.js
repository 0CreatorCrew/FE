import { expect, it } from 'vitest'
import { confirmedRcaItems, rcaCauseValueKind, rcaStepGroups } from './rcaUiPresentation'

it.each([
  ['R1', '채택', true], ['R2', '채택', true], ['R10', '채택', true],
  ['R1', '보류', false], ['R2', '미확인', false], ['R3', '기각', false],
  ['?', '채택', false], [null, '채택', false], ['R-', '채택', false], ['R-1', '채택', false],
  ['?', '미확인', false], [null, '보류', false], ['?', '기각', false],
])('라벨 %s·자기 판정 %s로 두 표시 목록의 포함 여부 %s를 판단한다', (id, review, visible) => {
  for (const field of ['review_status', 'reviewStatus']) {
    const item = { id, [field]: review, key: 'H1', hypothesis_code: 'H1' }
    const result = confirmedRcaItems([item], field)
    expect(result).toEqual(visible ? [item] : [])
    if (visible) expect(result[0]).toBe(item)
  }
})
it.each(['review_status', 'reviewStatus'])('%s에서 같은 라벨의 서로 다른 가설은 각자 판정하고 채택 중복을 합치지 않는다', field => {
  const rows = [
    { id: 'R1', [field]: '채택', hypothesis_code: 'H3', key: 'H3' },
    { id: 'R1', [field]: '보류', hypothesis_code: 'H6', key: 'H6' },
    { id: 'R1', [field]: '채택', hypothesis_code: 'H7', key: 'H7' },
  ]
  const before = structuredClone(rows)
  expect(confirmedRcaItems(rows, field)).toEqual([rows[0], rows[2]])
  expect(rows).toEqual(before)
})
it('원인 후보와 5 Whys를 서로 연결하거나 개수를 맞추지 않고 0개는 빈 목록으로 둔다', () => {
  const cards = [{ id: 'R2', review_status: '채택', hypothesis_codes: ['H2'] }]
  const whys = [{ id: 'R1', reviewStatus: '보류', hypothesis_code: 'H6' }]
  expect(confirmedRcaItems(cards, 'review_status')).toEqual(cards)
  expect(confirmedRcaItems(whys, 'reviewStatus')).toEqual([])
  expect(confirmedRcaItems([], 'review_status')).toEqual([])
})

it.each([[12, 'number'], [0, 'number'], ['42,173', 'number'], ['-0.25', 'number'], ['10분 / 3회 / 2개', 'text'], ['12345678901234567890', 'text'], [null, 'missing']])('값 %s는 의미를 바꾸지 않고 %s 표시를 고른다', (value, kind) => {
  expect(rcaCauseValueKind(value)).toBe(kind)
})
it.each(['done', 'failed', 'cancelled'])('%s 기록은 같은 단계의 모든 하위 로그를 보존하고 진행 중 강조를 만들지 않는다', status => {
  const steps = [1, 2, 3, 3, 3, 4, 6].map((stage, i) => ({ stage, text: `서버 기록 ${i}`, at: `시각 ${i}`, data: { hypothesis: i } }))
  const snapshot = { run: { status }, stage: 6, stage_label: '마지막 단계', steps }
  const before = JSON.stringify(snapshot), groups = rcaStepGroups(snapshot)
  expect(groups.map(group => group.stage)).toEqual([1, 2, 3, 4, 6])
  expect(groups.find(group => group.stage === 3).steps).toEqual(steps.filter(step => step.stage === 3))
  expect(groups.flatMap(group => group.steps)).toEqual(steps)
  expect(groups.every(group => !group.current)).toBe(true)
  expect(JSON.stringify(snapshot)).toBe(before)
})
it('진행 중 강조는 서버 현재 단계만 따르고 이전 단계를 완료로 만들지 않는다', () => {
  const groups = rcaStepGroups({ run: { status: 'running' }, stage: 3, stage_label: '5 Why', steps: [{ stage: 1, text: '첫 기록' }] })
  expect(groups).toMatchObject([{ stage: 1, current: false }, { stage: 3, current: true, steps: [] }])
  expect(groups[0]).not.toHaveProperty('done')
})
