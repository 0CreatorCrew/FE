import { reactive } from 'vue'

export function createQaCapaList(read, identity) {
  let turn = 0, controller = null, owner = null, pending = null
  const state = reactive({ rows: [], loading: false, loaded: false, failed: false, error: null })
  function reset() {
    ++turn; controller?.abort(); controller = null; owner = null; pending = null
    Object.assign(state, { rows: [], loading: false, loaded: false, failed: false, error: null })
  }
  function load() {
    const key = identity()
    if (!key) { reset(); return Promise.resolve() }
    if (key === owner && pending) return pending
    if (owner !== key) reset()
    owner = key
    const mine = ++turn
    controller = new AbortController()
    const signal = controller.signal
    Object.assign(state, { loading: true, failed: false, error: null })
    const current = () => mine === turn && key === identity()
    pending = Promise.resolve().then(() => read({ signal })).then(rows => {
      if (current()) Object.assign(state, { rows, loaded: true })
    }).catch(error => {
      if (current()) Object.assign(state, { rows: [], failed: true, error })
    }).finally(() => {
      if (current()) { state.loading = false; pending = null }
    })
    return pending
  }
  return Object.assign(state, { load, reset })
}
