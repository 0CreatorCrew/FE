// 물어보기에서 나눈 말. 대화 여러 개를 이 탭에 보관하고 명시적 업무 초기화에서만 비운다. 로그아웃은 보존한다.
import { reactive, watch } from 'vue'
import { asSources } from './askView'

const KEY = 'yield-rca-chats'
const OLD = 'yield-rca-chat' // 대화가 하나뿐이던 때의 열쇠
export const KEEP = 30 // 남겨 두는 대화 수
export const TALK = 60 // 대화 하나에 남겨 두는 말 수(문답 30번). 넘으면 오래된 문답부터 버린다. 답이 2,000자여도 저장소 한도의 절반을 넘지 않는다
export const LOST = '답을 받지 못했습니다. 다시 물어봐 주세요'
const EMPTY = Object.freeze([])

// 저장된 말 하나를 지금 화면이 그리는 모양으로 맞춘다. 모양이 틀리면 null
function said(m) {
  if (!m || typeof m !== 'object' || typeof m.text !== 'string' || !m.text) return null
  if (m.me) return { me: true, text: m.text }
  const sources = asSources(m.sources)
  if (m.none || !sources.length) return { none: true, text: m.text }
  const steps = Array.isArray(m.steps) && Number.isFinite(m.sec) ? m.steps.map(String) : []
  const link = Array.isArray(m.link) && typeof m.link[0] === 'string' && typeof m.link[1] === 'string' ? [m.link[0], m.link[1]] : null
  return { text: m.text, sources, steps, ...(steps.length ? { sec: m.sec } : {}), link }
}
// 말 목록. 답을 기다리다 새로 고쳐서 질문으로 끝난 대화에는 답을 못 받았다고 적어 둔다
function talk(log) {
  const out = (Array.isArray(log) ? log : []).map(said).filter(Boolean).slice(-TALK)
  if (out.at(-1)?.me) out.push({ none: true, text: LOST })
  return out
}

// 저장된 것을 그대로 믿지 않는다. 모양이 맞는 대화만 살리고, 옛 모양(말 목록 하나)은 대화 하나로 옮긴다
export function restore(saved, old) {
  if (!saved && Array.isArray(old)) {
    const log = talk(old)
    return log.length ? { threads: [{ id: 1, title: log.find((m) => m.me)?.text ?? '', at: '', log }], current: 1 } : { threads: [], current: null }
  }
  const seen = new Set()
  const threads = (Array.isArray(saved?.threads) ? saved.threads : [])
    .filter((t) => Number.isInteger(t?.id) && !seen.has(t.id) && seen.add(t.id))
    .map((t) => ({ id: t.id, title: String(t.title ?? ''), at: String(t.at ?? ''), log: talk(t.log) }))
    .filter((t) => t.log.length)
    .slice(0, KEEP)
  return { threads, current: threads.some((t) => t.id === saved?.current) ? saved.current : null }
}

export function makeChat({ threads = [], current = null } = {}) {
  return reactive({
    threads, // { id, title(첫 질문), at(시작한 시각), log }
    current, // 열려 있는 대화. 새 대화는 첫 질문을 보낼 때 생긴다
    busy: null, // 답을 기다리는 대화
    turn: 0, // 비울 때마다 올린다. 답을 기다리던 질문이 비운 뒤에 끼어들지 않게 한다
    last: Math.max(0, ...threads.map((t) => t.id)), // 마지막으로 쓴 대화 번호. 지운 번호를 다시 쓰지 않는다
    // 말 하나는 { me: true, text } 또는 { text, sources, steps, sec, link: [글자, 주소] }, 못 찾았으면 { none: true, text }
    get log() {
      return this.threads.find((t) => t.id === this.current)?.log ?? EMPTY
    },
    // 질문을 넣고 답을 기다린다. 열린 대화가 없으면 이 질문을 제목으로 새 대화를 만든다. 넣은 대화의 번호를 돌려준다
    ask(text, at = '') {
      if (!this.threads.some((t) => t.id === this.current)) {
        const id = ++this.last
        this.threads.unshift({ id, title: text, at, log: [] })
        this.threads.splice(KEEP)
        this.current = id
      }
      const log = this.threads.find((t) => t.id === this.current).log
      if (log.length >= TALK) log.splice(0, log.length - TALK + 2)
      log.push({ me: true, text })
      this.busy = this.current
      return this.current
    },
    // 받은 답을 질문한 대화에 넣는다. 그사이 다른 대화를 열었어도 제자리에 들어간다
    // 그사이 비웠거나(turn) 그 대화를 지웠으면 버린다. 넣었으면 true
    settle(id, turn, entry) {
      if (turn !== this.turn) return false
      if (this.busy === id) this.busy = null
      const thread = this.threads.find((t) => t.id === id)
      thread?.log.push(entry)
      return !!thread
    },
    fresh() {
      this.current = null
    },
    open(id) {
      if (this.threads.some((t) => t.id === id)) this.current = id
    },
    // 답을 기다리던 대화를 지우면 기다림도 끝난다
    remove(id) {
      this.threads = this.threads.filter((t) => t.id !== id)
      if (this.current === id) this.current = null
      if (this.busy === id) this.busy = null
    },
    reset() {
      this.threads = []
      this.current = null
      this.busy = null
      this.turn++
    },
  })
}

const read = (storage, key) => {
  try {
    return JSON.parse(storage.getItem(key) || 'null')
  } catch {
    return null // 저장소를 못 쓰면 빈 채로
  }
}
// 저장소에서 되살리고, 바뀔 때마다 다시 적는다. 새 열쇠에 적고 나면 옛 열쇠는 지운다
export function keptChat(storage) {
  const chat = makeChat(restore(read(storage, KEY), read(storage, OLD)))
  watch(
    () => [chat.threads, chat.current],
    () => {
      try {
        storage.setItem(KEY, JSON.stringify({ threads: chat.threads, current: chat.current }))
        storage.removeItem(OLD)
      } catch {
        /* 무시 */
      }
    },
    { deep: true },
  )
  return chat
}
// 저장소가 없는 곳(시험)에서는 보관하지 않는다
export const chat = keptChat(typeof sessionStorage === 'undefined' ? { getItem: () => null, setItem() {}, removeItem() {} } : sessionStorage)
