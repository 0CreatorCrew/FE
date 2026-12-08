import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { KEEP, LOST, ROOM, TALK, keptChat, makeChat, restore } from './chat'

const Q = { me: true, text: 'Batch 851이 왜 낮나요' }
const A = { text: '셋업 폐기가 24,254정이었습니다.', sources: [{ kind: 'DB', label: '타정 기록' }], steps: ['타정 기록에서 찾음'], sec: 1, link: null }

describe('물어보기 대화 보관', () => {
  it('첫 질문이 새 대화를 만들고 그 질문이 제목이 된다', () => {
    const chat = makeChat()
    const id = chat.ask(Q.text, '1월 22일 (금) 오전 4:12')
    expect(chat.threads).toHaveLength(1)
    expect(chat.threads[0]).toMatchObject({ id, title: Q.text, at: '1월 22일 (금) 오전 4:12' })
    expect(chat.current).toBe(id)
    expect(chat.busy).toBe(id)
    chat.settle(id, chat.turn, A)
    chat.ask('Batch 850과 851 비교')
    expect(chat.threads).toHaveLength(1)
    expect(chat.log.map((m) => m.text)).toEqual([Q.text, A.text, 'Batch 850과 851 비교'])
  })

  it('새 대화를 시작하면 앞의 대화는 기록에 남고 새 대화가 맨 위에 온다', () => {
    const chat = makeChat()
    const first = chat.ask('하한 97.684가 뭔가요')
    chat.fresh()
    expect(chat.log).toEqual([])
    const second = chat.ask('Batch 829 알려줘')
    expect(second).not.toBe(first)
    expect(chat.threads.map((t) => t.title)).toEqual(['Batch 829 알려줘', '하한 97.684가 뭔가요'])
  })

  it('답은 다른 대화를 열어도 질문한 대화에 들어가고 기다림이 끝난다', () => {
    const chat = makeChat()
    const first = chat.ask(Q.text)
    chat.fresh()
    expect(chat.settle(first, chat.turn, A)).toBe(true)
    expect(chat.busy).toBe(null)
    expect(chat.log).toEqual([])
    chat.open(first)
    expect(chat.log.map((m) => m.text)).toEqual([Q.text, A.text])
  })

  it('기다리던 대화를 지우면 기다림이 끝나고, 늦게 온 답은 버린다', () => {
    const chat = makeChat()
    const id = chat.ask(Q.text)
    chat.remove(id)
    expect(chat.busy).toBe(null)
    expect(chat.current).toBe(null)
    expect(chat.settle(id, chat.turn, A)).toBe(false)
    expect(chat.threads).toEqual([])
  })

  it('지운 대화의 번호를 다시 쓰지 않아서, 늦게 온 답이 새 대화에 끼어들지 않는다', () => {
    const chat = makeChat()
    const gone = chat.ask(Q.text)
    const turn = chat.turn
    chat.remove(gone)
    const next = chat.ask('Batch 829 알려줘')
    expect(next).not.toBe(gone)
    expect(chat.settle(gone, turn, A)).toBe(false)
    expect(chat.busy).toBe(next) // 새 질문의 기다림은 그대로다
    expect(chat.log).toEqual([{ me: true, text: 'Batch 829 알려줘' }])
  })

  it(`대화는 ${KEEP}개까지만 남기고 오래된 것부터 버린다`, () => {
    const chat = makeChat()
    for (let i = 1; i <= KEEP + 2; i++) {
      chat.fresh()
      chat.ask(`Batch ${800 + i} 알려줘`)
    }
    expect(chat.threads).toHaveLength(KEEP)
    expect(chat.threads[0].title).toBe(`Batch ${800 + KEEP + 2} 알려줘`)
    expect(chat.threads.at(-1).title).toBe('Batch 803 알려줘')
    expect(new Set(chat.threads.map((t) => t.id)).size).toBe(KEEP)
  })

  it(`대화 하나에는 말을 ${TALK}개까지만 남기고 오래된 문답부터 버린다`, () => {
    const chat = makeChat()
    for (let i = 1; i <= TALK; i++) {
      const id = chat.ask(`Batch ${800 + i} 알려줘`)
      chat.settle(id, chat.turn, A)
      expect(chat.log.length).toBeLessThanOrEqual(TALK)
    }
    expect(chat.log).toHaveLength(TALK)
    expect(chat.log[0]).toEqual({ me: true, text: `Batch ${800 + TALK / 2 + 1} 알려줘` })
    expect(chat.log.at(-2)).toEqual({ me: true, text: `Batch ${800 + TALK} 알려줘` })
    expect(chat.threads[0].title).toBe('Batch 801 알려줘')
  })

  it('초기화하면 모두 비우고, 기다리던 답은 버린다', () => {
    const chat = makeChat()
    const id = chat.ask(Q.text)
    const turn = chat.turn
    chat.reset()
    expect(chat.threads).toEqual([])
    expect(chat.busy).toBe(null)
    const again = chat.ask('Batch 829 알려줘')
    expect(chat.settle(id, turn, A)).toBe(false)
    expect(chat.busy).toBe(again)
    expect(chat.log).toHaveLength(1)
  })
})

