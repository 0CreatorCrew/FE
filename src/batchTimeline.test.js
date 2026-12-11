import { describe, expect, it } from 'vitest'
import { normalBatchSection, processTimelineStages, timelineStageView } from './batchTimeline'

describe('공통 진행 단계 표시', () => {
  it.each([['current', '진행 중'], ['done', '완료'], ['wait', '예정']])('확정된 %s 상태만 그대로 표시한다', (state, status) => {
    expect(timelineStageView({ id: 'rca', label: 'RCA', state })).toEqual({ id: 'rca', label: 'RCA', state, status })
  })
  it.each([null, undefined, 'failed', 'running', 'approved', 'toString'])('미확인 값 %s를 업무 완료나 예정으로 바꾸지 않는다', state => {
    expect(timelineStageView({ id: 'rca', label: 'RCA', state })).toMatchObject({ state: null, status: '기록 없음' })
  })
  it('원본 상태와 사건 정보를 변경하지 않는다', () => {
    const stage = Object.freeze({ id: 'rca', label: 'RCA', state: 'current', incidentId: 3 })
    const view = timelineStageView(stage)
    expect(view).not.toBe(stage)
    expect(stage).toEqual({ id: 'rca', label: 'RCA', state: 'current', incidentId: 3 })
  })
})

describe('공정 단계 소비 경계', () => {
  const batch = { real: true, no: 851 }
  const stages = [{ id: 'rca', label: 'RCA', state: 'current' }]
  const card = { no: '851', incident: { incident_id: 3 }, workflow: { stages } }
  it('실제 사건의 기존 lifecycle 표시를 재계산하지 않는다', () => {
    expect(processTimelineStages(batch, { data: card })).toBe(stages)
  })
  it('정상 배치와 다른 배치의 사건으로 진행 단계를 만들지 않는다', () => {
    expect(processTimelineStages(batch, { data: { ...card, incident: null } })).toEqual([])
    expect(processTimelineStages(batch, { data: { ...card, no: '852' } })).toEqual([])
    expect(processTimelineStages({ no: 850, kind: 'ok' }, null, {})).toEqual([])
  })
  it.each([{ error: new Error('조회 실패') }, { data: { ...card, workflowError: new Error('단계 실패') } }, { data: { ...card, workflow: null } }])('조회 실패·단계 부재는 완료나 예정이 아니다', override => {
    expect(processTimelineStages(batch, { data: card, ...override })).toHaveLength(4)
    expect(processTimelineStages(batch, { data: card, ...override }).every(stage => stage.state === null)).toBe(true)
  })
  it('mock 분석 완료로 QA 승인·CAPA·종결을 추론하지 않는다', () => {
    const local = { incidentIdentity: { code: '13', batch: 851 }, result: {}, analysed: true }
    expect(processTimelineStages({ no: 851, kind: 'active' }, null, local).map(stage => stage.state)).toEqual([null, null, null, null])
  })
})


describe('정상 배치의 독립 상세 영역', () => {
  const batch = { no: 850, kind: 'ok', state: 'done', yield: 98 }
  it('mock과 실제 정상 배치에 같은 영역을 사용한다', () => {
    expect(normalBatchSection(batch, null, 95)).toBe(true)
    expect(normalBatchSection({ ...batch, real: true }, { data: { no: '850', glance: { y: 98, limit: 95 }, incident: null } }, null)).toBe(true)
    expect(normalBatchSection({ ...batch, yield: 0 }, null, 0)).toBe(true)
  })
  it.each([{ kind: 'active' }, { kind: 'closed' }, { kind: 'unknown' }, { state: 'planned' }, { state: 'running' }, { yield: null }, { yield: 94 }, { incidentId: 3 }])('비정상·미측정·사건 배치는 정상으로 바꾸지 않는다: %o', extra => {
    expect(normalBatchSection({ ...batch, ...extra }, null, 95)).toBe(false)
  })
  it.each([{ loading: true }, { error: new Error('실패') }, { data: null }, { data: { no: '851' } }, { data: { no: '850', incident: { incident_id: 3, status: '완료' } } }, { data: { no: '850', workflow: { stages: [{}] } } }])('실제 조회 실패·경합·종결 사건을 보존한다: %o', extra => {
    expect(normalBatchSection({ ...batch, real: true }, { data: { no: '850' }, ...extra }, 95)).toBe(false)
  })
  it('수율이 회복돼도 기존 mock 사건과 진행 단계를 대체하지 않는다', () => {
    expect(normalBatchSection(batch, null, 95, { incidentIdentity: { batch: 850 } })).toBe(false)
    expect(normalBatchSection(batch, null, 95, { workflow: { stages: [{}] } })).toBe(false)
    expect(normalBatchSection(batch, null, null)).toBe(false)
  })
})
