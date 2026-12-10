import { computed, onBeforeUnmount, watch } from 'vue'
import { useLoad, api } from './api'
import { auth } from './auth'
import { REAL_AUTH } from './authConfig'
import { createCapaQueryRequest } from './capaQueryRequest'

export function useCapaQueryLoad(selection, fetch) {
  const key = computed(() => selection.value && (!REAL_AUTH || (auth.user && auth.status === 'ready' && !auth.recoverable && !auth.pending && !auth.reloading))
    ? JSON.stringify([selection.value, auth.user?.personId, auth.status, auth.version()]) : '')
  const request = createCapaQueryRequest()
  let disposed = false
  const load = useLoad(async () => {
    const mine = key.value
    if (!mine) return null
    const value = await request.read(signal => fetch(signal), () => !disposed && key.value === mine)
    return { key: mine, value }
  })
  watch(key, () => { request.cancel(); load.reload() }, { flush: 'sync' })
  onBeforeUnmount(() => { disposed = true; request.cancel() })
  return { ...load, data: computed(() => load.data.value?.key === key.value ? load.data.value.value : null) }
}
export function useCapaEffectiveness(route) {
  return useCapaQueryLoad(computed(() => route.meta.capaQuery ? route.params.incidentId : null),
    signal => api.capaEffectiveness(route.params.incidentId, { signal }))
}
