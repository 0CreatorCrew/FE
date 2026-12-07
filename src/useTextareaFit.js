import { onBeforeUnmount, onMounted } from 'vue'

// 두 입력란이 같은 측정식을 사용한다. 높이를 먼저 풀어야 삭제했을 때도 줄어든다.
export function useTextareaFit() {
  const boxes = new Set()
  function fit(el) {
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + (el.offsetHeight - el.clientHeight) + 'px'
  }
  const vFit = { mounted: (el) => (boxes.add(el), fit(el)), updated: fit, unmounted: (el) => boxes.delete(el) }
  const refit = () => boxes.forEach(fit)
  onMounted(() => window.addEventListener('resize', refit))
  onBeforeUnmount(() => window.removeEventListener('resize', refit))
  return { vFit, fit }
}
