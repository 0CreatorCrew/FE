import { watch, onMounted, onBeforeUnmount, onActivated, onDeactivated } from 'vue'
import { reportListChanges } from './reportListChanges'

export function useReportListRefresh(reload, sources = []) {
  let active = true, activated = false
  const refresh = () => { if (active) void reload() }
  const show = event => { if (event.persisted) refresh() }
  watch([reportListChanges.version, ...sources], refresh)
  onActivated(() => { active = true; if (activated) refresh(); activated = true })
  onDeactivated(() => { active = false })
  onMounted(() => { window.addEventListener('focus', refresh); window.addEventListener('pageshow', show) })
  onBeforeUnmount(() => { active = false; window.removeEventListener('focus', refresh); window.removeEventListener('pageshow', show) })
}
