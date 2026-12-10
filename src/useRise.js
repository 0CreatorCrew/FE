import { onBeforeUnmount, onMounted, ref } from 'vue'
import { riseAt, RISE_SECONDS } from './chartRise'

// 차트가 그려질 때 쓰는 움직임 하나. 0(가운데의 한 줄)에서 1(제 모양)까지 가는 값을 돌려준다.
// 수율 대시보드의 차트와 같은 빠르기다. 움직임 줄이기에서는 처음부터 1이다
export function useRise() {
  const rise = ref(0)
  let frame = 0
  onMounted(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { rise.value = 1; return }
    const began = performance.now()
    const step = (now) => {
      const seconds = Math.max(0, (now - began) / 1000)
      rise.value = riseAt(seconds)
      if (seconds < RISE_SECONDS) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  })
  onBeforeUnmount(() => cancelAnimationFrame(frame))
  return rise
}
