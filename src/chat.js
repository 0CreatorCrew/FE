// 물어보기에서 나눈 말. 새로 고쳐도 남도록 이 탭의 저장소에 둔다. 로그아웃을 누르면 비운다.
import { reactive, watch } from 'vue'

const KEY = 'yield-rca-chat'
let saved = []
try {
  saved = JSON.parse(sessionStorage.getItem(KEY) || '[]')
} catch {
  /* 저장소를 못 쓰면 빈 채로 */
}

export const chat = reactive({
  log: Array.isArray(saved) ? saved : [], // { me: true, text } 또는 { text, sources, link: [글자, 주소] }, 못 찾았으면 { none: true, text }
  turn: 0, // 비울 때마다 올린다. 답을 기다리던 질문이 비운 뒤에 끼어들지 않게 한다
  reset() {
    this.log = []
    this.turn++
  },
})
watch(
  () => chat.log,
  (log) => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(log))
    } catch {
      /* 무시 */
    }
  },
  { deep: true },
)
