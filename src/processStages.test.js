import { expect, it } from 'vitest'
import { processStages } from './processStages'

const rows = (kind, flow) => processStages(kind, flow).map((s) => s.id + ':' + s.state)

it('지금 일탈인 배치는 단계가 생길 때마다 줄이 하나씩 늘어난다', () => {
  expect(rows('active', {})).toEqual(['incident:current'])
  expect(rows('active', { confirmed: true })).toEqual(['incident:done', 'rca:current'])
  expect(rows('active', { confirmed: true, analysed: true })).toEqual(['incident:done', 'rca:current'])
  expect(rows('active', { confirmed: true, sent: true })).toEqual(['incident:done', 'rca:done', 'capa:current'])
})

it('일탈이 끝난 배치는 네 단계가 모두 완료이고, 일탈이 없거나 모르는 배치는 단계 줄이 없다', () => {
  expect(rows('closed')).toEqual(['incident:done', 'rca:done', 'capa:done', 'complete:done'])
  expect(rows('ok')).toEqual([])
  expect(rows(undefined)).toEqual([])
  expect(processStages('closed').map((s) => s.label)).toEqual(['일탈 발생', 'RCA', 'CAPA', '일탈 완료'])
})
