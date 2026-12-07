import { CAPA_STATE, capaPath } from './qaCapa'
import { reviewKey } from './reviews'
import { reportNavigationState } from './qaReportNavigation'

export const CAPA_RESULT_STATUS = { RECEIVED: 'received', COMPLETED: 'completed' }

// 결과는 같은 제출·실행의 모든 조치가 완료됐다는 수신 자료가 있을 때만 연결한다.
export function matchesCapaResult(record, result) {
  if (record?.status !== CAPA_STATE.ACTIVE || !record.plan || !result?.identity || !record.identity) return false
  if (reviewKey(record.identity) !== reviewKey(result.identity) || record.runId !== result.runId || !result.id) return false
  if (result.attempt != null && (result.attempt !== record.attempt || result.planSignature !== JSON.stringify(record.plan))) return false
  if (result.status !== CAPA_RESULT_STATUS.RECEIVED || result.completion !== CAPA_RESULT_STATUS.COMPLETED) return false
  const causes = record.plan.causes ?? []
  if (!Array.isArray(result.causes) || result.causes.length !== causes.length || causes.some(cause => cause.missing)) return false
  if (new Set(result.causes.map(cause => cause.causeId)).size !== causes.length) return false
  if (result.causes.some(cause => !causes.some(item => item.id === cause.causeId) || !Array.isArray(cause.actions))) return false
  const expected = causes.flatMap(cause => (cause.actions ?? []).map(action => [cause.id, action.actionId]))
  const received = (result.causes ?? []).flatMap(cause => (cause.actions ?? []).map(action => [cause.causeId, action.actionId, action.status]))
  if (!expected.length || expected.some(([, action]) => !action) || expected.length !== received.length) return false
  const keys = received.map(([cause, action]) => JSON.stringify([cause, action]))
  return new Set(keys).size === keys.length && expected.every(([cause, action]) =>
    received.some(([owner, id, status]) => owner === cause && id === action && status === CAPA_RESULT_STATUS.COMPLETED))
}

export const hasCapaResult = record => matchesCapaResult(record, record?.actionResult)
export const capaEvaluationPath = (identity, runId) => `${capaPath(identity)}/evaluation/${encodeURIComponent(runId)}`
export const capaEvaluationTarget = (record, query = {}, state = {}) => ({ path: capaEvaluationPath(record.identity, record.runId), query: { ...query }, state: reportNavigationState(record.identity, state) })

export function capaResultGroups(record) {
  if (!hasCapaResult(record)) return []
  return record.actionResult.causes.map(result => {
    const cause = record.plan.causes.find(item => item.id === result.causeId)
    return { ...result, title: cause.title, actions: result.actions.map(action => {
      const plan = cause.actions.find(item => item.actionId === action.actionId)
      const siblings = cause.actions.filter(item => item.id === plan.id)
      const label = siblings.length > 1 ? `${plan.id} ${siblings.indexOf(plan) + 1}` : plan.id
      return { ...action, plan, label }
    }) }
  })
}

export function capaCorrectivePoints(record) {
  return capaResultGroups(record).flatMap(cause => cause.actions.filter(action => action.plan.id === 'CA').flatMap(action =>
    (action.highlights?.length ? action.highlights : [action.summary]).filter(text => typeof text === 'string' && text.trim()).map((text, index) => ({ key: JSON.stringify([cause.causeId, action.actionId, index]), text }))))
}

export const formatCapaNumber = value => Number.isFinite(value) ? value.toLocaleString('ko-KR', { maximumFractionDigits: 3 }) : '기록 없음'
export const formatCapaMetric = (value, unit) => Number.isFinite(value) ? `${formatCapaNumber(value)} ${unit}` : '기록 없음'
export const capaYieldGain = comparison => Number.isFinite(comparison?.yield?.before) && Number.isFinite(comparison?.yield?.after)
  ? Number((comparison.yield.after - comparison.yield.before).toFixed(3)) : null

