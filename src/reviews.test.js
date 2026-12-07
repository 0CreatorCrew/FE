import { describe, expect, it, vi } from 'vitest'
import { createReviewStore, createReviewActions, QA_REVIEW } from './reviews'

const identity = { code: 13, batch: 851, docNo: 'RCA-851', submission: 'submitted-a' }
const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
}
const initialState = (comment = '') => ({ comment, status: QA_REVIEW.PENDING, processing: false, saving: false, error: '' })

describe('QA 검토 보관', () => {
  it('초기 mock의 명시적 검토 때 본문·분석을 복사하고 이후 저장이나 반환 객체 변경으로 바꾸지 않는다', () => {
    const storage = memory(), store = createReviewStore(storage)
    const source = { report: { docNo: identity.docNo }, analysis: { causes: [{ id: 'R1' }] } }, expected = structuredClone(source)
    expect(store.get(identity, null)).toBeNull()
    store.saveComment(identity, '확인', source)
    source.analysis.causes[0].id = '바뀐 원본'
    const result = store.decide(identity, '승인', QA_REVIEW.APPROVED, source)
    result.source.analysis.causes[0].id = '바뀐 반환값'
    expect(createReviewStore(storage).get(identity).source).toEqual(expected)
  })
  it('제품·배치·문서·제출 건별로 격리하며 새 저장소에서 의견과 결정을 복원한다', () => {
    const storage = memory(),
      store = createReviewStore(storage)
    store.saveComment(identity, '확인한 의견')
    for (const other of [{ code: 23 }, { batch: 850 }, { docNo: 'RCA-other' }, { submission: 'submitted-b' }]) {
      expect(store.get({ ...identity, ...other })).toEqual({ comment: '', status: QA_REVIEW.PENDING })
    }
    const returned = store.decide(identity, '확인한 의견', QA_REVIEW.CHANGES)
    returned.comment = '반환 객체 수정'
    expect(createReviewStore(storage).get(identity)).toEqual({ comment: '확인한 의견', status: QA_REVIEW.CHANGES })
  })
  it('보완 사유의 공백을 거부하고 승인에는 의견을 요구하지 않는다', () => {
    const store = createReviewStore(memory())
    expect(() => store.decide(identity, ' \n\t ', QA_REVIEW.CHANGES)).toThrow('사유')
    expect(store.get(identity).status).toBe(QA_REVIEW.PENDING)
    expect(store.decide(identity, '', QA_REVIEW.APPROVED).status).toBe(QA_REVIEW.APPROVED)
  })
  it('처리 후 재처리나 뒤늦은 의견 저장으로 결정을 덮지 않는다', () => {
    const store = createReviewStore(memory())
    store.decide(identity, '검토 완료', QA_REVIEW.APPROVED)
    expect(() => store.decide(identity, '보완', QA_REVIEW.CHANGES)).toThrow('이미 처리')
    expect(() => store.saveComment(identity, '늦은 의견')).toThrow('이미 처리')
    expect(store.get(identity)).toEqual({ comment: '검토 완료', status: QA_REVIEW.APPROVED })
  })
  it('쓰기 실패나 손상된 저장소를 성공으로 처리하거나 덮어쓰지 않는다', () => {
    const storage = memory(),
      store = createReviewStore(storage)
    store.saveComment(identity, '이전 의견')
    const failing = createReviewStore({
      ...storage,
      setItem: () => {
        throw new Error('저장 실패')
      },
    })
    expect(() => failing.decide(identity, '새 의견', QA_REVIEW.APPROVED)).toThrow('저장 실패')
    expect(store.get(identity)).toEqual({ comment: '이전 의견', status: QA_REVIEW.PENDING })
    storage.setItem('yield-qa-reviews', '{')
    expect(() => store.saveComment(identity, '덮기')).toThrow()
    expect(storage.getItem('yield-qa-reviews')).toBe('{')
  })
})

