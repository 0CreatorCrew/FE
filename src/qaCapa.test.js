import { describe, expect, it, vi } from 'vitest'
import {
  CAPA_ACTION,
  CAPA_STATE,
  CAPA_STORAGE_KEY,
  capaIdentity,
  createCapaStore,
  performCapaAction,
  requestCapaAnalysis,
  reviewWithCapa,
  capaContext,
  withoutCapaContext,
} from './qaCapa'
import { QA_REVIEW } from './reviews'

const request = (code = 13, batch = 851, docNo = 'RCA', id = 'sent') => ({
  id,
  report: { code, batch, docNo, sections: [{ rows: [{ k: '본문', v: '원본' }] }] },
  review: { status: QA_REVIEW.APPROVED },
  analysis: { cause: 'R1' },
})
const plan = { root: { title: '흡습' }, actions: [{ id: 'CA', content: '밀폐' }] }
function setup(entries = []) {
  const values = new Map(entries),
    storage = { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) }
  let at = 0,
    count = 0
  const store = createCapaStore(
    storage,
    () => at,
    () => 'run-' + ++count,
  )
  const run = (r = request(), expected) => requestCapaAnalysis(r, expected, store, async () => plan, 100)
  return {
    values,
    storage,
    store,
    run,
    advance: (value) => {
      at = value
    },
    ids: () => count,
  }
}

