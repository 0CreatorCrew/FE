import { reportListChanges } from './reportListChanges'
import { createReportQueryRefresh } from './reportQueryRefresh'
import { computed, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api, useLoad } from './api'
import { auth, AUTH_STATE } from './auth'
import { REAL_AUTH } from './authConfig'
import { REAL_YIELD } from './yieldConfig'
import { createYieldRequest } from './yieldRequest'
import { useYieldCardRefresh } from './useYieldCardRefresh'
import { loadYieldCapa } from './yieldCapaCard'
import { useYieldRca } from './useYieldRca'
import { role } from './role'

export function useYieldSession() {
  return computed(() => (REAL_AUTH && (!auth.user || auth.status !== AUTH_STATE.READY || auth.pending || auth.reloading || auth.recoverable)
    ? '' : JSON.stringify([auth.user?.personId, role.value, auth.status, auth.pending, auth.version()])))
}
export function useYieldLoad(key, fetch) {
  const request = createYieldRequest()
  let disposed = false
  const load = useLoad(async () => {
    const mine = key.value
    if (!mine) {
      request.cancel()
      return null
    }
    const value = await request.read(
      (signal) => fetch(signal),
      () => !disposed && mine === key.value,
    )
    return { key: mine, value }
  })
  watch(
    key,
    () => {
      request.cancel()
      load.reload()
    },
    { flush: 'sync' },
  )
  onBeforeUnmount(() => {
    disposed = true
    request.cancel()
  })
  return {
    data: computed(() => (load.data.value?.key === key.value ? load.data.value.value : null)),
    loading: load.loading,
    error: load.error,
    stale: load.stale,
    reload: load.reload,
    refresh: load.refresh,
  }
}
export function useYieldDashboard(code, context) {
  if (!REAL_YIELD) return useLoad(() => api.monitoring(context()))
  const route = useRoute()
  const session = useYieldSession()
  const allowed = computed(() => !!session.value)
  const catalog = useYieldLoad(
    computed(() => (allowed.value ? session.value : '')),
    (signal) => api.yieldProducts({ signal }),
  )
  const activeKey = computed(() =>
    allowed.value && !route.path.endsWith('/history') && !route.query.month && code.value && catalog.data.value?.[code.value]
      ? JSON.stringify([session.value, code.value])
      : '',
  )
  const active = useYieldLoad(activeKey, (signal) => api.monitoring({ code: code.value, signal }))
  const refresh = createReportQueryRefresh(() => active.refresh(),
    () => activeKey.value ? { personId: auth.user?.personId, role: role.value, version: session.value } : null,
    () => ({ code: code.value }))
  watch(reportListChanges.version, refresh.refresh)
  watch(activeKey, refresh.reset, { flush: 'sync' })
  onBeforeUnmount(refresh.dispose)
  const data = computed(() => {
    const products = catalog.data.value
    if (!products) return null
    return {
      products: { ...products, ...(products[code.value] ? { [code.value]: { ...products[code.value], runs: active.data.value ?? [] } } : {}) },
      activeDeviations: [],
      real: true,
    }
  })
  return {
    data,
    loading: computed(() => catalog.loading.value || (!!activeKey.value && active.loading.value)),
    catalogLoading: catalog.loading,
    stale: computed(() => catalog.stale.value ?? active.stale.value),
    error: computed(() => catalog.error.value ?? active.error.value),
    reload: () => (catalog.error.value || !Object.keys(catalog.data.value ?? {}).length ? catalog.reload() : active.reload()),
  }
}

export function useYieldBatchCard(selection, { externalOnly = false, external = () => null } = {}) {
  const session = useYieldSession(), route = useRoute()
  const owner = computed(() => REAL_YIELD && session.value
    ? { personId: auth.user?.personId ?? null, role: role.value, version: session.value } : null)
  const card = useYieldCardRefresh(selection, owner, computed(() => route.path),
    async (source, signal) => loadYieldCapa(api, await api.yieldBatchCard({ code: source.code, batch: source.batch, signal }), signal),
    () => REAL_AUTH ? auth.ensure(true) : Promise.resolve())
  return { ...card, data: useYieldRca(card.data, card.reload, { externalOnly, external, owner: () => session.value ? { personId: auth.user?.personId, role: role.value, version: auth.version() } : null }) }
}
