import { onBeforeUnmount, onMounted, ref } from 'vue'
import { riseAt, riseEnd } from './chartRise'
// 차례 없이 모든 점이 함께 움직이므로 점 하나의 시간만큼만 돈다
const END = riseEnd(1)

// 차트가 그려질 때 쓰는 움직임 하나. 0(가운데의 한 줄)에서 1(제 값) 사이 어디에 있는지 알려 주는 함수를 돌려준다(모든 점이 같은 때에 움직인다).
// 수율 대시보드의 차트와 같은 빠르기다. 움직임 줄이기에서는 처음부터 1이다.
// auto가 거짓이면 화면에 붙을 때 시작하지 않고, 돌려준 함수의 play()를 부를 때마다 처음부터 다시 움직인다(자료가 온 뒤에 시작하려는 곳에서 쓴다)
export function useRise({ auto = true } = {}) {
  const seconds = ref(0)
  let frame = 0
  const play = () => {
    cancelAnimationFrame(frame)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { seconds.value = END; return }
    const began = performance.now()
    const step = (now) => {
      seconds.value = Math.max(0, (now - began) / 1000)
      if (seconds.value < END) frame = requestAnimationFrame(step)
    }
    seconds.value = 0
    frame = requestAnimationFrame(step)
  }
  onMounted(() => { if (auto) play() })
  onBeforeUnmount(() => cancelAnimationFrame(frame))
  const rise = () => riseAt(seconds.value)
  rise.play = play
  return rise
}
