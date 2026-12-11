import { expect, it } from 'vitest'
import { qaBatchDetailMode } from './qaBatchDetail'
const lookup = { current: true, incident: null }
it('실제 사건 없음이 확인됐을 때만 공정 상세를 사용한다', () => {
  expect(qaBatchDetailMode({ data: { incident: null } })).toBe('plain')
  expect(qaBatchDetailMode({ data: {} })).toBe('incident')
  expect(qaBatchDetailMode({ data: null })).toBe('missing')
})
it('수율이 회복되거나 종결돼도 사건이 있으면 업무 타임라인을 보존한다', () => {
  for (const status of ['완료', 'CAPA 진행 중']) expect(qaBatchDetailMode({ data: { incident: { incident_id: 1, status }, glance: { y: 99 } } })).toBe('incident')
})
it('카드 또는 lifecycle 실패를 사건 없음으로 바꾸지 않는다', () => {
  expect(qaBatchDetailMode({ error: new Error('조회 실패'), data: { incident: null } })).toBe('error')
  expect(qaBatchDetailMode({ data: { incident: null, workflowError: new Error('실패') } })).toBe('error')
  expect(qaBatchDetailMode({ loading: true, data: { incident: null } })).toBe('loading')
  expect(qaBatchDetailMode({ current: false, error: new Error('조회 실패') })).toBe('error')
})
it('mock 사건과 QA 제출본을 확인하며 수율은 판정에 사용하지 않는다', () => {
  expect(qaBatchDetailMode(null, null, lookup)).toBe('plain')
  expect(qaBatchDetailMode(null, {}, lookup)).toBe('incident')
  expect(qaBatchDetailMode(null, null, { ...lookup, incident: { docNo: 'INC' } })).toBe('incident')
})
it('mock 로딩·실패·계정/배치 전환의 이전 응답을 구분한다', () => {
  expect(qaBatchDetailMode(null, null, { ...lookup, loading: true })).toBe('loading')
  expect(qaBatchDetailMode(null, null, { ...lookup, error: new Error('실패') })).toBe('error')
  expect(qaBatchDetailMode(null, null, { ...lookup, current: false })).toBe('loading')
})

it('동일 배치 재조회 중에는 기존 사건/정상 상세를 유지한다', () => {
  expect(qaBatchDetailMode({ current: false, refreshing: true, data: { incident: { incident_id: 5 } } })).toBe('incident')
  expect(qaBatchDetailMode({ current: false, refreshing: true, data: { incident: null } })).toBe('plain')
  expect(qaBatchDetailMode({ current: false, data: null })).toBe('loading')
})
