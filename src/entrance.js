import { onBeforeUnmount, onMounted, ref } from 'vue'

// 들어오는 움직임을 한 번만 보이게 하는 장치.
// 화면에 들어왔을 때와 메뉴로 화면을 바꿨을 때만 true를 돌려준다. 같은 화면에서 자료를 다시 불러와 부품이 새로 만들어지면 false라 다시 움직이지 않는다
const played = new Set()

export function nextVisit() { played.clear() }

export function firstEntrance(name) {
  if (played.has(name)) return false
  played.add(name)
  return true
}

// 부품에서 쓰는 꼴. 처음이면 true로 시작해 움직임이 끝날 즈음 false로 바뀐다. 그 뒤에는 자료가 바뀌어 요소가 새로 그려져도 움직이지 않는다
export function useEntrance(name, lasts = 2200) {
  const entering = ref(firstEntrance(name))
  let timer = 0
  onMounted(() => { if (entering.value) timer = setTimeout(() => { entering.value = false }, lasts) })
  onBeforeUnmount(() => clearTimeout(timer))
  return entering
}
