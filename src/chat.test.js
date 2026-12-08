import { describe, expect, it } from 'vitest'
import { KEEP, makeChat, restore } from './chat'

describe('물어보기 대화 보관', () => {
  it('첫 질문이 새 대화를 만들고 그 질문이 제목이 된다', () => {
    const chat = makeChat()
    const id = chat.ask('Batch 851이 왜 낮나요', '1월 22일 (금) 오전 4:12')
    expect(chat.threads).toHaveLength(1)
    expect(chat.threads[0]).toMatchObject({ id, title: 'Batch 851이 왜 낮나요', at: '1월 22일 (금) 오전 4:12' })
    expect(chat.current).toBe(id)
    chat.ask('Batch 850과 851 비교')
    expect(chat.threads).toHaveLength(1)
    expect(chat.log.map((m) => m.text)).toEqual(['Batch 851이 왜 낮나요', 'Batch 850과 851 비교'])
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

  it('답은 다른 대화를 열어도 질문한 대화에 들어간다', () => {
    const chat = makeChat()
    const first = chat.ask('Batch 851이 왜 낮나요')
    chat.fresh()
    chat.ask('Batch 829 알려줘')
    chat.answer(first, { text: '셋업 폐기가 24,254정이었습니다.' })
    expect(chat.log).toHaveLength(1)
    chat.open(first)
    expect(chat.log.map((m) => m.text)).toEqual(['Batch 851이 왜 낮나요', '셋업 폐기가 24,254정이었습니다.'])
  })

  it('지운 대화에 온 답은 버리고, 열려 있던 대화를 지우면 빈 대화가 된다', () => {
    const chat = makeChat()
    const id = chat.ask('Batch 851이 왜 낮나요')
    chat.remove(id)
    chat.answer(id, { text: '늦게 온 답' })
    expect(chat.threads).toEqual([])
    expect(chat.current).toBe(null)
    expect(chat.log).toEqual([])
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

  it('초기화하면 모두 비우고, 기다리던 답이 끼어들지 못하게 차례를 올린다', () => {
    const chat = makeChat()
    chat.busy = chat.ask('Batch 851이 왜 낮나요')
    const turn = chat.turn
    chat.reset()
    expect(chat.threads).toEqual([])
    expect(chat.busy).toBe(null)
    expect(chat.turn).toBe(turn + 1)
  })
})

describe('저장된 대화 되살리기', () => {
  it('대화가 하나뿐이던 때의 저장분은 대화 하나로 옮긴다', () => {
    const old = [{ me: true, text: 'Batch 851이 왜 낮나요' }, { text: '셋업 폐기가 24,254정이었습니다.' }]
    expect(restore(null, old)).toEqual({ threads: [{ id: 1, title: 'Batch 851이 왜 낮나요', at: '', log: old }], current: 1 })
  })

  it('모양이 틀린 대화는 버리고, 없는 대화를 가리키면 새 대화로 연다', () => {
    const good = { id: 3, title: '하한', at: '', log: [{ me: true, text: '하한' }] }
    const got = restore({ threads: [good, { id: 'x', log: [1] }, { id: 4, log: [] }, null], current: 9 })
    expect(got).toEqual({ threads: [good], current: null })
  })

  it('저장된 것이 없으면 빈 채로 시작한다', () => {
    expect(restore(null, null)).toEqual({ threads: [], current: null })
    expect(restore('깨진 값', 'x')).toEqual({ threads: [], current: null })
  })
})