describe('CAPA 사건별 보관과 실행', () => {
  it('조회는 과거 승인 건도 새 실행이나 저장을 만들지 않는다', () => {
    const { store, values, ids } = setup()
    expect(store.get(capaIdentity(request()))).toBeNull()
    expect(store.get(capaIdentity(request()))).toBeNull()
    expect(values.size).toBe(0)
    expect(ids()).toBe(0)
  })
  it('진행 중 실행을 복원하고 완료 후 승인 없이 검토 대기로 둔다', async () => {
    const { store, storage, run, advance, values } = setup()
    const r = request(),
      id = capaIdentity(r)
    const running = await run(r),
      saved = values.get(CAPA_STORAGE_KEY)
    expect(running.status).toBe(CAPA_STATE.RUNNING)
    expect(await run(r)).toMatchObject({ runId: running.runId, attempt: 1 })
    advance(100)
    expect(store.get(id).status).toBe(CAPA_STATE.READY)
    expect(createCapaStore(storage, () => 100).get(id)).toMatchObject({ runId: running.runId, status: CAPA_STATE.READY })
    expect(values.get(CAPA_STORAGE_KEY)).toBe(saved)
    expect(store.get(id).decision).toBeUndefined()
  })
  it('제품·배치·문서·제출 건을 각각 격리하며 다른 저장 키를 보존한다', async () => {
    const { values, store, run } = setup([
      ['yield-qa-reviews', '기존 의견'],
      ['yield-rca-chat', '대화'],
    ])
    const requests = [request(), request(23), request(13, 852), request(13, 851, 'other'), request(13, 851, 'RCA', 'another')]
    for (const r of requests) await run(r)
    expect(new Set(requests.map((r) => store.get(capaIdentity(r)).runId)).size).toBe(5)
    expect(values.get('yield-qa-reviews')).toBe('기존 의견')
    expect(values.get('yield-rca-chat')).toBe('대화')
  })
  it('승인되지 않은 RCA는 시작·계획 승인을 거부한다', async () => {
    const { store, run } = setup(),
      r = { ...request(), review: { status: QA_REVIEW.PENDING } }
    await expect(run(r)).rejects.toThrow('RCA 승인')
    expect(() => store.activate(r, 'run')).toThrow('RCA 승인')
  })
  it('중복 시작은 자료 로딩도 한 번만 하고 원본·반환 객체를 격리한다', async () => {
    const { store, ids } = setup(),
      r = request()
    let resolve
    const load = vi.fn(
      () =>
        new Promise((done) => {
          resolve = done
        }),
    )
    const pending = requestCapaAnalysis(r, undefined, store, load, 100)
    const duplicate = await requestCapaAnalysis(r, undefined, store, load, 100)
    expect(duplicate.status).toBe(CAPA_STATE.STARTING)
    expect(load).toHaveBeenCalledTimes(1)
    resolve(plan)
    const result = await pending
    result.plan.root.title = '반환 변경'
    r.report.sections[0].rows[0].v = '초안 변경'
    expect(store.get(capaIdentity(r)).plan.root.title).toBe('흡습')
    expect(store.get(capaIdentity(r)).source.report.sections[0].rows[0].v).toBe('원본')
    expect(ids()).toBe(1)
  })
  it('시작 실패와 자료 없음을 구분하고 실패 재시도는 실행 번호를 재사용한다', async () => {
    const { store, run, ids } = setup(),
      r = request(),
      id = capaIdentity(r)
    await expect(
      requestCapaAnalysis(
        r,
        undefined,
        store,
        async () => {
          throw new Error('시작 실패')
        },
        100,
      ),
    ).rejects.toThrow('시작 실패')
    const failed = store.get(id)
    expect(failed).toMatchObject({ status: CAPA_STATE.FAILED, error: '시작 실패' })
    expect(await run(r)).toMatchObject({ runId: failed.runId, attempt: 2, status: CAPA_STATE.RUNNING })
    expect(ids()).toBe(1)
    const another = request(23)
    await requestCapaAnalysis(another, undefined, store, async () => null, 100)
    expect(store.get(capaIdentity(another)).status).toBe(CAPA_STATE.EMPTY)
  })
  it('응답이 끊긴 시작 요청은 조회 중 재실행하지 않고 명시적 재시도를 기다린다', async () => {
    const { store, run, advance, ids } = setup(),
      r = request()
    const reserved = store.reserve(r).record
    advance(15001)
    expect(store.get(capaIdentity(r))).toMatchObject({ status: CAPA_STATE.FAILED, runId: reserved.runId })
    expect(ids()).toBe(1)
    expect((await run(r)).runId).toBe(reserved.runId)
  })
  it('저장 실패는 실행을 만들지 않고 재분석 저장 실패는 이전 계획을 보존한다', async () => {
    const { store, run, advance, storage } = setup(),
      r = request()
    const originalWrite = storage.setItem
    storage.setItem = () => {
      throw new Error('용량 부족')
    }
    await expect(run(r)).rejects.toThrow('용량 부족')
    expect(store.get(capaIdentity(r))).toBeNull()
    storage.setItem = originalWrite
    const running = await run(r)
    advance(100)
    const before = store.get(capaIdentity(r))
    storage.setItem = () => {
      throw new Error('용량 부족')
    }
    await expect(run(r, running.runId)).rejects.toThrow('용량 부족')
    expect(store.get(capaIdentity(r))).toEqual(before)
  })
  it('재분석 이전 계획의 승인을 거부하고 조치 시작 후 재시작·재분석을 잠근다', async () => {
    const { store, run, advance } = setup(),
      r = request(),
      id = capaIdentity(r)
    const first = await run(r)
    advance(100)
    const second = await run(r, first.runId)
    expect(second.runId).not.toBe(first.runId)
    expect(second.history[0]).toMatchObject({ runId: first.runId, decision: 'reanalyze' })
    expect(() => store.activate(r, first.runId)).toThrow('최신')
    expect(() => store.activate(r, second.runId)).toThrow('최신')
    advance(200)
    expect(store.activate(r, second.runId).status).toBe(CAPA_STATE.ACTIVE)
    expect(() => store.activate(r, second.runId)).toThrow('최신')
    await expect(run(r, second.runId)).rejects.toThrow('계획')
    expect(await run(r)).toMatchObject({ status: CAPA_STATE.ACTIVE, runId: second.runId })
    expect(store.get(id).decision.status).toBe('approved')
    store.fail(second, new Error('늦은 이전 오류'))
    expect(store.get(id).status).toBe(CAPA_STATE.ACTIVE)
  })
  it('늦은 이전 시도의 성공·실패가 새 실행의 결과를 덮지 않는다', async () => {
    const { store, run, advance } = setup(),
      r = request()
    const old = store.reserve(r).record
    store.fail(old, new Error('시간 초과'))
    const current = await run(r)
    store.finish(old, { root: { title: '오래된 결과' } }, 100)
    store.fail(old, new Error('늦은 오류'))
    expect(store.get(capaIdentity(r))).toMatchObject({ runId: current.runId, attempt: 2, status: CAPA_STATE.RUNNING, error: '' })
    advance(100)
    expect(store.get(capaIdentity(r)).plan).toEqual(plan)
  })
  it('깨진 저장 자료를 초기화하거나 덮어쓰지 않는다', () => {
    const { store, values } = setup([[CAPA_STORAGE_KEY, '{']])
    expect(() => store.get(capaIdentity(request()))).toThrow()
    expect(() => store.reserve(request())).toThrow()
    expect(values.get(CAPA_STORAGE_KEY)).toBe('{')
  })
})