describe('저장된 대화 되살리기', () => {
  it('대화가 하나뿐이던 때의 저장분은 대화 하나로 옮기고, 쉼표로 이은 출처는 딱지로 나눈다', () => {
    const old = [Q, { text: A.text, sources: '타정 기록, 보고서 목록', link: ['수율 대시보드에서 보기', '/monitoring?batch=851'] }]
    const got = restore(null, old)
    expect(got.current).toBe(1)
    expect(got.threads).toHaveLength(1)
    expect(got.threads[0]).toMatchObject({ id: 1, title: Q.text })
    expect(got.threads[0].log[1]).toEqual({
      text: A.text,
      sources: [
        { kind: 'DB', label: '타정 기록' },
        { kind: '문서', label: '보고서 목록' },
      ],
      steps: [],
      link: ['수율 대시보드에서 보기', '/monitoring?batch=851'],
    })
  })

  it('모양이 틀린 대화와 말, 번호가 겹친 대화는 버리고, 없는 대화를 가리키면 새 대화로 연다', () => {
    const got = restore({
      threads: [
        { id: 3, title: '하한', at: '', log: [null, Q, 'x', { text: 7 }, A] },
        { id: 3, title: '겹친 번호', log: [Q, A] },
        { id: 'x', log: [Q, A] },
        { id: 4, log: [null] },
        null,
      ],
      current: 9,
    })
    expect(got).toEqual({ threads: [{ id: 3, title: '하한', at: '', log: [Q, A] }], current: null })
  })

  it('답을 기다리다 새로 고쳐 질문으로 끝난 대화에는 답을 못 받았다고 적는다', () => {
    const got = restore({ threads: [{ id: 2, title: Q.text, at: '', log: [Q] }], current: 2 })
    expect(got.threads[0].log).toEqual([Q, { none: true, text: LOST }])
  })

  it('되살린 번호 뒤부터 새 번호를 준다', () => {
    const chat = makeChat(restore({ threads: [{ id: 7, title: Q.text, at: '', log: [Q, A] }], current: null }))
    expect(chat.ask('Batch 829 알려줘')).toBe(8)
  })

  it('저장된 것이 없으면 빈 채로 시작한다', () => {
    expect(restore(null, null)).toEqual({ threads: [], current: null })
    expect(restore('깨진 값', 'x')).toEqual({ threads: [], current: null })
    expect(restore(null, [null])).toEqual({ threads: [], current: null })
  })
})

