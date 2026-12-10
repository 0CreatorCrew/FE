// 물어보기의 실제 서버 연결. 대화를 만들고(POST /chat/threads) 질문을 보내면(POST …/messages) 같은 요청에서 SSE로 답이 온다.
// 한 줄은 `event: <type>` + `data: {type, content}`. status(살펴보는 과정), delta(답 조각)가 오고 done 또는 error 한 건으로 끝난다. [DONE] 줄은 없다.
import { ApiError, http, open } from './http'
import { parseEvents } from './sse'
import { REAL_AUTH } from './authConfig'

export const REAL_CHAT = REAL_AUTH && import.meta.env.VITE_CHAT_API === 'real'
export const CHAT_BUSY = '앞 질문에 답하는 중입니다. 답이 끝난 뒤 다시 물어봐 주세요'
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i
export const chatThreadId = value => (typeof value === 'string' && UUID.test(value) ? value : null)
const TOOL_KIND = 'DB', DOC_KIND = '문서'

// done의 출처를 화면이 그리는 모양으로 맞춘다. 문서는 문서 이름과 제목, 조회 도구는 도구 이름으로 적는다. 같은 것은 한 번만
export function chatSources(done) {
  const seen = new Set(), out = []
  const add = (kind, label) => {
    label = String(label ?? '').trim()
    if (!label || seen.has(kind + label)) return
    seen.add(kind + label); out.push({ kind, label })
  }
  for (const s of Array.isArray(done?.sources) ? done.sources : []) add(DOC_KIND, [s?.document, s?.heading].filter(v => typeof v === 'string' && v.trim()).join(' / '))
  for (const tool of Array.isArray(done?.tools_used) ? done.tools_used : []) add(TOOL_KIND, tool)
  return out
}

// 받은 이벤트를 차례로 넘긴다. done의 content를 돌려준다. done 없이 끝나면 끊긴 것이다
export function createChatApi({ post = (path, body) => http.post(path, body), openStream = open } = {}) {
  async function thread(title) {
    const made = await post('/chat/threads', { title: String(title).slice(0, 200) })
    const id = chatThreadId(made?.thread_id)
    if (!id) throw new ApiError(0, '대화를 만들지 못했습니다')
    return id
  }
  async function ask(threadId, message, { onStatus = () => {}, onDelta = () => {}, signal } = {}) {
    let res
    try {
      res = await openStream(`/chat/threads/${threadId}/messages`, { method: 'POST', body: { message }, signal, timeout: 0, accept: 'text/event-stream' })
    } catch (error) {
      if (error?.status === 409) throw Object.assign(new ApiError(409, CHAT_BUSY), { busy: true })
      throw error
    }
    if (!res.body || !res.headers.get('Content-Type')?.toLowerCase().startsWith('text/event-stream')) throw new ApiError(0, '답을 받지 못했습니다')
    const reader = res.body.getReader(), decoder = new TextDecoder()
    let buffer = ''
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        const parsed = parseEvents(buffer + decoder.decode(value, { stream: true }))
        buffer = parsed.rest
        for (const event of parsed.events) {
          const type = event.value?.type, content = event.value?.content
          if (type === 'status' && typeof content?.text === 'string' && content.text) onStatus(content.text)
          else if (type === 'delta' && typeof content?.text === 'string') onDelta(content.text)
          else if (type === 'done' && content && typeof content.answer === 'string') return content
          else if (type === 'error') throw new ApiError(0, typeof content?.message === 'string' ? content.message : '답을 만들지 못했습니다')
        }
      }
    } finally {
      await reader.cancel().catch(() => {})
    }
    throw new ApiError(0, '응답이 중간에 끊겼습니다')
  }
  return { thread, ask }
}
export const chatApi = createChatApi()