export function capaMetricRows(metric, comparison) {
  const max = Math.max(metric.before ?? 0, metric.after ?? 0, 1e-9)
  return [
    { batch: comparison.incidentBatch, label: '일탈', value: metric.before },
    { batch: comparison.afterBatch, label: '조치 후', value: metric.after },
  ].map(row => ({ ...row, text: `${metric.signed && Number.isFinite(row.value) && row.value > 0 ? '+' : ''}${formatCapaMetric(row.value, metric.unit)}`, width: Number.isFinite(row.value) ? Math.max(0, row.value / max * 100) : 0 }))
}

export const CAPA_YIELD_CHART = { width: 680, height: 260, left: 60, right: 650, top: 80, bottom: 220, bandTop: 40, batchLabelY: 246 }

export function capaYieldPlot(comparison) {
  const { left, right, top, bottom, bandTop } = CAPA_YIELD_CHART
  const values = [comparison.yield.normal, comparison.yield.before, comparison.yield.after, comparison.yield.limit].filter(Number.isFinite)
  const low = Math.floor(Math.min(...values)), high = Math.max(low + 1, Math.ceil(Math.max(...values) + 1))
  const y = value => bottom - (value - low) / (high - low) * (bottom - top)
  const points = [
    { batch: comparison.normalBatch, label: '정상 비교', value: comparison.yield.normal },
    { batch: comparison.incidentBatch, label: '일탈', value: comparison.yield.before },
    { batch: comparison.afterBatch, label: '조치 후', value: comparison.yield.after },
  ].map((point, index) => ({ ...point, after: index === 2, x: left + (right - left) * (index + 0.5) / 3, y: Number.isFinite(point.value) ? y(point.value) : null, text: formatCapaMetric(point.value, comparison.yield.unit) }))
  const boundaryX = (points[1].x + points[2].x) / 2
  const segments = points.slice(1).flatMap((point, index) => points[index].y != null && point.y != null
    ? [{ after: point.after, x1: points[index].x, y1: points[index].y, x2: point.x, y2: point.y }] : [])
  const bands = [
    { after: false, label: '조치 전', x: left, width: boundaryX - left },
    { after: true, label: '조치 후', x: boundaryX, width: right - boundaryX },
  ].map(band => ({ ...band, y: bandTop, height: bottom - bandTop, labelX: band.x + band.width / 2 }))
  return { points, segments, bands, boundaryX, low, high, limitY: y(comparison.yield.limit) }
}

const documentMetric = (value, unit, digits = 0, signed = false) => Number.isFinite(value)
  ? `${signed && value > 0 ? '+' : ''}${value.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: 3 })}${unit === 'N' ? ' ' : ''}${unit}` : '기록 없음'

export function comparisonTable(comparison, metrics, changed = false) {
  return {
    columns: ['항목', `조치 전 (Batch ${comparison.incidentBatch})`, `조치 후 (Batch ${comparison.afterBatch})`, ...(changed ? ['변동량'] : [])],
    rows: metrics.map(metric => {
      const difference = Number((metric.after - metric.before).toFixed(3))
      const delta = Number.isFinite(metric.before) && Number.isFinite(metric.after)
        ? `${documentMetric(Math.abs(difference), metric.unit === '%' ? '%p' : metric.unit)} ${difference < 0 ? '감소' : difference > 0 ? '증가' : '유지'}` : '기록 없음'
      return [metric.label, documentMetric(metric.before, metric.unit, metric.digits, metric.signed), documentMetric(metric.after, metric.unit, metric.digits, metric.signed), ...(changed ? [delta] : [])]
    }),
    highlightColumn: changed ? 2 : -1,
  }
}

function implementationSection(comparison) {
  const { exposure, moisture, conditions } = comparison
  return { no: 2, title: '조치 이행 내역', description: `일탈 배치(Batch ${comparison.incidentBatch})와 CAPA 적용 후속 배치(Batch ${comparison.afterBatch})의 공정·작업 조건 비교 결과입니다.`, body: [
    { rows: [{ label: '조치 적용 배치', value: `Batch ${comparison.afterBatch}` }] },
    { title: '변동 항목', table: comparisonTable(comparison, [
      { label: '개방 노출시간', before: exposure.before, after: exposure.after, unit: exposure.unit },
      { label: '투입 직전 수분', before: moisture.before, after: moisture.after, unit: moisture.unit },
    ], true) },
    { title: '동일 유지 조건', table: comparisonTable(comparison, [
      { label: '총 대기시간', before: conditions.totalWait, after: conditions.totalWait, unit: exposure.unit },
      { label: '혼합 직후 수분', before: moisture.initial, after: moisture.initial, unit: moisture.unit, digits: 1 },
      { label: '작업실 온도', before: conditions.temperature, after: conditions.temperature, unit: '°C' },
      { label: '상대습도', before: conditions.humidity, after: conditions.humidity, unit: '%' },
    ]) },
  ] }
}

