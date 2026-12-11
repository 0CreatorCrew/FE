import { YIELD_STATE } from './yieldDashboardApi'

export function demoCurrentBatchConfig(env = import.meta.env) {
  return Object.freeze({
    enabled: ['', 'true'].includes(String(env.VITE_DEMO_CURRENT_BATCH ?? '').trim()),
    product: String(env.VITE_DEMO_CURRENT_PRODUCT ?? '').trim() || '13',
    campaign: String(env.VITE_DEMO_CURRENT_CAMPAIGN ?? '').trim() || '920013',
    batch: String(env.VITE_DEMO_CURRENT_BATCH_NO ?? '').trim() || '851',
  })
}

export const DEMO_CURRENT_BATCH = demoCurrentBatchConfig()

export function hasActualBatchRecord(batch) {
  return (
    batch != null &&
    (batch.yield != null ||
      batch.start != null ||
      batch.end != null ||
      batch.incidentId != null ||
      [YIELD_STATE.CURRENT, YIELD_STATE.NORMAL, YIELD_STATE.ACTION, YIELD_STATE.CLOSED].includes(batch.serverState))
  )
}

// 서버 원본은 집계·선택·카드에 남기고 차트에만 표시 사본을 전달한다.
// E의 자리 모델을 쓸 때는 slots를 넘기면 같은 번호를 교체하며 빈 자리를 더 만들지 않는다.
export function demoCurrentBatchDisplay(run, product, config = DEMO_CURRENT_BATCH, slots = run.batches) {
  if (
    !config.enabled ||
    String(product) !== config.product ||
    String(run.name) !== config.campaign ||
    !run.live ||
    run.history ||
    run.filler ||
    !/^\d+$/.test(config.batch)
  )
    return run
  const actual = run.batches.find((batch) => String(batch.no) === config.batch)
  if (hasActualBatchRecord(actual) || (actual && actual.serverState !== YIELD_STATE.PLANNED && !actual.placeholder)) return run
  const existing = slots.find((batch) => String(batch.no) === config.batch)
  if (hasActualBatchRecord(existing)) return run
  const display = {
    ...(existing ?? {}),
    no: config.batch,
    yield: null,
    state: 'running',
    demoCurrent: true,
    placeholder: false,
    displayState: YIELD_STATE.CURRENT,
  }
  const batches = existing
    ? slots.map((batch) => (batch === existing ? display : batch))
    : [...slots, display].sort((a, b) => String(a.no).localeCompare(String(b.no), undefined, { numeric: true }))
  return { ...run, batches, from: batches[0]?.no ?? run.from, to: batches.at(-1)?.no ?? run.to, sourceRun: run }
}
