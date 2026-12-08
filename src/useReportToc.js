import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

export function reportTocHeight(viewportHeight, top, inset) {
  return Math.max(0, viewportHeight - Math.max(top, inset) - inset)
}
// 문서 전체 높이 대신 현재 화면에서 목차가 차지할 수 있는 높이를 쓴다.
export function useReportToc(root) {
  const toc = ref(null), height = ref(null)
  let observer, frame
  function measure() {
    frame = undefined
    if (!toc.value) return
    const inset = parseFloat(getComputedStyle(toc.value).getPropertyValue('--space-16')) || 0
    height.value = reportTocHeight(window.visualViewport?.height ?? window.innerHeight, toc.value.getBoundingClientRect().top, inset)
  }
  function schedule() { if (frame === undefined) frame = requestAnimationFrame(measure) }
  onMounted(() => {
    measure()
    observer = new ResizeObserver(schedule)
    if (root.value) observer.observe(root.value)
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, { passive: true })
    window.visualViewport?.addEventListener('resize', schedule)
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    if (frame !== undefined) cancelAnimationFrame(frame)
    window.removeEventListener('resize', schedule)
    window.removeEventListener('scroll', schedule)
    window.visualViewport?.removeEventListener('resize', schedule)
  })
  return { toc, tocStyle: computed(() => height.value === null ? undefined : { '--redit-toc-height': `${height.value}px` }) }
}
