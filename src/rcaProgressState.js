import { reactive } from 'vue'
import { rcaIncidentId, RCA_RUN_STATUS } from './rcaReadContract'
import { RCA_CONNECTION as CONNECTION, RCA_RECONNECT_DELAYS, readRcaProgress, rcaProgressInvalid, rcaRunKey, rcaTerminal } from './rcaProgressContract'

export function createRcaProgressState(subscribe, identity, { onSnapshot = () => {}, onDone = () => {} } = {}) {
  const state = reactive({ snapshot: null, connection: CONNECTION.IDLE, error: null, reconnects: 0 })
  let generation = 0, context = null, active = null, timer = null
  const owner = () => JSON.stringify(identity())
  function clearConnection() {
    generation++
    clearTimeout(timer); timer = null
    active?.controller.abort(); active = null
  }
  function dispose() {
    clearConnection(); context = null
    Object.assign(state, { snapshot: null, connection: CONNECTION.IDLE, error: null, reconnects: 0 })
  }
  const current = call => active === call && call.generation === generation && call.owner === owner() && !call.controller.signal.aborted
  function start(id, force = false) {
    if (!id || !identity()) { dispose(); return }
    let incident
    try { incident = rcaIncidentId(id) }
    catch (error) { dispose(); Object.assign(state, { connection: CONNECTION.ERROR, error }); return }
    const key = JSON.stringify([incident, owner()])
    if (context?.key === key && !force) return active?.promise
    const previous = context?.key === key ? context : null
    clearConnection()
    context = previous ?? { key, id: incident, completed: new Set(), fingerprint: null }
    Object.assign(state, { snapshot: previous ? state.snapshot : null, error: null, reconnects: 0 })
    return connect()
  }
  function receive(call, event) {
    if (!current(call)) return false
    if (event?.type !== 'progress') { if (event?.type === 'error') throw rcaProgressInvalid(); return }
    const next = readRcaProgress(event.content, context.id), before = state.snapshot
    if (before && next.run.run_no < before.run.run_no) return
    if (before && ((next.run.run_no === before.run.run_no && next.run.run_id !== before.run.run_id)
      || (next.run.run_id === before.run.run_id && next.run.run_no !== before.run.run_no))) throw rcaProgressInvalid()
    // 같은 실행의 terminal 상태는 늦은 running 스냅샷으로 되돌리지 않는다.
    if (before && rcaRunKey(before.run) === rcaRunKey(next.run) && rcaTerminal(before)) return finish(call, before)
    const fingerprint = JSON.stringify(next)
    Object.assign(state, { connection: CONNECTION.CONNECTED, error: null })
    if (context.fingerprint !== fingerprint) {
      context.fingerprint = fingerprint; state.snapshot = next
      onSnapshot(next)
    } else if (!state.snapshot) state.snapshot = next
    if (rcaTerminal(next)) return finish(call, next)
  }
  function finish(call, snapshot) {
    const key = rcaRunKey(snapshot.run)
    state.connection = CONNECTION.FINISHED
    active = null; call.controller.abort()
    if (snapshot.run.status === RCA_RUN_STATUS.DONE && !context.completed.has(key)) {
      context.completed.add(key); onDone(snapshot)
    }
    return false
  }
  function disconnected(call, error) {
    if (!current(call)) return
    active = null; call.controller.abort()
    if (error?.status === 404) {
      Object.assign(state, { snapshot: null, connection: CONNECTION.MISSING, error: null }); return
    }
    if ([401, 403].includes(error?.status)) {
      Object.assign(state, { connection: CONNECTION.DENIED, error }); return
    }
    const temporary = !error || !error.protocol && (error.status === 0 || error.status === 408 || error.status >= 500)
    state.error = error ?? new Error('RCA 진행 연결이 종료됐지만 실행의 종료 상태를 확인하지 못했습니다.')
    if (!temporary || state.reconnects >= RCA_RECONNECT_DELAYS.length) { state.connection = CONNECTION.ERROR; return }
    const delay = RCA_RECONNECT_DELAYS[state.reconnects++]
    state.connection = CONNECTION.RECONNECTING
    const mine = generation, session = owner()
    timer = setTimeout(() => {
      timer = null
      if (mine === generation && session === owner()) void connect()
    }, delay)
  }
  function connect() {
    if (active || timer || !context || !identity()) return
    const call = { generation, owner: owner(), controller: new AbortController() }
    active = call
    state.connection = state.reconnects ? CONNECTION.RECONNECTING : CONNECTION.CONNECTING
    call.promise = Promise.resolve().then(() => {
      if (!current(call)) return
      return subscribe(context.id, event => receive(call, event), { signal: call.controller.signal })
    }).then(() => disconnected(call), error => disconnected(call, error))
    return call.promise
  }
  return Object.assign(state, { start, reconnect: () => context && start(context.id, true), dispose })
}
