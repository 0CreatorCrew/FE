import { expect, it, vi } from 'vitest'
import { CHAT_BUSY, chatSources, createChatApi } from './chatApi'
import { ApiError } from './http'
import { makeChat, restore } from './chat'

const ID = '00112233-4455-6677-8899-aabbccddeeff'
const frame = (type, content) => `event: ${type}\ndata: ${JSON.stringify({ type, content })}\n\n`
// 조각을 일부러 줄 중간에서 끊어 보낸다
function response(text, cut = 37) {
  const bytes = new TextEncoder().encode(text), parts = []
  for (let at = 0; at < bytes.length; at += cut) parts.push(bytes.slice(at, at + cut))
  let i = 0
  return { headers: { get: () => 'text/event-stream; charset=utf-8' }, body: { getReader: () => ({ read: async () => (i < parts.length ? { value: parts[i++], done: false } : { done: true }), cancel: async () => {} }) } }
}

it('대화를 만들고, status와 delta를 온 차례대로 넘긴 뒤 done을 돌려준다', async () => {
  const post = vi.fn(async () => ({ thread_id: ID })), openStream = vi.fn(async () => response(
    frame('status', { stage: 1, text: '배치 값을 조회하는 중', data: {} }) + ': ping\n\n' + frame('delta', { text: 'Batch 851은 ' }) + frame('delta', { text: '하한보다 낮습니다' })
    + frame('done', { answer: 'Batch 851은 하한보다 낮습니다', sources: [], tools_used: ['get_batch_yield'] })))
  const api = createChatApi({ post, openStream }), seen = []
  expect(await api.thread('Batch 851이 왜 낮나요')).toBe(ID)
  expect(post).toHaveBeenCalledWith('/chat/threads', { title: 'Batch 851이 왜 낮나요' })
  const done = await api.ask(ID, '왜 낮나요', { onStatus: s => seen.push(['s', s]), onDelta: d => seen.push(['d', d]) })
  expect(openStream.mock.calls[0][0]).toBe(`/chat/threads/${ID}/messages`)
  expect(openStream.mock.calls[0][1]).toMatchObject({ method: 'POST', body: { message: '왜 낮나요' }, accept: 'text/event-stream' })
  expect(seen).toEqual([['s', '배치 값을 조회하는 중'], ['d', 'Batch 851은 '], ['d', '하한보다 낮습니다']])
  expect(done.answer).toBe('Batch 851은 하한보다 낮습니다')
})
it('error 이벤트, done 없는 끊김, 앞 질문에 답하는 중(409)을 가려 던진다', async () => {
  const fail = createChatApi({ openStream: async () => response(frame('error', { message: '답을 만들지 못했습니다', run_id: 'r' })) })
  await expect(fail.ask(ID, 'q')).rejects.toThrow('답을 만들지 못했습니다')
  const cut = createChatApi({ openStream: async () => response(frame('delta', { text: '반쯤' })) })
  await expect(cut.ask(ID, 'q')).rejects.toThrow('응답이 중간에 끊겼습니다')
  const busy = createChatApi({ openStream: async () => { throw new ApiError(409, '충돌') } })
  await expect(busy.ask(ID, 'q')).rejects.toMatchObject({ busy: true, message: CHAT_BUSY })
  const bad = createChatApi({ post: async () => ({ thread_id: 'x' }) })
  await expect(bad.thread('q')).rejects.toThrow('대화를 만들지 못했습니다')
})
it('출처는 문서와 조회 도구를 한 번씩만 적는다', () => {
  expect(chatSources({ sources: [{ document: 'KGMP 해설서', heading: '수율' }, { document: 'KGMP 해설서', heading: '수율' }, { document: '', heading: '' }], tools_used: ['get_batch_yield', 'get_batch_yield'] }))
    .toEqual([{ kind: '문서', label: 'KGMP 해설서 / 수율' }, { kind: 'DB', label: 'get_batch_yield' }])
  expect(chatSources({})).toEqual([])
})
it('받는 중인 답은 그 대화에만 붙고, 답이 들어가거나 대화를 지우면 사라진다', () => {
  const chat = makeChat(), turn = chat.turn, id = chat.ask('질문')
  chat.note(id, turn, '조회 중'); chat.note(id, turn, '조회 중'); chat.grow(id, turn, '답 '); chat.grow(id, turn, '조각'); chat.note(id + 1, turn, '남의 것'); chat.grow(id, turn + 1, '늦은 것')
  expect(chat.live).toEqual({ id, steps: ['조회 중'], text: '답 조각' })
  chat.settle(id, turn, { none: true, text: '끝' }); expect(chat.live).toBe(null)
  const again = chat.ask('또'); chat.remove(again); expect(chat.live).toBe(null)
})
it('서버 대화 번호는 모양이 맞을 때만 되살린다', () => {
  const log = [{ me: true, text: 'q' }, { none: true, text: 'a' }]
  const out = restore({ threads: [{ id: 1, title: 'q', at: '', log, server: ID }, { id: 2, title: 'q', at: '', log, server: '../x' }], current: 1 })
  expect(out.threads[0].server).toBe(ID); expect('server' in out.threads[1]).toBe(false)
})
