import { YIELD_STATE } from './yieldDashboardApi'

export const DEFAULT_CAMPAIGN_SLOTS = 12

const batchNumber = (value) => (/^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : null)
export const isYieldPlaceholder = (batch) =>
  batch?.placeholder === true ||
  (!!batch &&
    !batch.demoCurrent &&
    batch.yield == null &&
    ((!batch.real && batch.state !== 'running') || (batch.serverState === YIELD_STATE.PLANNED && batch.start == null && batch.end == null && batch.incidentId == null)))

// real의 from은 수신 범위다. 확정된 시작 번호를 전달하기 전에는 빈 번호를 만들지 않는다.
export function yieldCampaignDisplay(run, startBatch) {
  const real = run.real || run.batches.some((batch) => batch.real)
  const start = batchNumber(startBatch === undefined ? (real ? null : run.from) : startBatch)
  const actual = [...run.batches]
  if (!real || start != null) actual.sort((a, b) => String(a.no).localeCompare(String(b.no), undefined, { numeric: true }))
  const slots = actual.map((batch) => (isYieldPlaceholder(batch) ? { no: batch.no, yield: null, placeholder: true } : batch))
  if (start != null && start <= Number.MAX_SAFE_INTEGER - DEFAULT_CAMPAIGN_SLOTS) {
    const received = new Set(actual.map((batch) => batchNumber(batch.no)))
    for (let offset = 0; offset < DEFAULT_CAMPAIGN_SLOTS; offset++) {
      const number = start + offset
      if (!received.has(number)) slots.push({ no: real ? String(number) : number, yield: null, placeholder: true })
    }
    slots.sort((a, b) => String(a.no).localeCompare(String(b.no), undefined, { numeric: true }))
  }
  return {
    slots,
    from: slots[0]?.no ?? '',
    to: slots.at(-1)?.no ?? '',
    receivedCount: actual.length,
    capacity: start == null ? undefined : DEFAULT_CAMPAIGN_SLOTS,
  }
}