describe('저장소에 적기', () => {
  const fake = (init = {}) => {
    const data = { ...init }
    return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v), removeItem: (k) => delete data[k] }
  }

  it('대화가 바뀌면 새 열쇠에 적고 옛 열쇠는 지운다', async () => {
    const storage = fake({ 'yield-rca-chat': JSON.stringify([Q, { text: A.text, sources: '타정 기록' }]) })
    const chat = keptChat(storage)
    expect(chat.log).toHaveLength(2)
    const id = chat.ask('Batch 829 알려줘')
    await nextTick()
    expect(storage.data['yield-rca-chat']).toBeUndefined()
    const saved = JSON.parse(storage.data['yield-rca-chats'])
    expect(saved.current).toBe(id)
    expect(saved.threads[0].log).toHaveLength(3)
    expect(saved.busy).toBeUndefined() // 기다림은 적지 않는다
  })

  it('저장소가 깨져 있거나 쓰지 못해도 터지지 않는다', async () => {
    const chat = keptChat({ getItem: () => '{깨짐', setItem: () => { throw new Error('가득 참') }, removeItem() {} })
    chat.ask(Q.text)
    await nextTick()
    expect(chat.log).toHaveLength(1)
  })

  it('저장할 글자가 한도를 넘으면 오래된 대화부터 버려 한도 안에 든다', async () => {
    const storage = fake()
    const chat = keptChat(storage)
    const long = '가'.repeat(ROOM / 4)
    for (let i = 1; i <= 6; i++) {
      chat.fresh()
      const id = chat.ask(`Batch ${800 + i} 알려줘`)
      chat.settle(id, chat.turn, { ...A, text: long })
      for (let n = 0; n < 4; n++) await nextTick()
    }
    expect(storage.data['yield-rca-chats'].length).toBeLessThanOrEqual(ROOM)
    expect(chat.threads.map((t) => t.title)).toEqual(['Batch 806 알려줘', 'Batch 805 알려줘', 'Batch 804 알려줘'])
    expect(chat.current).toBe(chat.threads[0].id)
  })

  it('한도를 넘겨도 열려 있는 대화와 답을 기다리는 대화는 버리지 않는다', async () => {
    const chat = keptChat(fake())
    const long = '가'.repeat(ROOM / 3)
    const ids = []
    for (let i = 1; i <= 3; i++) {
      chat.fresh()
      ids.push(chat.ask(`Batch ${800 + i} 알려줘`))
      chat.settle(ids.at(-1), chat.turn, { ...A, text: i < 3 ? long : A.text })
      for (let n = 0; n < 4; n++) await nextTick()
    }
    // 가장 오래된 대화를 열어 묻는다. 답이 들어오며 한도를 넘는다
    chat.open(ids[0])
    chat.ask('Batch 850과 851 비교')
    chat.fresh() // 기다리는 동안 새 대화 화면으로 간다
    for (let n = 0; n < 4; n++) await nextTick()
    expect(chat.busy).toBe(ids[0])
    chat.open(ids[0])
    chat.settle(ids[0], chat.turn, { ...A, text: long })
    for (let n = 0; n < 6; n++) await nextTick()
    expect(chat.current).toBe(ids[0])
    expect(chat.log).toHaveLength(4)
    expect(chat.threads.map((t) => t.id)).toEqual([ids[2], ids[0]]) // 그다음으로 오래된 것이 버려졌다
  })

  it('저장소가 아예 없어도 빈 채로 시작해 그대로 쓸 수 있다', async () => {
    const chat = keptChat(null)
    chat.ask(Q.text)
    await nextTick()
    expect(chat.log).toHaveLength(1)
  })

  it('저장분의 이동 단추는 이 사이트 안의 주소일 때만 살린다', () => {
    const log = [Q, { ...A, link: ['밖', 'https://evil.example'] }, Q, { ...A, link: ['밖', '//evil.example'] }, Q, { ...A, link: ['안', '/monitoring'] }]
    const got = restore({ threads: [{ id: 1, title: Q.text, at: '', log }], current: 1 })
    expect(got.threads[0].log.filter((m) => !m.me).map((m) => m.link)).toEqual([null, null, ['안', '/monitoring']])
  })
})
