import { businessStorage } from './businessStorage'
// 물어보기에서 나눈 말. 대화 여러 개를 이 탭에 보관하고 명시적 업무 초기화에서만 비운다. 로그아웃은 보존한다.
import { reactive, watch } from 'vue'
import { asSources } from './askView'

const KEY = 'yield-rca-chats'
const OLD = 'yield-rca-chat' // 대화가 하나뿐이던 때의 열쇠
export const KEEP = 30 // 남겨 두는 대화 수
export const TALK = 60 // 대화 하나에 남겨 두는 말 수(문답 30번). 넘으면 오래된 문답부터 버린다
// 저장하는 글자 수의 한도. 저장소(크롬에서 약 524만 자)는 초안, 제출, 검토와 나눠 쓰므로 3분의 1 아래로 잡는다
// 말 수만으로는 긴 답을 막지 못한다. 넘으면 오래된 대화부터 버린다
export const ROOM = 1_500_000
export const LOST = '답을 받지 못했습니다. 다시 물어봐 주세요'
const EMPTY = Object.freeze([])
// 서버가 준 대화 번호(thread_id). 실제 연결에서만 생기고, 같은 대화의 다음 질문을 이어 보낼 때 쓴다
const SERVER = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i

// 저장된 말 하나를 지금 화면이 그리는 모양으로 맞춘다. 모양이 틀리면 null
function said(m) {
  if (!m || typeof m !== 'object' || typeof m.text !== 'string' || !m.text) return null
  if (m.me) return { me: true, text: m.text }
  const sources = asSources(m.sources)
  if (m.none || !sources.length) return { none: true, text: m.text }
  const steps = Array.isArray(m.steps) && Number.isFinite(m.sec) ? m.steps.map(String) : []
  // 이동 단추는 이 사이트 안의 주소일 때만 살린다
  const link = Array.isArray(m.link) && typeof m.link[0] === 'string' && typeof m.link[1] === 'string' && /^\/(?!\/)/.test(m.link[1]) ? [m.link[0], m.link[1]] : null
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
    .map((t) => ({ id: t.id, title: String(t.title ?? ''), at: String(t.at ?? ''), log: talk(t.log), ...(SERVER.test(t.server) ? { server: t.server } : {}) }))
    .filter((t) => t.log.length)
    .slice(0, KEEP)
  return { threads, current: threads.some((t) => t.id === saved?.current) ? saved.current : null }
}

export function makeChat({ threads = [], current = null } = {}) {
  return reactive({
    threads, // { id, title(첫 질문), at(시작한 시각), log }
    current, // 열려 있는 대화. 새 대화는 첫 질문을 보낼 때 생긴다
    busy: null, // 답을 기다리는 대화
    live: null, // 지금 받고 있는 답 { id, steps(살펴보는 과정), text(이어 붙는 답) }. 저장하지 않는다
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
      this.live = { id: this.current, steps: [], text: '' }
      return this.current
    },
    // 받는 중인 답에 살펴보는 과정 한 줄을 더하거나(note) 답 조각을 이어 붙인다(grow). 그사이 비웠거나 지운 대화면 버린다
    note(id, turn, step) {
      if (turn === this.turn && this.live?.id === id && this.live.steps.at(-1) !== step) this.live.steps.push(step)
    },
    grow(id, turn, piece) {
      if (turn === this.turn && this.live?.id === id) this.live.text += piece
    },
    // 받은 답을 질문한 대화에 넣는다. 그사이 다른 대화를 열었어도 제자리에 들어간다
    // 그사이 비웠거나(turn) 그 대화를 지웠으면 버린다. 넣었으면 true
    settle(id, turn, entry) {
      if (turn !== this.turn) return false
      if (this.busy === id) this.busy = null
      if (this.live?.id === id) this.live = null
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
      if (this.live?.id === id) this.live = null
    },
    reset() {
      this.threads = []
      this.current = null
      this.busy = null
      this.live = null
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
        // 대화마다 한 번씩만 직렬화해 크기를 잰다. 한도를 넘으면 넘은 만큼을 오래된 것부터 한꺼번에 버린다
        // 열려 있는 대화와 답을 기다리는 대화는 버리지 않는다. 버릴 것이 없으면 그대로 적는다
        const parts = chat.threads.map((t) => JSON.stringify(t))
        let over = parts.reduce((n, part) => n + part.length + 1, 0) - ROOM
        const drop = new Set()
        for (let at = chat.threads.length - 1; at >= 0 && over > 0; at--) {
          const { id } = chat.threads[at]
          if (id === chat.current || id === chat.busy) continue
          drop.add(id)
          over -= parts[at].length + 1
        }
        if (drop.size) {
          chat.threads = chat.threads.filter((t) => !drop.has(t.id)) // 줄어든 목록으로 이 감시가 한 번 더 돈다
          return
        }
        const body = `{"threads":[${parts.join(',')}],"current":${JSON.stringify(chat.current)}}`
        storage.setItem(KEY, body)
        storage.removeItem(OLD)
      } catch {
        /* 무시 */
      }
    },
    { deep: true },
  )
  return chat
}
// 접근이 막힌 저장소는 keptChat에서 빈 대화로 시작한다.
export const chat = keptChat(businessStorage)
