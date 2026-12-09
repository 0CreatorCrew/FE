import { computed, reactive, ref, watch, onMounted, onBeforeUnmount, onActivated, onDeactivated } from 'vue'
import { createYieldCardRefresh, emptyYieldCard } from './yieldCardRefresh'

const YIELD_VIEWS = new Set(['/monitoring', '/monitoring/history', '/qa/monitoring', '/qa/monitoring/history'])

export function listenYieldRefresh(refresh, { target = globalThis.window, page = globalThis.document } = {}) {
  const visible = () => { if (!page?.hidden) refresh() }
  const restored = event => { if (event.persisted) visible() }
  target?.addEventListener('focus', visible)
  target?.addEventListener('online', visible)
  target?.addEventListener('pageshow', restored)
  page?.addEventListener('visibilitychange', visible)
  return () => {
    target?.removeEventListener('focus', visible)
    target?.removeEventListener('online', visible)
    target?.removeEventListener('pageshow', restored)
    page?.removeEventListener('visibilitychange', visible)
  }
}

export function useYieldCardRefresh(selection, owner, view, fetch, confirm) {
  const active = ref(true), state = reactive(emptyYieldCard())
  const target = computed(() => active.value && YIELD_VIEWS.has(view.value) && owner.value && selection.value?.batch != null
    ? { owner: owner.value, code: selection.value.code, batch: selection.value.batch, view: view.value } : null)
  const controller = createYieldCardRefresh(state, fetch, () => target.value)
  const stop = watch(target, controller.sync, { immediate: true, flush: 'sync' })
  let unlisten = () => {}
  onMounted(() => { unlisten = listenYieldRefresh(() => controller.confirmRefresh(confirm)) })
  onActivated(() => { active.value = true })
  onDeactivated(() => { active.value = false })
  onBeforeUnmount(() => { stop(); controller.dispose(); unlisten() })
  return {
    data: computed(() => state.data), loading: computed(() => state.loading), error: computed(() => state.error),
    refreshing: computed(() => state.refreshing), current: computed(() => state.current), reload: controller.reload,
  }
}
