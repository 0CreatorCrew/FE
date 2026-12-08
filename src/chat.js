// 물어보기에서 나눈 말. 대화 여러 개를 이 탭에 보관하고 명시적 업무 초기화에서만 비운다. 로그아웃은 보존한다.
import { reactive, watch } from 'vue'

const KEY = 'yield-rca-chats'
const OLD = 'yield-rca-chat' // 대화가 하나뿐이던 때의 열쇠
export const KEEP = 30 // 남겨 두는 대화 수
const EMPTY = Object.freeze([])

// 저장된 것을 그대로 믿지 않는다. 모양이 맞는 대화만 살리고, 옛 모양(말 목록 하나)은 대화 하나로 옮긴다
export function restore(saved, old) {
  if (!saved && Array.isArray(old) && old.length) {
    return { threads: [{ id: 1, title: String(old.find((m) => m?.me)?.text ?? ''), at: '', log: old }], current: 1 }
  }
  const threads = (Array.isArray(saved?.threads) ? saved.threads : [])
    .filter((t) => Number.isInteger(t?.id) && Array.isArray(t.log) && t.log.length)
    .map((t) => ({ id: t.id, title: String(t.title ?? ''), at: String(t.at ?? ''), log: t.log }))
    .slice(0, KEEP)
  return { threads, current: threads.some((t) => t.id === saved?.current) ? saved.current : null }
}

export function makeChat({ threads = [], current = null } = {}) {
  return reactive({
    threads, // { id, title(첫 질문), at(시작한 시각), log }
    current, // 열려 있는 대화. 새 대화는 첫 질문을 보낼 때 생긴다
    busy: null, // 답을 기다리는 대화
    turn: 0, // 비울 때마다 올린다. 답을 기다리던 질문이 비운 뒤에 끼어들지 않게 한다
    // 말 하나는 { me: true, text } 또는 { text, sources, steps, sec, link: [글자, 주소] }, 못 찾았으면 { none: true, text }
    get log() {
      return this.threads.find((t) => t.id === this.current)?.log ?? EMPTY
    },
    // 질문을 넣는다. 열린 대화가 없으면 이 질문을 제목으로 새 대화를 만든다. 넣은 대화의 번호를 돌려준다
    ask(text, at = '') {
      if (!this.threads.some((t) => t.id === this.current)) {
        const id = Math.max(0, ...this.threads.map((t) => t.id)) + 1
        this.threads.unshift({ id, title: text, at, log: [] })
        this.threads.splice(KEEP)
        this.current = id
      }
      this.threads.find((t) => t.id === this.current).log.push({ me: true, text })
      return this.current
    },
    // 답을 질문한 대화에 넣는다. 그사이 다른 대화를 열었어도 제자리에 들어가고, 지운 대화면 버린다
    answer(id, entry) {
      this.threads.find((t) => t.id === id)?.log.push(entry)
    },
    fresh() {
      this.current = null
    },
    open(id) {
      if (this.threads.some((t) => t.id === id)) this.current = id
    },
    remove(id) {
      this.threads = this.threads.filter((t) => t.id !== id)
      if (this.current === id) this.current = null
    },
    reset() {
      this.threads = []
      this.current = null
      this.busy = null
      this.turn++
    },
  })
}

const read = (key) => {
  try {
    return JSON.parse(sessionStorage.getItem(key) || 'null')
  } catch {
    return null // 저장소를 못 쓰면 빈 채로
  }
}
export const chat = makeChat(restore(read(KEY), read(OLD)))
watch(
  () => [chat.threads, chat.current],
  () => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ threads: chat.threads, current: chat.current }))
      sessionStorage.removeItem(OLD)
    } catch {
      /* 무시 */
    }
  },
  { deep: true },
)
