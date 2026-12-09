import { reactive } from 'vue'

export function createRcaReadState(fetch, identity) {
  const state = reactive({ data: null, loading: false, error: null })
  let generation = 0, active = null, last = null
  const owner = () => JSON.stringify(identity())
  function invalidate() {
    generation++
    active?.controller.abort()
    active = null
    Object.assign(state, { data: null, loading: false, error: null })
  }
  function load(query, force = false) {
    last = query
    if (!query || !identity()) { invalidate(); return Promise.resolve(null) }
    const key = JSON.stringify([query, owner()])
    if (!force && active?.key === key) return active.promise
    invalidate()
    const call = { key, owner: owner(), generation, controller: new AbortController() }
    active = call
    state.loading = true
    call.promise = receive(call, query)
    return call.promise
  }
  const current = call => call.generation === generation && call.owner === owner() && !call.controller.signal.aborted
  async function receive(call, query) {
    try {
      const value = await fetch(query, { signal: call.controller.signal })
      if (current(call)) { state.data = value; return value }
    } catch (error) { if (current(call)) state.error = error }
    finally { if (call.generation === generation) { state.loading = false; active = null } }
    return null
  }
  return Object.assign(state, { load, reload: () => load(last, true), invalidate, dispose: invalidate })
}
