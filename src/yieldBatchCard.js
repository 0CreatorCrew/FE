import { http } from './http'
import { belowYieldLimit, yieldNumber, YIELD_STATE } from './yieldDashboardApi'

const PROCESS_NAMES = ['칭량', '혼합', '타정', '코팅', '포장']
const QA_NAMES = { '일탈 발생': 'incident', RCA: 'rca', CAPA: 'capa', '일탈 완료': 'complete' }
export const unavailableYieldAction = '연결된 업무 화면과 권한을 확인할 수 없습니다.'
export const unknownProcessSteps = () => PROCESS_NAMES.map((name) => ({ name, tone: 'unknown', note: '기록 없음' }))
export const unknownQaStages = () => Object.entries(QA_NAMES).map(([label, id]) => ({ id, label, state: null }))
const dateParts = (value) => (value ? [value.slice(5, 10).replace('-', '.'), value.slice(11, 16)] : ['기록 없음', ''])
const listText = (values) => (values?.length ? values.join(', ') : null)

function readSteps(rows) {
  return rows.map((step) => ({
    name: step.process_name,
    state: step.state,
    onHold: step.on_hold,
    current: step.is_current,
    judgment: step.judgment ?? null,
    start: step.work_start ?? null,
    end: step.work_end ?? null,
    yield: yieldNumber(step.yield_pct),
    limit: yieldNumber(step.yield_lower_limit),
  }))
}
function readGlance(current) {
  return {
    y: yieldNumber(current?.yield_pct),
    limit: yieldNumber(current?.yield_lower_limit),
    process: current?.process_name ?? null,
    minGoodQty: yieldNumber(current?.min_good_qty),
    shortQty: yieldNumber(current?.short_qty),
    qtyUnit: current?.qty_unit ?? null,
    press: listText(current?.equipment),
    start: dateParts(current?.work_start),
    end: dateParts(current?.work_end),
    lot: listText(current?.material_lots),
  }
}
function readBasic(steps, current, comparison) {
  const tableting = steps.find((step) => step.name === '타정')
  const usual = current?.process_name === '타정' ? comparison?.rows.find((row) => row.variable === 'yield_pct') : null
  return {
    start: tableting?.start ?? null,
    end: tableting?.end ?? null,
    lot: listText(current?.material_lots),
    usual: usual ? { value: yieldNumber(usual.average), count: usual.n_used, batches: comparison.batch_nos } : null,
  }
}
// 이력의 타정 측정값은 유지하고, 수량·설비는 같은 공정의 실제 카드 값만 쓴다.
export function yieldSummaryGlance(card, summary) {
  const current = card?.glance ?? readGlance(null)
  if (!summary) return current
  const tableting = card?.steps.find(step => step.name === '타정')
  return {
    ...(current.process === '타정' ? current : readGlance(null)),
    process: '타정', y: summary.yield ?? null,
    limit: tableting?.limit ?? summary.limit ?? summary.campaignLimit ?? null,
    start: dateParts(tableting?.start ?? summary.start),
    end: dateParts(tableting?.end ?? summary.end),
  }
}
const unavailableActions = () => ({ reportTo: null, approve: false, analyze: false, reason: unavailableYieldAction })
export function readYieldBatchCard(body, { code, batch }) {
  if (String(body?.product_code) !== String(code) || String(body?.batch_no) !== String(batch) || !Array.isArray(body.steps))
    throw new Error('선택한 제품과 배치의 상세 응답을 확인해 주세요.')
  const steps = readSteps(body.steps)
  return {
    real: true,
    code: String(code),
    no: String(batch),
    orderId: body.order_id,
    productName: body.product_name ?? null,
    incident: body.incident ?? null,
    incidentIdentity: body.incident?.incident_no ? { code: String(code), batch: String(batch), docNo: body.incident.incident_no } : null,
    steps,
    result: null,
    six: [],
    glance: readGlance(body.current),
    basic: readBasic(steps, body.current, body.lot_comparison),
    workflow: null,
    workflowError: null,
    actions: unavailableActions(),
  }
}
export function readYieldLifecycle(body, card) {
  if (body?.incident_id !== card.incident?.incident_id || String(body.batch_no) !== card.no || !Array.isArray(body.stages))
    throw new Error('선택한 배치의 업무 상태를 확인해 주세요.')
  return {
    ...body,
    stages: unknownQaStages().map(stage => {
      const source = body.stages.find(item => item.name === stage.label)
      return { ...stage, state: ({ done: 'done', current: 'current', waiting: 'wait' })[source?.state] ?? null }
    }),
  }
}
function processTone(step) {
  if (step.onHold) return 'wait'
  if (step.current && step.state === '진행 중' && step.yield != null) return 'alert'
  if (step.state === '완료' && step.judgment === '하한 미달') return 'low'
  return { 완료: 'done', '진행 중': 'going', '수행 전': 'wait' }[step.state] ?? 'unknown'
}
export function yieldProcessSteps(card) {
  if (!card?.steps.length) return unknownProcessSteps()
  return card.steps.map((step) => ({
    name: step.name,
    tone: processTone(step),
    value: step.yield == null ? '' : `${step.yield.toFixed(3)} %`,
    note: step.onHold ? '보류' : (step.state ?? '기록 없음'),
  }))
}
export function yieldBatchDetail(batch, card) {
  const incidentState = card?.incident ? (card.incident.status === '완료' ? YIELD_STATE.CLOSED : YIELD_STATE.ACTION) : null
  const state = card?.incident?.status ? incidentState : batch.serverState ?? incidentState
  const kind = state === YIELD_STATE.ACTION ? 'active' : state === YIELD_STATE.CLOSED ? 'closed' : state === YIELD_STATE.NORMAL ? 'ok' : 'unknown'
  const deviated = belowYieldLimit(batch) || (card?.glance?.y != null && card.glance.limit != null && card.glance.y < card.glance.limit)
    || card?.steps.some((step) => step.current && ['하한 미달', '상한 초과'].includes(step.judgment))
  const verdict = state === YIELD_STATE.CLOSED ? '일탈 완료' : card?.incident?.type_label || (state === YIELD_STATE.ACTION ? state : deviated ? '수율 일탈' : null)
  return {
    ...batch,
    ...card?.basic,
    start: card?.basic.start ?? batch.start,
    end: card?.basic.end ?? batch.end,
    kind,
    verdict,
    actions: card?.actions ?? unavailableActions(),
  }
}
export function createYieldBatchCardApi(transport = http) {
  return async ({ code, batch, signal }) => {
    let body
    try {
      body = await transport.get(`/batches/${encodeURIComponent(batch)}/card`, undefined, { signal })
    } catch (error) {
      if (error.status === 404) return null
      throw error
    }
    signal?.throwIfAborted()
    const card = readYieldBatchCard(body, { code, batch })
    if (card.incident?.incident_id != null) {
      try {
        const workflow = await transport.get(`/incidents/${card.incident.incident_id}/lifecycle`, undefined, { signal })
        signal?.throwIfAborted()
        card.workflow = readYieldLifecycle(workflow, card)
      } catch (error) {
        if (signal?.aborted || error.status === 401) throw error
        card.workflowError = error
      }
    }
    return card
  }
}
export const yieldBatchCardApi = createYieldBatchCardApi()

export function yieldGaugePosition(value, limit, point) {
  if (value == null || limit == null || point == null) return null
  const distance = Math.abs(limit - value) || 1
  const pad = distance * 0.42
  return ((point - (Math.min(value, limit) - pad)) / (distance + pad * 2)) * 100
}