describe('QA 검토 입력과 처리', () => {
  it.each([
    [QA_REVIEW.APPROVED, 'Batch 851 RCA 조사 보고서를 승인했습니다'],
    [QA_REVIEW.CHANGES, 'Batch 851 RCA 조사 보고서의 보완을 요청했습니다'],
  ])('저장 성공 후 %s 결과만 한 번 알리고 자동 저장·중복 처리에서는 알리지 않는다', async (status, message) => {
    const state = initialState(),
      notify = vi.fn()
    let complete
    const waiting = new Promise((resolve) => {
      complete = resolve
    })
    const actions = createReviewActions(
      state,
      identity,
      async () => {},
      async () => {
        await waiting
        return { status }
      },
      notify,
    )
    actions.edit('검토 의견')
    const pending = actions.perform(status)
    expect(notify).not.toHaveBeenCalled()
    expect(await actions.perform(status)).toBe(false)
    complete()
    expect(await pending).toBe(true)
    expect(notify).toHaveBeenCalledExactlyOnceWith('ok', message)
    expect(await actions.perform(status)).toBe(false)
    actions.edit('처리 후 수정')
    expect(notify).toHaveBeenCalledTimes(1)
  })
  it('사유 검증과 API 실패는 실패로만 알리고 입력을 유지한다', async () => {
    const state = initialState(),
      notify = vi.fn(),
      decide = vi.fn(async () => {
        throw new Error('검토 저장 실패')
      })
    const actions = createReviewActions(state, identity, async () => {}, decide, notify)
    expect(await actions.perform(QA_REVIEW.CHANGES)).toBe(false)
    expect(decide).not.toHaveBeenCalled()
    expect(notify).toHaveBeenLastCalledWith('fail', '보완 요청 사유를 입력해 주세요')
    actions.edit('유지할 의견')
    expect(await actions.perform(QA_REVIEW.APPROVED)).toBe(false)
    expect(notify.mock.calls).toEqual([
      ['fail', '보완 요청 사유를 입력해 주세요'],
      ['fail', '검토 저장 실패'],
    ])
    expect(state).toMatchObject({ comment: '유지할 의견', status: QA_REVIEW.PENDING, processing: false })
  })
  it('저장 실패 시 입력을 유지하고 재시도로 저장·처리한다', async () => {
    const state = initialState('입력한 의견')
    let fails = true
    const actions = createReviewActions(
      state,
      identity,
      async () => {},
      async () => {
        if (fails) throw new Error('결과 저장 실패')
        return { status: QA_REVIEW.APPROVED }
      },
    )
    expect(await actions.perform(QA_REVIEW.APPROVED)).toBe(false)
    expect(state).toMatchObject({ comment: '입력한 의견', status: QA_REVIEW.PENDING, error: '결과 저장 실패', processing: false })
    fails = false
    expect(await actions.perform(QA_REVIEW.APPROVED)).toBe(true)
    expect(state.status).toBe(QA_REVIEW.APPROVED)
  })
  it('의견 저장 실패도 입력과 미처리 상태를 보존한다', async () => {
    const state = initialState()
    const actions = createReviewActions(
      state,
      identity,
      async () => {
        throw new Error('의견 저장 실패')
      },
      async () => {
        throw new Error('호출되면 안 됨')
      },
    )
    actions.edit('저장하지 못한 입력')
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(await actions.perform(QA_REVIEW.APPROVED)).toBe(false)
    expect(state).toMatchObject({ comment: '저장하지 못한 입력', status: QA_REVIEW.PENDING, error: '의견 저장 실패' })
  })
  it('연속 입력을 순서대로 저장하고 결정 중 중복 클릭·입력은 무시한다', async () => {
    const state = initialState(),
      comments = []
    let release,
      decisions = 0
    const waiting = new Promise((resolve) => {
      release = resolve
    })
    const actions = createReviewActions(
      state,
      identity,
      async (_, text) => {
        await waiting
        comments.push(text)
      },
      async (_, text) => {
        decisions++
        expect(text).toBe('마지막 입력')
        return { status: QA_REVIEW.APPROVED }
      },
    )
    actions.edit('첫 입력')
    actions.edit('마지막 입력')
    const first = actions.perform(QA_REVIEW.APPROVED)
    expect(await actions.perform(QA_REVIEW.CHANGES)).toBe(false)
    actions.edit('처리 중 입력')
    release()
    expect(await first).toBe(true)
    expect(comments).toEqual(['첫 입력', '마지막 입력'])
    expect(decisions).toBe(1)
    expect(state.comment).toBe('마지막 입력')
    expect(await actions.perform(QA_REVIEW.APPROVED)).toBe(false)
  })
})
