import { describe, expect, it } from 'vitest'
import { createQaNoticeStore, qaNoticeItems, QA_NOTICE_ACTION } from './qaNotices'
import { createQaNotify } from './qaNotify'
import { QA_REVIEW } from './reviews'
import { mergeSubmissions } from './submissions'
import { INCIDENT_KIND } from './status'

const request = (id = 'one', overrides = {}, status = QA_REVIEW.PENDING) => ({ id, report: { code: 13, batch: 851, docNo: 'RCA-851', ...overrides }, review: { status } })
const identity = (s) => ({ ...s.report, submission: s.id })
function storage() {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) }
}
function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const settle = () => Promise.resolve().then(() => Promise.resolve())

describe('제출 건별 품질 알림', () => {
  it('닫음과 읽음을 검토 상태와 분리하고 새로고침에 복원한다', () => {
    const data = storage(), store = createQaNoticeStore(data), s = request()
    store.mark(identity(s), QA_NOTICE_ACTION.CLOSE)
    const closed = qaNoticeItems([s], createQaNoticeStore(data).list())[0]
    expect(closed.frontClosed).toBe(true)
    expect(closed.unread).toBe(true)
    expect(s.review.status).toBe(QA_REVIEW.PENDING)
    store.mark(identity(s), QA_NOTICE_ACTION.READ)
    expect(qaNoticeItems([s], store.list())[0]).toMatchObject({ read: true, frontClosed: true, unread: false })
  })

  it('제품·배치·문서·제출 건 중 하나라도 다르면 확인 기록을 섞지 않는다', () => {
    const store = createQaNoticeStore(storage()), first = request()
    store.mark(identity(first), QA_NOTICE_ACTION.READ)
    const other = [request('two'), request('one', { code: 17 }), request('one', { batch: 850 }), request('one', { docNo: 'another' })]
    expect(qaNoticeItems(other, store.list()).every((n) => n.unread && !n.frontClosed)).toBe(true)
    expect(new Set(qaNoticeItems([first, ...other], store.list()).map((n) => n.id)).size).toBe(5)
  })

  it('저장본이 mock을 대체하며 처리된 제출본도 배지·전면 알림 없이 다시 열 수 있다', () => {
    const initial = request('initial'), saved = request('saved')
    expect(qaNoticeItems(mergeSubmissions([initial], [saved]), {}).map((n) => n.identity.submission)).toEqual(['saved'])
    const handled = qaNoticeItems([request('approved', {}, QA_REVIEW.APPROVED), request('changes', {}, QA_REVIEW.CHANGES)], {})
    expect(handled.map((n) => n.reviewStatus)).toEqual([QA_REVIEW.APPROVED, QA_REVIEW.CHANGES])
    expect(handled.every((n) => !n.unread && n.frontClosed && n.to)).toBe(true)
    expect(qaNoticeItems([], {})).toEqual([])
  })

  it('RCA 종류나 제목 대신 같은 제품·배치의 명시적인 사건 유형을 연결한다', () => {
    const incidents = [{ code: 13, batch: 851, kind: INCIDENT_KIND.DEVIATION }, { code: 13, batch: 850, kind: INCIDENT_KIND.TREND }]
    const items = qaNoticeItems([request(), request('trend', { batch: 850 }), request('other-product', { code: 17 })], {}, incidents)
    expect(items.map((n) => n.kind)).toEqual([INCIDENT_KIND.DEVIATION, INCIDENT_KIND.TREND, null])
    expect(items[0].title).toBe(items[1].title)
  })

  it('읽음·나중에 보기로 미처리 검토 결과를 바꾸지 않는다', () => {
    const store = createQaNoticeStore(storage()), s = request()
    store.mark(identity(s), QA_NOTICE_ACTION.READ)
    const read = qaNoticeItems([s], store.list())[0]
    expect(read).toMatchObject({ reviewStatus: QA_REVIEW.PENDING, read: true, unread: false })
    store.mark(identity(s), QA_NOTICE_ACTION.CLOSE)
    expect(qaNoticeItems([s], store.list())[0].reviewStatus).toBe(QA_REVIEW.PENDING)
  })

  it('확인 기록 저장 실패를 성공한 닫음으로 취급하지 않는다', () => {
    const data = storage(), store = createQaNoticeStore(data)
    data.setItem = () => { throw new Error('storage') }
    expect(() => store.mark(identity(request()), QA_NOTICE_ACTION.CLOSE)).toThrow('storage')
    expect(store.list()).toEqual({})
    expect(() => store.mark(identity(request()), 'approve')).toThrow()
  })

  it('손상된 확인 기록을 요청 없음으로 숨기지 않는다', () => {
    const data = storage(), store = createQaNoticeStore(data)
    data.setItem('yield-qa-notices', '{')
    expect(() => store.list()).toThrow()
    data.setItem('yield-qa-notices', JSON.stringify({ '["13","851","RCA-851","one"]': { read: 'yes', frontClosed: true } }))
    expect(() => store.list()).toThrow('알림 확인 기록을 읽지 못했습니다')
  })
})

