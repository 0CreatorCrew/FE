import { businessStorage } from './businessStorage'
// 물어보기에서 나눈 말. 이 탭에 보관하고 명시적 업무 초기화에서만 비운다. 로그아웃은 보존한다.
import { reactive, watch } from 'vue'

const KEY = 'yield-rca-chat'
let saved = []
try {
  saved = JSON.parse(businessStorage.getItem(KEY) || '[]')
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
      businessStorage.setItem(KEY, JSON.stringify(log))
    } catch {
      /* 무시 */
    }
  },
  { deep: true },
)
