import { onBeforeUnmount, onMounted, ref } from 'vue'

// 부품이 화면에 처음 들어온 때를 알려 준다. 아래쪽에 있어 아직 보이지 않는 차트가 미리 움직여 버리지 않게, 보일 때 시작하려는 곳에서 쓴다.
// target: 지켜볼 요소의 ref. onSeen: 처음 보였을 때 한 번 부른다. 돌려주는 값은 보였는지를 담은 ref
export function useSeen(target, onSeen) {
  const seen = ref(false)
  let observer
  const mark = () => { if (seen.value) return; seen.value = true; observer?.disconnect(); onSeen?.() }
  onMounted(() => {
    if (!target.value || typeof IntersectionObserver === 'undefined') return mark()
    observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) mark() }, { threshold: 0.25 })
    observer.observe(target.value)
  })
  onBeforeUnmount(() => observer?.disconnect())
  return seen
}
