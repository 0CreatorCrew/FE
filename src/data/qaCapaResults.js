// 사례 1의 사용자 제공 문서 합성 비교 자료다. 원본 배치 자료와 승인 계획은 바꾸지 않는다.
import { PDF_PROFILE } from './reportPdf'
import { capaPlan } from './qaCapa'
import { CAPA_RESULT_STATUS, matchesCapaResult } from '../qaCapaResult'
import { CAPA_STATE } from '../qaCapa'
import { capaYieldGain, formatCapaMetric } from '../qaCapaResult'

export const CAPA_RESULT_DELAY_MS = 3000
export const CAPA_RESULT_SOURCE = 'case-1-document-synthetic-v1'
const comparison = {
  code: 13, incidentBatch: 851, afterBatch: 852, normalBatch: 850,
  interventionLabel: '밀폐 대기·이송 적용',
  source: { id: CAPA_RESULT_SOURCE, title: '사례 1 문서 합성 비교 결과', suppliedBy: 'user', normalValueOrigin: 'user-specified-mock', followupCount: 1 },
  yield: { id: 'yield', label: '조치 전후 타정 수율', unit: '%', before: 93.8, after: 98.3, limit: 95.0, normal: 96.2 },
  metrics: [
    { id: 'moisture', causeId: 'R1', label: '분말 수분 증가', unit: '%p', before: 0.6, after: 0.1, signed: true },
    { id: 'force', causeId: 'R1', label: '최대 배출력', unit: 'N', before: 230, after: 155 },
    { id: 'chipping', causeId: 'R1', label: '치핑 폐기량', unit: '정', before: 5200, after: 700 },
  ],
  exposure: { before: 25, after: 3, unit: '분' },
  moisture: { initial: 3.0, before: 3.6, after: 3.1, unit: '%' },
  conditions: { temperature: 22, humidity: 58, totalWait: 25 },
  evidence: [
    { id: 'records', label: '배치 제조기록' },
    { id: 'comparison', label: '수율 및 치핑 폐기 기록' },
    { id: 'rca', label: 'RCA 보고서' },
  ],
}

function correctiveHighlights(cause, action) {
  const source = capaPlan.causes.find(item => JSON.stringify(item.reference) === JSON.stringify(cause?.reference))
  const original = source?.actions.find(item => item.id === 'CA' && item.actionId === action?.actionId)
  return original && JSON.stringify(original) === JSON.stringify(action) ? ['밀폐 용기에 보관·이송', '투입 직전 개방'] : []
}

// 승인 원인과 조치 본문이 제공된 사례와 같은 새 승인에만 비교 결과를 예약한다.
export function prepareCapaResult(record) {
  if (!record?.identity || String(record.identity.code) !== String(comparison.code) || String(record.identity.batch) !== String(comparison.incidentBatch)) return null
  const causes = record.plan?.causes
  if (!Array.isArray(causes) || causes.length !== capaPlan.causes.length) return null
  const same = causes.every(cause => {
    const source = capaPlan.causes.find(item => JSON.stringify(item.reference) === JSON.stringify(cause.reference))
    return source && source.title === cause.title && JSON.stringify(source.actions) === JSON.stringify(cause.actions)
  })
  if (!same) return null
  const linkedComparison = structuredClone(comparison)
  if (record.source?.report?.pdfProfile === PDF_PROFILE) { linkedComparison.yield.normal = 98.4; linkedComparison.source.pdfProfile = PDF_PROFILE; linkedComparison.source.normalValueOrigin = 'pdf' }
  linkedComparison.metrics = linkedComparison.metrics.map(metric => ({ ...metric, causeId: causes.find(cause => cause.reference.id === metric.causeId)?.id }))
  return {
    delayMs: CAPA_RESULT_DELAY_MS,
    result: {
      id: `${record.runId}:result:${record.attempt}`, identity: structuredClone(record.identity), runId: record.runId,
      attempt: record.attempt, planSignature: JSON.stringify(record.plan),
      status: CAPA_RESULT_STATUS.RECEIVED, completion: CAPA_RESULT_STATUS.COMPLETED,
      comparison: linkedComparison,
      causes: causes.map(cause => ({ causeId: cause.id, actions: cause.actions.map(action => ({
        actionId: action.actionId, status: CAPA_RESULT_STATUS.COMPLETED,
        summary: action.id === 'CA' ? '밀폐 대기 및 이송을 적용하고 투입 직전에 개방했습니다.' : '승인된 유사 품목에 밀폐 대기를 적용했습니다.',
        highlights: correctiveHighlights(cause, action),
        records: [],
      })) })),
    },
  }
}

// 저장된 예정 시각을 읽어 투영한다. 새로고침·조회가 승인 시각을 다시 만들지 않는다.
export function receivedCapaResult(record, now = Date.now()) {
  const delivery = record?.mockResultDelivery
  if (record?.status !== CAPA_STATE.ACTIVE || !delivery || !Number.isFinite(delivery.dueAt) || now < delivery.dueAt) return null
  if (delivery.result?.comparison?.source?.id !== CAPA_RESULT_SOURCE || !matchesCapaResult(record, delivery.result)) return null
  if (String(record.identity.code) !== String(delivery.result.comparison.code) || String(record.identity.batch) !== String(delivery.result.comparison.incidentBatch)) return null
  const result = structuredClone(delivery.result)
  // 이번 평가 표시값만 변경한다. 기존 결과 사본과 승인 계획의 저장 바이트는 보존한다.
  if (result.comparison.source.pdfProfile !== PDF_PROFILE) result.comparison.yield.normal = comparison.yield.normal
  if (result.comparison.source.pdfProfile !== PDF_PROFILE) result.comparison.source.normalValueOrigin = 'user-specified-mock'
  result.causes = result.causes.map(cause => {
    const plan = record.plan.causes.find(item => item.id === cause.causeId)
    return { ...cause, actions: cause.actions.map(action => ({ ...action, highlights: correctiveHighlights(plan, plan.actions.find(item => item.actionId === action.actionId)) })) }
  })
  if (result.causes.some(cause => cause.actions.some(action => action.highlights.length))) result.comparison.interventionLabel = comparison.interventionLabel
  return result
}

// 실제 AI 호출이 없는 mock 초안이다. 해당 실행에 연결된 값에서만 문장을 만든다.
export function capaEvaluationDraft(record) {
  const result = record.actionResult.comparison
  if (!result) return { summary: '', opinion: '' }
  const changes = result.metrics.map(metric => `${metric.label}은 ${formatCapaMetric(metric.before, metric.unit)}에서 ${formatCapaMetric(metric.after, metric.unit)}로 변했습니다.`).join(' ')
  return {
    summary: `Batch ${result.incidentBatch}의 타정 수율 ${formatCapaMetric(result.yield.before, result.yield.unit)}와 조치 후 Batch ${result.afterBatch}의 ${formatCapaMetric(result.yield.after, result.yield.unit)}를 비교했습니다. 수율 차이는 ${formatCapaMetric(capaYieldGain(result), '%p')}입니다. ${changes}`,
    opinion: `Batch ${result.afterBatch}의 조치 결과와 관련 지표를 확인했습니다.`,
  }
}