describe('품질 알림 조회와 역할 전환', () => {
  it('닫은 요청은 센터에 남고 역할 재선택 후에도 전면에는 나오지 않는다', async () => {
    const store = createQaNoticeStore(storage()), requests = [request()], fail = []
    const state = createQaNotify(async () => qaNoticeItems(requests, store.list()), async (id, action) => store.mark(id, action), (e) => fail.push(e))
    state.activate(true)
    await settle()
    expect(state.item?.identity.submission).toBe('one')
    expect(await state.close()).toBe(true)
    expect(state.item).toBeNull()
    expect(state.items).toHaveLength(1)
    expect(state.unread).toBe(1)
    state.activate(false)
    state.activate(true)
    await settle()
    expect(state.item).toBeNull()
    state.open = true
    expect(await state.visit(state.items[0])).toBe(true)
    expect(state.open).toBe(false)
    expect(state.unread).toBe(0)
    expect(fail).toEqual([])
  })

  it('이전 역할의 늦은 조회·실패 응답을 버린다', async () => {
    const late = deferred(), state = createQaNotify(() => late.promise, async () => {}, () => {})
    state.activate(true)
    state.activate(false)
    late.resolve(qaNoticeItems([request()], {}))
    await settle()
    expect(state.items).toEqual([])
    expect(state.item).toBeNull()
    expect(state.open).toBe(false)
    const failed = deferred(), again = createQaNotify(() => failed.promise, async () => {}, () => {})
    again.activate(true)
    again.activate(false)
    failed.reject(new Error('late'))
    await settle()
    expect(again.failed).toBe(false)
  })

  it('실패를 빈 목록과 구분하고 재시도·검토 완료 후 목록을 갱신한다', async () => {
    let requests = [request()], broken = true
    const state = createQaNotify(async () => { if (broken) throw new Error('load'); return qaNoticeItems(requests, {}) }, async () => {}, () => {})
    state.activate(true)
    await settle()
    expect(state.failed).toBe(true)
    broken = false
    await state.load()
    expect(state.failed).toBe(false)
    expect(state.unread).toBe(1)
    const id = state.items[0].id
    requests = [request('one', {}, QA_REVIEW.APPROVED)]
    await state.load()
    expect(state.items).toHaveLength(1)
    expect(state.items[0].id).toBe(id)
    expect(state.items[0].reviewStatus).toBe(QA_REVIEW.APPROVED)
    expect(state.item).toBeNull()
    expect(state.unread).toBe(0)
  })

  it('확인 저장 전에 시작한 조회가 늦게 와도 닫음 기록을 되돌리지 않는다', async () => {
    const stale = deferred(), items = qaNoticeItems([request()], {})
    let calls = 0
    const state = createQaNotify(() => ++calls === 1 ? Promise.resolve(items) : stale.promise, async () => ({ read: false, frontClosed: true }), () => {})
    state.activate(true)
    await settle()
    const pending = state.load()
    expect(state.item?.id).toBe(items[0].id)
    expect(await state.mark(state.items[0], QA_NOTICE_ACTION.CLOSE)).toBe(true)
    stale.resolve(items)
    await pending
    expect(state.item).toBeNull()
    expect(state.items[0].frontClosed).toBe(true)
    expect(state.unread).toBe(1)
  })

  it('중복 확인·저장 실패·역할 전환 중 저장 완료를 안전하게 처리한다', async () => {
    const save = deferred(), errors = [], state = createQaNotify(async () => qaNoticeItems([request()], {}), () => save.promise, (e) => errors.push(e))
    state.activate(true)
    await settle()
    const first = state.visit(state.item)
    expect(await state.visit(state.item)).toBe(false)
    save.reject(new Error('write'))
    expect(await first).toBe(false)
    expect(state.item).not.toBeNull()
    expect(errors).toEqual(['write'])
    const late = deferred(), moved = createQaNotify(async () => qaNoticeItems([request()], {}), () => late.promise, () => {})
    moved.activate(true)
    await settle()
    const opening = moved.visit(moved.item)
    moved.activate(false)
    late.resolve({ read: true, frontClosed: true })
    expect(await opening).toBe(false)
    expect(moved.items).toEqual([])
  })
})
