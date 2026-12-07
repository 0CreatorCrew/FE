import { expect, it } from 'vitest'
import products from './data/yieldRuns.json'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, receivedCapaResult } from './data/qaCapaResults'
import { CAPA_STATE, capaIdentity } from './qaCapa'
import { monitoringWithCapaResult, monitoringResultContext, monitoringSelectionContext, monitoringCaseRequest } from './qaMonitoring'

function fixture() {
  const request = structuredClone(qaSubmissions[0])
  const record = { identity: capaIdentity(request), runId: 'current-run', attempt: 1, status: CAPA_STATE.ACTIVE, plan: planForRequest(request) }
  const delivery = prepareCapaResult(record)
  record.mockResultDelivery = { dueAt: 4000, result: delivery.result }
  return { request, record, base: { products, activeDeviations: [851] } }
}
const batches = data => data.products['13'].runs.find(run => run.batches.some(batch => batch.no === 851)).batches
it('결과 도착 전에는 미래 수율을 숨기고 수신 후 같은 연속 생산의 852만 반영한다', () => {
  const { request, record, base } = fixture(), original = JSON.stringify(base)
  record.actionResult = receivedCapaResult(record, 3999)
  expect(monitoringResultContext(request, record)).toBeNull()
  expect(monitoringWithCapaResult(base, null, record)).toBe(base)
  record.actionResult = receivedCapaResult(record, 4000)
  const context = monitoringResultContext(request, record), projected = monitoringWithCapaResult(base, context, record)
  expect(batches(projected).find(batch => batch.no === 852)).toMatchObject({ state: 'done', yield: record.actionResult.comparison.yield.after })
  expect(batches(projected).filter(batch => batch.state === 'done')).toHaveLength(3)
  expect(batches(projected).slice(0, 2)).toEqual(batches(base).slice(0, 2))
  expect(batches(projected).slice(3)).toEqual(batches(base).slice(3))
  expect(projected.products['13'].limit).toBe(base.products['13'].limit)
  expect(projected.products['17']).toBe(base.products['17'])
  expect(JSON.stringify(base)).toBe(original)
  expect(monitoringWithCapaResult(projected, context, record)).toBe(projected)
})
it('다른 사건·실행·결과·연속 생산과 단위가 다른 수신 자료는 그래프에 섞지 않는다', () => {
  const { request, record, base } = fixture(); record.actionResult = receivedCapaResult(record, 4000)
  const context = monitoringResultContext(request, record)
  for (const changed of [{ ...context, runId: 'old-run' }, { ...context, resultId: 'old-result' }, { ...context, identity: { ...context.identity, submission: 'other' } }, { ...context, selectedBatch: '100' }]) {
    expect(monitoringWithCapaResult(base, changed, record)).toBe(base)
  }
  for (const change of [r => { r.actionResult.comparison.code = 17 }, r => { r.actionResult.comparison.incidentBatch = 850 },
    r => { r.actionResult.comparison.afterBatch = 861 }, r => { r.actionResult.comparison.yield.unit = '%p' }, r => { r.actionResult.planSignature = 'old-plan' }]) {
    const wrong = structuredClone(record); change(wrong)
    expect(monitoringWithCapaResult(base, context, wrong)).toBe(base)
  }
})
it('수신 배치 선택과 새로고침은 사건·실행을 보존하고 다른 제품·이전 실행은 분리한다', () => {
  const { request, record, base } = fixture(); record.actionResult = receivedCapaResult(record, 4000)
  const context = monitoringResultContext(request, record)
  const query = { code: '13', batch: '852', ...monitoringSelectionContext(base, context, '13', 852) }
  expect(monitoringCaseRequest([request], query)).toBe(request)
  expect(monitoringResultContext(request, record, query)).toMatchObject({ selectedBatch: '852', runId: record.runId })
  expect(monitoringResultContext(request, record, { ...query, monitoringRun: 'old-run' })).toBeNull()
  expect(monitoringSelectionContext(base, context, '17', 852)).toEqual({})
  expect(monitoringSelectionContext(base, context, '13', 100)).toEqual({})
})
