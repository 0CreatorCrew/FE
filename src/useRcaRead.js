import { computed, onScopeDispose, watch } from 'vue'
import { api } from './api'
import { auth, AUTH_STATE } from './auth'
import { REAL_AUTH } from './authConfig'
import { createRcaReadState } from './rcaReadState'
import { loadRcaRead } from './rcaReadQuery'
import { REAL_RCA_READ, RCA_RUN_STATUS } from './rcaReadContract'
import { createRcaProgressState } from './rcaProgressState'

function identity() {
  return REAL_AUTH && auth.status === AUTH_STATE.READY && Number.isSafeInteger(auth.user?.personId) && auth.user.personId > 0 && !auth.pending && !auth.reloading && !auth.recoverable
    ? [auth.user.personId, auth.user.role, auth.version()] : null
}
export function useRcaRead(incidentId, tab = () => null) {
  const session = computed(identity)
  const state = createRcaReadState((query, options) => loadRcaRead(api, query, options), () => session.value)
  const progress = createRcaProgressState((id, onEvent, options) => api.rcaEvents(id, onEvent, options), () => session.value, {
    onSnapshot: () => state.invalidate(),
    onDone: () => { void loadCurrent(true) },
  })
  function loadCurrent(force = false) {
    const id = incidentId(), category = tab()
    if (id && !REAL_AUTH) {
      state.invalidate(); state.error = new Error('실제 RCA 조회에는 VITE_AUTH_MODE=real 설정이 필요합니다.')
      return Promise.resolve(null)
    }
    const run = progress.snapshot?.run
    if (run && run.status !== RCA_RUN_STATUS.DONE) { state.invalidate(); return Promise.resolve(null) }
    const expectedRun = run ? { run_id: run.run_id, run_no: run.run_no, status: run.status } : undefined
    return state.load(id ? { id, category, expectedRun } : null, force)
  }
  state.reload = () => loadCurrent(true)
  watch([incidentId, session], () => {
    state.invalidate()
    progress.start(REAL_AUTH && REAL_RCA_READ ? incidentId() : null)
    void loadCurrent()
  }, { immediate: true, flush: 'sync' })
  watch(tab, () => { void loadCurrent() }, { flush: 'sync' })
  onScopeDispose(() => { state.dispose(); progress.dispose() })
  return Object.assign(state, { progress })
}
