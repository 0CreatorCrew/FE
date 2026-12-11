import { computed, onScopeDispose, watch } from 'vue'
import { api } from './api'
import { auth, AUTH_STATE } from './auth'
import { REAL_AUTH } from './authConfig'
import { createRcaReadState } from './rcaReadState'
import { loadRcaRead } from './rcaReadQuery'
import { RCA_CONNECTION } from './rcaProgressContract'
import { REAL_RCA_READ, RCA_RUN_STATUS } from './rcaReadContract'
import { createRcaProgressState } from './rcaProgressState'

function identity() {
  return REAL_AUTH && auth.status === AUTH_STATE.READY && Number.isSafeInteger(auth.user?.personId) && auth.user.personId > 0 && !auth.pending && !auth.reloading && !auth.recoverable
    ? [auth.user.personId, auth.user.role, auth.version()] : null
}
export function useRcaRead(incidentId, tab = () => null, { awaitingRun = () => false } = {}) {
  const session = computed(identity)
  const state = createRcaReadState((query, options) => loadRcaRead(api, query, options), () => session.value)
  const progress = createRcaProgressState((id, onEvent, options) => api.rcaEvents(id, onEvent, options), () => session.value, {
    onSnapshot: next => {
      const run = state.data?.result?.run
      if (next.run.status !== RCA_RUN_STATUS.DONE || run?.run_id !== next.run.run_id || run?.run_no !== next.run.run_no || run?.status !== next.run.status) state.invalidate()
    },
    onDone: () => { void loadCurrent(true) },
  })
  let missingTimer = null, missingAttempts = 0, missingKey = ''
  let resultTimer = null, resultAttempts = 0
  watch(() => state.error, error => {
    clearTimeout(resultTimer); resultTimer = null
    if (error?.code !== 'rca_run_mismatch' || resultAttempts >= 2) return
    const key = JSON.stringify([incidentId(), session.value])
    resultAttempts++
    resultTimer = setTimeout(() => {
      resultTimer = null
      if (key !== JSON.stringify([incidentId(), session.value])) return
      progress.reconnect()
      void loadCurrent(true)
    }, resultAttempts * 1000)
  }, { flush: 'sync' })

  watch(() => [incidentId(), session.value, awaitingRun(), progress.connection, progress.snapshot], () => {
    const key = JSON.stringify([incidentId(), session.value])
    if (key !== missingKey || !awaitingRun()) { missingAttempts = 0; missingKey = key }
    clearTimeout(missingTimer); missingTimer = null
    if (!session.value || !awaitingRun() || progress.snapshot || progress.connection !== RCA_CONNECTION.MISSING || missingAttempts >= 3) return
    missingTimer = setTimeout(() => {
      missingTimer = null; missingAttempts++
      if (key === JSON.stringify([incidentId(), session.value]) && awaitingRun() && !progress.snapshot) progress.reconnect()
    }, [1000, 3000, 6000][missingAttempts])
  }, { flush: 'sync' })
  function loadCurrent(force = false) {
    const id = incidentId(), category = tab()
    if (id && !REAL_AUTH) {
      state.invalidate(); state.error = new Error('실제 RCA 조회에는 VITE_AUTH_MODE=real 설정이 필요합니다.')
      return Promise.resolve(null)
    }
    if (awaitingRun() && !progress.snapshot) { state.invalidate(); return Promise.resolve(null) }
    const run = progress.snapshot?.run
    if (run && run.status !== RCA_RUN_STATUS.DONE) { state.invalidate(); return Promise.resolve(null) }
    const expectedRun = run ? { run_id: run.run_id, run_no: run.run_no, status: run.status } : undefined
    return state.load(id ? { id, category, expectedRun } : null, force)
  }
  state.reload = () => {
    if ([RCA_CONNECTION.MISSING, RCA_CONNECTION.ERROR].includes(progress.connection)) progress.reconnect()
    return loadCurrent(true)
  }
  watch(awaitingRun, () => { void loadCurrent() }, { flush: 'sync' })
  watch([incidentId, session], () => {
    resultAttempts = 0; clearTimeout(resultTimer); resultTimer = null
    state.invalidate()
    progress.start(REAL_AUTH && REAL_RCA_READ ? incidentId() : null)
    void loadCurrent()
  }, { immediate: true, flush: 'sync' })
  watch(tab, () => { void loadCurrent() }, { flush: 'sync' })
  onScopeDispose(() => { clearTimeout(missingTimer); clearTimeout(resultTimer); state.dispose(); progress.dispose() })
  return Object.assign(state, { progress })
}