describe('RCA 승인 후 CAPA 시작 및 공통 버튼 처리', () => {
  it('RCA 승인 실패 시 시작하지 않고, CAPA 실패 시 성공한 RCA 결과를 보존한다', async () => {
    const start = vi.fn(),
      decide = vi.fn(async () => {
        throw new Error('RCA 저장 실패')
      })
    await expect(reviewWithCapa({}, '', QA_REVIEW.APPROVED, decide, start)).rejects.toThrow('RCA 저장 실패')
    expect(start).not.toHaveBeenCalled()
    const result = { status: QA_REVIEW.APPROVED, comment: '승인' }
    const approved = await reviewWithCapa(
      {},
      '',
      QA_REVIEW.APPROVED,
      async () => result,
      async () => {
        throw new Error('CAPA 시작 실패')
      },
    )
    expect(approved).toEqual({ ...result, capaStartError: 'CAPA 시작 실패' })
    expect(result).toEqual({ status: QA_REVIEW.APPROVED, comment: '승인' })
    await reviewWithCapa({}, '사유', QA_REVIEW.CHANGES, async () => ({ status: QA_REVIEW.CHANGES }), start)
    expect(start).not.toHaveBeenCalled()
  })
  it.each([CAPA_ACTION.APPROVE, CAPA_ACTION.REANALYZE])('대시보드와 상세의 %s는 같은 사건·실행 식별자로 같은 함수를 쓴다', async (action) => {
    const api = { startQaCapa: vi.fn(), approveQaCapa: vi.fn(async () => 'same'), reanalyzeQaCapa: vi.fn(async () => 'same') }
    const identity = capaIdentity(request()),
      record = { status: CAPA_STATE.READY, runId: 'latest' }
    expect(await performCapaAction(api, identity, record, action)).toBe('same')
    expect(await performCapaAction(api, identity, record, action)).toBe('same')
    const target = action === CAPA_ACTION.APPROVE ? api.approveQaCapa : api.reanalyzeQaCapa
    expect(target.mock.calls).toEqual([
      [identity, 'latest'],
      [identity, 'latest'],
    ])
    expect(() => performCapaAction(api, identity, { ...record, status: CAPA_STATE.ACTIVE }, action)).toThrow('분석 완료')
  })
  it('왕복 문맥을 보존하되 사건을 바꾸면 CAPA 선택·펼침·미리보기를 제거한다', () => {
    const query = { code: '13', capaCause: 'R1', capaRoot: '1', capaDoc: 'kgmp', capaPreview: 'rca', capaSimilar: '850', unrelated: '/outside' }
    expect(capaContext(query)).toEqual({ capaCause: 'R1', capaRoot: '1', capaDoc: 'kgmp', capaPreview: 'rca', capaSimilar: '850' })
    expect(withoutCapaContext(query)).toEqual({ code: '13', unrelated: '/outside' })
  })
})
