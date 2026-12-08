import { watch, onMounted, onBeforeUnmount, onActivated, onDeactivated } from 'vue'
import { reportListChanges } from './reportListChanges'

const FOCUS_GAP = 1000

export function useReportListRefresh(reload, sources = []) {
  let active = true, activated = false
  const refresh = () => { if (active) void reload() }
  // 창 초점은 연달아 올 수 있다. 1초 안에 또 오면 다시 받지 않는다(저장 뒤 갱신은 늘 받는다)
  let focused = 0
  const focus = () => { const now = Date.now(); if (now - focused < FOCUS_GAP) return; focused = now; refresh() }
  const show = event => { if (event.persisted) refresh() }
  watch([reportListChanges.version, ...sources], refresh)
  onActivated(() => { active = true; if (activated) refresh(); activated = true })
  onDeactivated(() => { active = false })
  onMounted(() => { window.addEventListener('focus', focus); window.addEventListener('pageshow', show) })
  onBeforeUnmount(() => { active = false; window.removeEventListener('focus', focus); window.removeEventListener('pageshow', show) })
}
