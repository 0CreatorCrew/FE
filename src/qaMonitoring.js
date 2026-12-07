import { reviewKey } from './reviews'
import { capaIdentity } from './qaCapa'
import { hasCapaResult } from './qaCapaResult'

export function monitoringCaseRequest(requests, query) {
  return requests.find(request => String(request.report.code) === query.code && request.id === query.submission && request.report.docNo === query.capaRcaDoc) ?? null
}
export function monitoringResultContext(request, record, query = {}) {
  if (!request || !hasCapaResult(record) || reviewKey(capaIdentity(request)) !== reviewKey(record.identity)) return null
  if (query.batch && String(query.batch) !== String(record.identity.batch) && (query.monitoringRun !== record.runId || query.monitoringResult !== record.actionResult.id)) return null
  return { identity: { ...record.identity }, runId: record.runId, resultId: record.actionResult.id, selectedBatch: query.batch ?? String(record.identity.batch) }
}
export function monitoringSelectionContext(base, context, code, batch) {
  const run = base?.products[code]?.runs.find(item => item.batches.some(value => String(value.no) === String(context?.identity?.batch)))
  if (String(context?.identity?.code) !== String(code) || !run?.batches.some(value => String(value.no) === String(batch))) return {}
  return { submission: context.identity.submission, capaRcaDoc: context.identity.docNo, monitoringRun: context.runId, monitoringResult: context.resultId }
}
// 원본 연속 생산과 과거 관측값을 보존하고 현재 사건의 수신 측정 한 점만 투영한다.
export function monitoringWithCapaResult(base, context, record) {
  const result = record?.actionResult, comparison = result?.comparison
  if (!context?.identity || !hasCapaResult(record) || reviewKey(context.identity) !== reviewKey(record.identity) ||
    context.runId !== record.runId || context.resultId !== result.id || String(comparison?.code) !== String(record.identity.code) ||
    String(comparison?.incidentBatch) !== String(record.identity.batch) || comparison?.yield?.unit !== '%' ||
    !Number.isFinite(comparison.yield.after) || comparison.yield.after < 0 || comparison.yield.after > 100) return base
  const product = base.products[record.identity.code]
  const run = product?.runs.find(item => item.batches.some(batch => String(batch.no) === String(record.identity.batch)))
  const after = run?.batches.find(batch => batch.no === comparison.afterBatch && String(batch.no) !== String(record.identity.batch))
  if (!after || after.yield != null || context.selectedBatch && !run.batches.some(batch => String(batch.no) === String(context.selectedBatch))) return base
  return { ...base, products: { ...base.products, [record.identity.code]: { ...product,
    runs: product.runs.map(item => item !== run ? item : { ...run, batches: run.batches.map(batch => batch !== after ? batch :
      { ...batch, yield: comparison.yield.after, state: 'done', measurementReceived: true }) }) } } }
}
