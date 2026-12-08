import { describe, expect, it } from 'vitest'
import { prepareCapaResult, receivedCapaResult } from './data/qaCapaResults'
// 과거 사본의 저장·복원과 원래 비교값 보호는 당시 자료로 검증한다.
import { legacyR1QaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { capaIdentity, createCapaStore, CAPA_STORAGE_KEY } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { CAPA_STATE } from './qaCapa'
import { hasCapaResult, matchesCapaResult, capaCorrectivePoints, CAPA_YIELD_CHART, capaResultGroups, capaMetricRows, capaYieldGain, capaYieldPlot, capaResultDocuments } from './qaCapaResult'
import { capaApprovalButton } from './qaCapaView'
import { createQaNoticeStore, capaResultNoticeItems, qaNoticeItems, QA_NOTICE_ACTION } from './qaNotices'

import { dashboardStages, QA_STAGE } from './qaDashboard'

const request = { ...legacyR1QaSubmissions[0], review: { status: QA_REVIEW.APPROVED } }
const record = () => {
  const value = { identity: capaIdentity(request), runId: 'run-851', attempt: 1, status: CAPA_STATE.ACTIVE, plan: structuredClone(planForRequest(request)), source: { report: request.report } }
  return { ...value, actionResult: prepareCapaResult(value).result }
}

describe('수신한 CAPA 완료 결과 연결', () => {
  it('동일 실행의 결과만 두 진입 버튼과 알림에 연결하고 열람은 업무 상태를 바꾸지 않는다', () => {
    const value = record(), before = JSON.stringify(value)
    expect(capaApprovalButton({ record: value })).toEqual({ visible: true, label: '유효성 평가', primary: true, disabled: false })
    expect(capaResultNoticeItems([value], {})[0]).toMatchObject({ action: '유효성 평가', batch: value.identity.batch })
    expect(capaResultGroups(value)[0].actions.map(action => action.actionId)).toEqual(['ACT-001', 'ACT-002'])
    expect(dashboardStages(request, value).at(-1).state).toBe(QA_STAGE.WAIT)
    expect(JSON.stringify(value)).toBe(before)
  })

  it('제품·배치·문서·제출·실행·원인·조치 식별자 중 하나라도 다르면 알림·활성 버튼을 만들지 않는다', () => {
    const variants = ['code', 'batch', 'docNo', 'submission'].map(key => {
      const value = record(); value.actionResult.identity[key] = 'other'; return value
    })
    for (const change of [
      r => { r.actionResult.runId = 'other' }, r => { r.actionResult.causes[0].causeId = 'other' },
      r => { r.actionResult.causes[0].actions[0].actionId = 'other' },
      r => { r.actionResult.causes[0].actions.pop() },
      r => { r.actionResult.causes[0].actions[1] = r.actionResult.causes[0].actions[0] },
      r => { r.actionResult.causes[0].actions[0].status = 'running' },
      r => { r.actionResult.completion = null }, r => { r.actionResult.status = null },
      r => { r.actionResult.causes.push({ causeId: 'other', actions: [] }) },
      r => { r.actionResult.causes[0].actions = null },
    ]) { const value = record(); change(value); variants.push(value) }
    for (const value of variants) {
      expect(hasCapaResult(value)).toBe(false)
      expect(capaApprovalButton({ record: value }).label).toBe('조치 중')
      expect(capaResultNoticeItems([value], {})).toEqual([])
    }
  })

  it('계획 승인·시간 경과·결과 미수신은 완료로 간주하지 않으며 조회 오류 때도 활성화하지 않는다', () => {
    const value = record()
    expect(matchesCapaResult({ ...value, status: CAPA_STATE.READY }, value.actionResult)).toBe(false)
    expect(hasCapaResult({ ...value, actionResult: null, readyAt: 0 })).toBe(false)
    for (const pending of [{ loading: true }, { processing: true }, { error: '조회 실패' }])
      expect(capaApprovalButton({ record: value, ...pending }).disabled).toBe(true)
  })

  it('나중에 보기·읽음을 실행과 결과별로 복원하고 RCA 알림 기록과 분리한다', () => {
    const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
    const value = record(), notice = capaResultNoticeItems([value], {})[0], store = createQaNoticeStore(storage)
    store.mark(notice.identity, QA_NOTICE_ACTION.CLOSE)
    expect(capaResultNoticeItems([value], createQaNoticeStore(storage).list())[0]).toMatchObject({ frontClosed: true, unread: true })
    store.mark(notice.identity, QA_NOTICE_ACTION.READ)
    expect(capaResultNoticeItems([value], store.list())[0]).toMatchObject({ frontClosed: true, unread: false })
    expect(qaNoticeItems([{ ...request, review: { status: 'pending' } }], store.list())[0]).toMatchObject({ frontClosed: false, unread: true })
    value.runId = 'next'; value.actionResult.runId = 'next'
    expect(capaResultNoticeItems([value], store.list())[0]).toMatchObject({ frontClosed: false, unread: true })
    expect(request.review.status).toBe('approved')
  })
})

describe('계획 승인 이후 mock 결과 도착과 비교 자료', () => {
  function approvalStore() {
    const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
    let at = 1000
    const store = createCapaStore(storage, () => at, () => 'run-851')
    const initial = store.reserve(request).record
    store.finish(initial, planForRequest(request), 0)
    return { store, storage, values, clock: value => { at = value } }
  }

  it('성공한 승인과 예약을 한 번 저장하고 2999ms·3000ms 경계를 재조회·새 저장소에서 유지한다', () => {
    const { store, storage, values, clock } = approvalStore(), identity = capaIdentity(request)
    const ready = store.get(identity), mockResult = prepareCapaResult(ready)
    const saved = store.activate(request, ready.runId, mockResult), bytes = values.get(CAPA_STORAGE_KEY)
    expect(saved.mockResultDelivery.dueAt).toBe(4000)
    expect(receivedCapaResult(saved, 3999)).toBeNull()
    clock(3999)
    expect(receivedCapaResult(createCapaStore(storage, () => 3999).get(identity), 3999)).toBeNull()
    clock(4000)
    const received = receivedCapaResult(store.get(identity), 4000)
    expect(received).toMatchObject({ identity, runId: ready.runId, attempt: ready.attempt })
    expect(receivedCapaResult(store.get(identity), 4000)).toEqual(received)
    expect(() => store.activate(request, ready.runId, mockResult)).toThrow('최신')
    expect(values.get(CAPA_STORAGE_KEY)).toBe(bytes)
  })

  it('승인 실패는 예정 시각·완료 결과를 남기지 않고 RCA·CAPA 분석 시간으로 결과를 만들지 않는다', () => {
    const { store, storage, values } = approvalStore(), identity = capaIdentity(request), ready = store.get(identity)
    const before = new Map(values)
    storage.setItem = () => { throw new Error('승인 실패') }
    expect(() => store.activate(request, ready.runId, prepareCapaResult(ready))).toThrow('승인 실패')
    expect(receivedCapaResult(store.get(identity), Number.MAX_SAFE_INTEGER)).toBeNull()
    expect(values).toEqual(before)
  })

  it('과거 실행·다른 제출·계획 버전·변경된 승인 조치에는 지연 결과를 연결하지 않는다', () => {
    const { store } = approvalStore(), identity = capaIdentity(request), ready = store.get(identity)
    const saved = store.activate(request, ready.runId, prepareCapaResult(ready))
    for (const change of [
      r => { r.runId = 'new-run' }, r => { r.attempt++ }, r => { r.identity.submission = 'new-submission' },
      r => { r.plan.causes[0].actions[0].content = '보관된 다른 조치' },
    ]) {
      const current = structuredClone(saved); change(current)
      expect(receivedCapaResult(current, 5000)).toBeNull()
    }
    const changed = structuredClone(ready)
    changed.plan.causes[0].actions[0].content = '수정한 승인 조치'
    expect(prepareCapaResult(changed)).toBeNull()
    expect(receivedCapaResult({ ...saved, mockResultDelivery: undefined }, 5000)).toBeNull()
    expect(store.get(identity)).toEqual(saved)
  })

  it('문서 합성값·생산 관측·수분 증가·개방 노출과 총 대기를 분리하고 표시 자료에 ACT ID를 넣지 않는다', () => {
    const value = record(), comparison = value.actionResult.comparison
    expect(comparison).toMatchObject({ incidentBatch: 851, afterBatch: 852, normalBatch: 850, yield: { before: 93.8, after: 98.3, limit: 95, normal: 96.2 }, exposure: { before: 25, after: 3 }, conditions: { temperature: 22, humidity: 58, totalWait: 25 } })
    expect(comparison.metrics.map(metric => [metric.before, metric.after])).toEqual([[0.6, 0.1], [230, 155], [5200, 700]])
    expect(comparison.moisture).toMatchObject({ initial: 3, before: 3.6, after: 3.1 })
    expect(capaYieldGain(comparison)).toBe(4.5)
    expect(capaYieldPlot(comparison).points.map(point => point.value)).toEqual([96.2, 93.8, 98.3])
    expect(capaMetricRows(comparison.metrics[0], comparison).map(row => row.width)).toEqual([100, 0.1 / 0.6 * 100])
    expect(capaResultGroups(value)[0].actions.map(action => action.label)).toEqual(['CA', 'PA'])
    expect(JSON.stringify(capaResultDocuments(value))).not.toContain('ACT-')
    expect(capaResultDocuments(value)[0].sections.map(section => section.title)).toEqual(['조치 정보', '조치 이행 내역', '실행 증빙'])
    expect(value.source.report).toEqual(request.report)
  })
})

it('복수 원인·동일 종류의 복수 조치는 원인별로 구분하고 사용자 제목은 CA·PA 순번만 사용한다', () => {
  const value = record(), original = value.plan.causes[0]
  original.actions.push({ ...original.actions[0], actionId: 'ACT-another', summary: '같은 원인의 별도 조치' })
  value.plan.causes.push({ ...structuredClone(original), id: 'R2', title: '다른 원인', actions: [{ ...original.actions[0], actionId: 'ACT-second-root' }] })
  value.actionResult.planSignature = JSON.stringify(value.plan)
  value.actionResult.causes = value.plan.causes.map(cause => ({ causeId: cause.id, actions: cause.actions.map(action => ({ actionId: action.actionId, status: 'completed', summary: action.summary })) }))
  const groups = capaResultGroups(value)
  expect(groups.map(group => [group.causeId, group.actions.map(action => action.label)])).toEqual([['R1', ['CA 1', 'PA', 'CA 2']], ['R2', ['CA']]])
  expect(groups[1].actions[0].actionId).toBe('ACT-second-root')
})

it('문서 원인 R1의 현재 계획 표시 ID가 달라도 비교 지표는 실제 승인 원인 ID에 연결한다', () => {
  const value = record()
  value.plan.causes[0].id = 'confirmed-root'
  const result = prepareCapaResult(value).result
  expect(result.causes[0].causeId).toBe('confirmed-root')
  expect(result.comparison.metrics.every(metric => metric.causeId === 'confirmed-root')).toBe(true)
  expect(matchesCapaResult(value, result)).toBe(true)
})

it('기존 결과 저장 사본은 보존하면서 사용자 지정 96.2를 세 점 그래프와 평가 미리보기에 같이 투영한다', () => {
  const value = record()
  value.actionResult.comparison.yield.normal = null
  value.mockResultDelivery = { dueAt: 4000, result: value.actionResult }
  const bytes = JSON.stringify(value)
  const result = receivedCapaResult(value, 4000)
  expect(result.comparison.yield.normal).toBe(96.2)
  expect(result.comparison.source.normalValueOrigin).toBe('user-specified-mock')
  const projected = { ...value, actionResult: result }, points = capaYieldPlot(result.comparison)
  expect(points.points.map(point => point.value)).toEqual([96.2, 93.8, 98.3])
  expect(points.segments).toHaveLength(2)
  expect(JSON.stringify(capaResultDocuments(projected))).toContain('96.2%')
  expect(JSON.stringify(capaResultDocuments(projected))).not.toContain('문서 합성')
  expect(JSON.stringify(value)).toBe(bytes)
})

it('시정조치 글머리표는 같은 계획의 CA 요약을 사용하고 PA·다른 사건에 고정 문구를 복사하지 않는다', () => {
  const value = record(), before = JSON.stringify(value)
  expect(capaCorrectivePoints(value).map(point => point.text)).toEqual(['밀폐 용기에 보관·이송', '투입 직전 개방'])
  expect(JSON.stringify(value)).toBe(before)
  value.actionResult.causes[0].actions[0].highlights = ['현재 사건의 다른 시정조치']
  expect(capaCorrectivePoints(value).map(point => point.text)).toEqual(['현재 사건의 다른 시정조치'])
  value.identity.code = 17; value.actionResult.identity.code = 17
  value.mockResultDelivery = { dueAt: 0, result: value.actionResult }
  expect(receivedCapaResult(value, 5000)).toBeNull()
  expect(prepareCapaResult(value)).toBeNull()
})

it('과거 저장 결과의 조치 요약도 같은 승인 계획으로 연결하며 저장 사본은 변경하지 않는다', () => {
  const value = record()
  for (const cause of value.actionResult.causes) for (const action of cause.actions) delete action.highlights
  value.mockResultDelivery = { dueAt: 0, result: value.actionResult }
  const before = JSON.stringify(value), result = receivedCapaResult(value, 5000)
  expect(capaCorrectivePoints({ ...value, actionResult: result }).map(point => point.text)).toEqual(['밀폐 용기에 보관·이송', '투입 직전 개방'])
  expect(JSON.stringify(value)).toBe(before)
})

it('수율 강조 구간은 배치 사이에서 나누고 실제 값의 비례 좌표로 두 연결선을 만든다', () => {
  const comparison = record().actionResult.comparison, before = JSON.stringify(comparison)
  const plot = capaYieldPlot(comparison), [normal, incident, after] = plot.points
  const { left, right, top, bottom, bandTop } = CAPA_YIELD_CHART
  expect(plot.boundaryX).toBe((incident.x + after.x) / 2)
  expect(plot.bands.map(band => [band.after, band.x, band.width])).toEqual([[false, left, plot.boundaryX - left], [true, plot.boundaryX, right - plot.boundaryX]])
  expect(normal.x).toBeLessThan(plot.boundaryX)
  expect(incident.x).toBeLessThan(plot.boundaryX)
  expect(after.x).toBeGreaterThan(plot.boundaryX)
  expect(plot.segments).toEqual([
    { after: false, x1: normal.x, y1: normal.y, x2: incident.x, y2: incident.y },
    { after: true, x1: incident.x, y1: incident.y, x2: after.x, y2: after.y },
  ])
  expect((incident.y - after.y) / (comparison.yield.after - comparison.yield.before)).toBeCloseTo((bottom - top) / (plot.high - plot.low))
  expect(plot.limitY).toBeCloseTo(bottom - (95 - plot.low) / (plot.high - plot.low) * (bottom - top))
  expect(Math.min(...plot.points.map(point => point.y - 16))).toBeGreaterThan(bandTop + 18 + 14)
  expect(plot.points.every(point => point.y + 12 < bottom + 16)).toBe(true)
  expect(comparison.interventionLabel).toBe('밀폐 대기·이송 적용')
  expect(JSON.stringify(comparison)).toBe(before)
})

it('없는 배치 수율을 채우거나 연결선을 건너 이어 그리지 않는다', () => {
  const comparison = record().actionResult.comparison
  comparison.yield.normal = null
  expect(capaYieldPlot(comparison).segments.map(segment => segment.after)).toEqual([true])
  comparison.yield.before = null
  expect(capaYieldPlot(comparison).segments).toEqual([])
})

it('이행 기록은 승인 계획과 변동 항목·동일 유지 조건을 나누고 고정 문구와 배치별 열을 사용한다', () => {
  const value = record(), before = JSON.stringify(value), [document] = capaResultDocuments(value)
  const [info, implementation, evidence] = document.sections
  expect(info.body[0].rows).toContainEqual({ label: '조치 적용 배치', value: 'Batch 852' })
  expect(info.body[1].table.rows).toEqual(value.plan.causes[0].actions.map(action => [action.id, action.content]))
  expect(implementation.title).toBe('조치 이행 내역')
  expect(implementation.description).toBe('일탈 배치(Batch 851)와 CAPA 적용 후속 배치(Batch 852)의 공정·작업 조건 비교 결과입니다.')
  const [basic, changed, same] = implementation.body
  expect(basic.rows).toEqual([{ label: '조치 적용 배치', value: 'Batch 852' }])
  expect(changed.title).toBe('변동 항목')
  expect(changed.table).toEqual({ columns: ['항목', '조치 전 (Batch 851)', '조치 후 (Batch 852)', '변동량'], highlightColumn: 2, rows: [
    ['개방 노출시간', '25분', '3분', '22분 감소'], ['투입 직전 수분', '3.6%', '3.1%', '0.5%p 감소'],
  ] })
  expect(same.title).toBe('동일 유지 조건')
  expect(same.table).toEqual({ columns: ['항목', '조치 전 (Batch 851)', '조치 후 (Batch 852)'], highlightColumn: -1, rows: [
    ['총 대기시간', '25분', '25분'], ['혼합 직후 수분', '3.0%', '3.0%'], ['작업실 온도', '22°C', '22°C'], ['상대습도', '58%', '58%'],
  ] })
  expect(evidence.body[0].table.columns).toEqual(['자료명', '관련 조치', '대상 배치', '확인 가능한 기록 내용', '열람'])
  expect(evidence.body[0].table.rows.map(row => row[4].documentId)).toEqual(['records', 'comparison'])
  expect(evidence.body[0].table.rows.map(row => row[4].section)).toEqual([2, 1])
  expect(evidence.body[0].table.actionColumn).toBe(4)
  expect(evidence.body[0].table.rows.every(row => row.length === 5 && typeof row[3] === 'string')).toBe(true)
  expect(evidence.body[0].table.rows.map(row => row[4])).toEqual([{ documentId: 'records', section: 2 }, { documentId: 'comparison', section: 1 }])
  expect(JSON.stringify(evidence)).not.toContain(value.plan.causes[0].actions[0].content)
  expect(JSON.stringify(document)).not.toMatch(/ACT-|담당자|완료일|서명|검증 완료|효과 확인 완료/)
  expect(JSON.stringify(value)).toBe(before)
})

it('수율 기록의 정상 배치·하한과 변동량은 현재 결과값에서 표시하며 수분 함량 차이와 증가량을 혼동하지 않는다', () => {
  const value = record(), section = capaResultDocuments(value)[1].sections[0]
  expect(section.description).toBe('일탈 배치(Batch 851)와 조치 후속 배치(Batch 852)의 타정 수율 및 관련 지표 비교 결과입니다.')
  expect(section.body[0].rows).toEqual([
    { label: '정상 비교 배치', value: 'Batch 850' }, { label: '정상 비교 수율', value: '96.2%' }, { label: '수율 하한', value: '95%' },
  ])
  expect(section.body[1].table.rows).toEqual([
    ['타정 수율', '93.8%', '98.3%', '4.5%p 증가'], ['분말 수분 증가량', '+0.6%p', '+0.1%p', '0.5%p 감소'],
    ['최대 배출력', '230 N', '155 N', '75 N 감소'], ['치핑 폐기량', '5,200정', '700정', '4,500정 감소'],
  ])
  value.actionResult.comparison.yield.after = 92.8
  expect(capaResultDocuments(value)[1].sections[0].body[1].table.rows[0][3]).toBe('1%p 감소')
  value.actionResult.comparison.evidence = []
  expect(capaResultDocuments(value)[0].sections[2].body[0].table.rows).toEqual([])
  value.actionResult.comparison.moisture.after = null
  expect(capaResultDocuments(value)[0].sections[1].body[1].table.rows[1]).toEqual(['투입 직전 수분', '3.6%', '기록 없음', '기록 없음'])
})

it('지표별 두 막대는 같은 최댓값을 기준으로 계산하고 치핑 700정의 비율과 표시값을 보존한다', () => {
  const comparison = record().actionResult.comparison, before = JSON.stringify(comparison)
  const ratios = [0.1 / 0.6, 155 / 230, 700 / 5200]
  comparison.metrics.forEach((metric, index) => {
    const rows = capaMetricRows(metric, comparison)
    expect(rows[0].width).toBe(100)
    expect(rows[1].width).toBeCloseTo(ratios[index] * 100)
    expect(rows.map(row => row.batch)).toEqual([851, 852])
  })
  const chipping = capaMetricRows(comparison.metrics[2], comparison)
  expect(chipping.map(row => row.text)).toEqual(['5,200 정', '700 정'])
  expect(JSON.stringify(comparison)).toBe(before)
})
