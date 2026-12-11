import { computed, nextTick, onBeforeUnmount, watch } from 'vue'
import { auth, AUTH_STATE } from './auth'
import { role, ROLE } from './role'
import { REAL_AUTH } from './authConfig'
import { REAL_YIELD } from './yieldConfig'
import { REAL_REPORT_QUERY } from './reportQueryConfig'
import { api } from './api'
import { createSidebarHistory } from './sidebarHistory'
import { sidebarCaseEvidence } from './sidebarHistoryData'
import { createYieldRequest } from './yieldRequest'
import { createReportQueryRefresh } from './reportQueryRefresh'
import { useReportListRefresh } from './useReportListRefresh'

export const sidebarHistory = createSidebarHistory({
  getItem: (key) => sessionStorage.getItem(key),
  setItem: (key, value) => sessionStorage.setItem(key, value),
})
export const sidebarOwner = () =>
  role.value === ROLE.QUALITY &&
  auth.status === AUTH_STATE.READY &&
  !auth.pending &&
  !auth.reloading &&
  !auth.recoverable &&
  (!REAL_AUTH || auth.user?.personId)
    ? { personId: REAL_AUTH ? auth.user.personId : 'mock', role: role.value, version: auth.version() }
    : null

export function useSidebarHistory() {
  const request = createYieldRequest()
  let disposed = false
  async function load() {
    const mine = sidebarHistory.token()
    if (!mine) return
    try {
      const result = await request.read(
        (signal) => api.sidebarHistory({ realYield: REAL_YIELD, realReports: REAL_REPORT_QUERY, signal, owner: sidebarOwner() }),
        () => !disposed && mine === sidebarHistory.token(),
      )
      sidebarHistory.accept(result, mine)
    } catch {
      /* 조회 실패는 이전 미확인 자료와 확인 기준을 유지한다. */
    }
  }
  const refreshes = createReportQueryRefresh(load, sidebarOwner, () => 'qa-sidebar')
  watch(
    () => JSON.stringify(sidebarOwner()),
    () => {
      refreshes.reset()
      request.cancel()
      sidebarHistory.bind(sidebarOwner())
      void refreshes.load()
    },
    { immediate: true, flush: 'sync' },
  )
  useReportListRefresh(refreshes.refresh)
  onBeforeUnmount(() => {
    disposed = true
    refreshes.dispose()
    request.cancel()
    sidebarHistory.bind(null)
  })
  return {
    refresh: refreshes.refresh,
    pending: computed(() => Object.fromEntries(['monitoring', 'reports', 'capa'].map((menu) => [menu, sidebarHistory.pending(menu)]))),
  }
}

export function useSidebarDisplayed(source, ready, records) {
  let turn = 0
  watch(
    [source, ready],
    async ([value, settled]) => {
      const mine = ++turn,
        token = sidebarHistory.token()
      if (!settled || !value || !token) return
      const owner = JSON.stringify(sidebarOwner())
      const shown = records(value)
      await nextTick()
      if (mine === turn && token === sidebarHistory.token() && owner === JSON.stringify(sidebarOwner()) && ready() && !document.hidden)
        sidebarHistory.confirm(shown, token)
    },
    { immediate: true, flush: 'post' },
  )
  onBeforeUnmount(() => {
    turn++
  })
}

export function useSidebarCaseDisplayed(source, loading, error, real) {
  let snapshot = sidebarHistory.capture(),
    turn = 0
  watch(
    loading,
    (value) => {
      if (value) snapshot = sidebarHistory.capture()
    },
    { flush: 'sync' },
  )
  watch(
    [source, loading, error],
    async ([value, pending, failed]) => {
      const mine = ++turn,
        captured = snapshot
      if (!value || pending || failed || !sidebarHistory.token() || !sidebarOwner()) return
      const evidence = sidebarCaseEvidence(value, real())
      await nextTick()
      if (mine === turn && !loading() && !error() && !document.hidden) sidebarHistory.confirmCase(evidence.ref, captured, evidence)
    },
    { immediate: true, flush: 'post' },
  )
  onBeforeUnmount(() => {
    turn++
  })
}
