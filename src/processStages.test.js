import { expect, it } from 'vitest'
import { processStages } from './processStages'

const states = (kind, flow) => processStages(kind, flow).map((s) => s.state)

it('지금 일탈인 배치는 발생 보고서 승인과 조사 보고서 보냄에 따라 한 단계씩 나아간다', () => {
  expect(states('active', {})).toEqual(['current', 'wait', 'wait', 'wait'])
  expect(states('active', { confirmed: true })).toEqual(['done', 'current', 'wait', 'wait'])
  expect(states('active', { confirmed: true, analysed: true })).toEqual(['done', 'current', 'wait', 'wait'])
  expect(states('active', { confirmed: true, sent: true })).toEqual(['done', 'done', 'current', 'wait'])
})

it('일탈이 끝난 배치는 모두 완료, 일탈이 없는 배치는 해당 없음, 모르는 배치는 기록 없음이다', () => {
  expect(states('closed')).toEqual(['done', 'done', 'done', 'done'])
  expect(states('ok')).toEqual(['none', 'none', 'none', 'none'])
  expect(states(undefined)).toEqual(['unknown', 'unknown', 'unknown', 'unknown'])
  expect(processStages('ok').map((s) => s.label)).toEqual(['일탈 발생', 'RCA', 'CAPA', '일탈 완료'])
})
