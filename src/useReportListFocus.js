import { nextTick, onBeforeUnmount, watch } from 'vue'
import { createReportListFocus } from './reportListFocus'

// 로딩·필터 정규화와 DOM 반영이 끝난 요청 한 번만 소비한다.
export function useReportListFocus(groups, rows, panel, resolve, reveal, stateKey, initialFocus = null) {
  const request = createReportListFocus(window.history.state?.[stateKey] ?? initialFocus)
  let active = true
  onBeforeUnmount(() => { active = false })
  watch([groups, rows], async () => {
    const row = request.take(groups.value, resolve)
    if (!row) return
    reveal(row)
    await nextTick()
    const scrolled = active && !!panel.value?.scrollToRow(row.id)
    request.complete(scrolled)
    if (scrolled) {
      const state = { ...window.history.state }; delete state[stateKey]
      window.history.replaceState(state, '')
    }
  }, { flush: 'post', immediate: true })
}
