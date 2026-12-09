import { createYieldRequest } from './yieldRequest'
import { createReportQueryRefresh } from './reportQueryRefresh'

export const emptyYieldCard = () => ({ data: null, loading: false, refreshing: false, error: null, current: false })
const keyOf = target => target ? JSON.stringify(target) : null

// 카드와 그 카드가 가리키는 lifecycle을 한 조회 결과로만 교체한다.
export function createYieldCardRefresh(state, fetch, target) {
  const request = createYieldRequest()
  let generation = 0, selected = null, disposed = false, signals = 0
  const current = (mine, key) => !disposed && mine === generation && key === keyOf(target())
  async function read(quiet) {
    const source = target(), mine = generation, key = keyOf(source), seen = signals
    if (!source || disposed) return
    const keep = quiet && state.data !== null
    Object.assign(state, { loading: !keep, refreshing: keep, error: null, current: false })
    try {
      const data = await request.read(signal => fetch(source, signal), () => current(mine, key))
      if (current(mine, key)) Object.assign(state, { data, current: seen === signals })
    } catch (error) {
      if (current(mine, key)) Object.assign(state, { data: null, error, current: false })
    } finally {
      if (current(mine, key)) Object.assign(state, { loading: false, refreshing: false })
    }
  }
  const refreshes = createReportQueryRefresh(read, () => target()?.owner, () => {
    const source = target()
    return source && { code: source.code, batch: source.batch, view: source.view }
  })
  function sync() {
    const next = keyOf(target())
    if (disposed || selected === next) return Promise.resolve()
    selected = next; generation++; request.cancel(); refreshes.reset()
    Object.assign(state, emptyYieldCard())
    return next ? refreshes.load() : Promise.resolve()
  }
  function dispose() {
    disposed = true; generation++; request.cancel(); refreshes.dispose()
    Object.assign(state, emptyYieldCard())
  }
  function refresh() {
    if (disposed || !target()) return
    signals++; state.current = false; refreshes.refresh()
  }
  function confirmRefresh(confirm) {
    const mine = generation, key = keyOf(target())
    if (disposed || !key) return
    signals++; state.current = false
    let check
    try { check = confirm() } catch { return }
    Promise.resolve(check).then(() => {
      if (current(mine, key)) refresh()
    }).catch(() => {})
  }
  return { sync, refresh, confirmRefresh, reload: refreshes.load, dispose }
}
