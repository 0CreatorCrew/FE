import { YIELD_STATE } from './yieldApi'

export function yieldGraphDomain(runs, lowerLimits) {
  const values = [...runs.flatMap(run => run.batches.map(batch => batch.yield)), ...lowerLimits].filter(value => value != null)
  if (!values.length) return { lo: 0, hi: 100 }
  return { lo: Math.min(...values) - 0.35, hi: Math.max(...values) + 0.25 }
}

export function yieldRunSummary(run) {
  const measured = run.batches.filter(batch => batch.yield != null)
  return {
    low: run.below,
    done: run.measured,
    active: run.needsAction,
    normal: !run.needsAction && measured.length > 0 && measured.every(batch => batch.serverState === YIELD_STATE.NORMAL),
  }
}