function resultComparisonSection(comparison) {
  return { no: 1, title: '조치 전후 비교', description: `일탈 배치(Batch ${comparison.incidentBatch})와 조치 후속 배치(Batch ${comparison.afterBatch})의 타정 수율 및 관련 지표 비교 결과입니다.`, body: [
    { rows: [
      { label: '정상 비교 배치', value: `Batch ${comparison.normalBatch}` },
      { label: '정상 비교 수율', value: documentMetric(comparison.yield.normal, comparison.yield.unit) },
      { label: '수율 하한', value: documentMetric(comparison.yield.limit, comparison.yield.unit) },
    ] },
    { table: comparisonTable(comparison, [
      { ...comparison.yield, label: '타정 수율' },
      ...comparison.metrics.map(metric => ({ ...metric, label: metric.id === 'moisture' ? '분말 수분 증가량' : metric.label })),
    ], true) },
  ] }
}

function executionEvidence(comparison, groups) {
  const actions = groups.flatMap(group => group.actions.filter(action => action.plan.id === 'CA').map(action => `${group.causeId} ${action.label}`)).join(', ')
  const records = {
    records: { section: 2, text: `개방 노출시간 ${documentMetric(comparison.exposure.after, comparison.exposure.unit)}, 투입 직전 수분 ${documentMetric(comparison.moisture.after, comparison.moisture.unit)}` },
    comparison: { section: 1, text: `타정 수율 ${documentMetric(comparison.yield.after, comparison.yield.unit)}, ${comparison.metrics.map(metric => `${metric.label} ${documentMetric(metric.after, metric.unit, 0, metric.signed)}`).join(', ')}` },
  }
  return { columns: ['자료명', '관련 조치', '대상 배치', '확인 가능한 기록 내용', '열람'], actionColumn: 4, rows: comparison.evidence.filter(evidence => records[evidence.id]).map(evidence => [
    evidence.label, actions, `Batch ${comparison.afterBatch}`, records[evidence.id].text, { documentId: evidence.id, section: records[evidence.id].section },
  ]), emptyText: '연결된 실행 증빙이 없습니다.' }
}

export function capaResultDocuments(record) {
  if (!hasCapaResult(record) || !record.actionResult.comparison) return []
  const comparison = record.actionResult.comparison, groups = capaResultGroups(record)
  const subtitle = `Batch ${comparison.incidentBatch} 일탈 / Batch ${comparison.afterBatch} 후속`
  return [
    { id: 'records', title: 'CAPA 조치 이행 기록', subtitle, sections: [
      { no: 1, title: '조치 정보', body: [
        { rows: [
          { label: '대상 사건', value: `Code ${record.identity.code}, Batch ${record.identity.batch}` },
          { label: 'RCA 문서', value: record.identity.docNo },
          { label: '근본원인', value: groups.map(group => `${group.causeId} ${group.title}`).join('\n') },
          { label: '조치 적용 배치', value: `Batch ${comparison.afterBatch}` },
        ] },
        ...groups.map(group => ({ title: `${group.causeId} ${group.title}`, table: { columns: ['구분', '승인된 조치 계획'], rows: group.actions.map(action => [action.label, action.plan.content ?? action.plan.summary]) } })),
      ] },
      implementationSection(comparison),
      { no: 3, title: '실행 증빙', body: [{ table: executionEvidence(comparison, groups) }] },
    ] },
    { id: 'comparison', title: '수율 및 치핑 폐기 기록', subtitle, sections: [resultComparisonSection(comparison)] },
  ]
}
