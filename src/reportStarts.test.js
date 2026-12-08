import { expect, it, vi } from 'vitest'
import { beginReportVisit, createReportStartStore, reportSourceStamp, reportStartFor, REPORT_START_KIND as KIND, REPORT_START_STORAGE_KEY } from './reportStarts'

function setup() {
  const values = new Map(), write = vi.fn((key, value) => values.set(key, value)), now = vi.fn(() => 1000)
  const storage = { getItem: key => values.get(key) ?? null, setItem: write, removeItem: key => values.delete(key) }
  const draft = { key: 'case/run/result/evaluation-1', source: { identity: { code: 13, batch: 851, docNo: 'RCA-1', submission: 'submitted-1' }, runId: 'run-1', evaluation: { revision: 1 } }, revision: 0, readOnly: false }
  draft.report = { id: draft.key, docNo: null, sections: [{ rows: [{ v: '저장하지 않은 본문' }] }] }
  return { values, write, now, storage, draft, store: createReportStartStore(storage, now) }
}
it('최초 진입은 본문·revision·수정/완료 기록 없이 시작 메타데이터만 보관하고 재생성 후에도 유지한다', () => {
  const { values, storage, store, draft, now, write } = setup(), original = structuredClone(draft)
  const started = store.begin(KIND.CAPA, draft)
  expect(started).toMatchObject({ created: true, documentId: draft.key, docNo: null, startedAt: 1000 })
  expect(Object.keys(values.get(REPORT_START_STORAGE_KEY) ? JSON.parse(values.get(REPORT_START_STORAGE_KEY))[JSON.stringify([KIND.CAPA, draft.key])] : {})).toEqual(['kind', 'key', 'documentId', 'docNo', 'sourceStamp', 'startedAt'])
  expect(values.get(REPORT_START_STORAGE_KEY)).not.toContain('저장하지 않은 본문')
  expect(draft).toEqual(original)
  expect(createReportStartStore(storage).list()).toEqual(store.list())
  expect(createReportStartStore(storage, now).begin(KIND.CAPA, draft)).toMatchObject({ created: false, startedAt: 1000 })
  expect(write).toHaveBeenCalledTimes(1); expect(now).toHaveBeenCalledTimes(1)
})
it('문서 종류·제품·제출·실행·평가 버전은 분리하고 같은 키의 변경된 출처를 덮어쓰지 않는다', () => {
  const { store, draft } = setup()
  store.begin(KIND.CAPA, draft)
  expect(reportSourceStamp({ b: 2, a: { y: 3, x: 1 } })).toBe(reportSourceStamp({ a: { x: 1, y: 3 }, b: 2 }))
  expect(reportStartFor(KIND.CAPA, draft.key, draft.source, store.list())).toBeTruthy()
  expect(reportStartFor(KIND.COMPLETION, draft.key, draft.source, store.list())).toBeNull()
  for (const source of [{ ...draft.source, runId: 'old' }, { ...draft.source, evaluation: { revision: 2 } }, { ...draft.source, identity: { ...draft.source.identity, submission: 'other' } }, { ...draft.source, identity: { ...draft.source.identity, code: 17 } }]) {
    expect(reportStartFor(KIND.CAPA, draft.key, source, store.list())).toBeNull()
    expect(() => store.begin(KIND.CAPA, { ...draft, source })).toThrow('출처가 변경')
    const key = JSON.stringify(source)
    store.begin(KIND.CAPA, { ...draft, key, source, report: { ...draft.report, id: key } })
  }
  expect(store.list()).toHaveLength(5)
})
it('읽기 전용·기존 저장/완료본·잘못된 식별자·기록 실패는 시작으로 만들지 않는다', () => {
  const { store, draft, write } = setup()
  for (const candidate of [null, { ...draft, readOnly: true }, { ...draft, revision: 1 }, { ...draft, revision: 3, status: 'completed' }]) expect(store.begin(KIND.CAPA, candidate)).toBeNull()
  expect(() => store.begin(KIND.CAPA, { ...draft, report: { id: 'wrong' } })).toThrow('식별자')
  write.mockImplementationOnce(() => { throw new Error('용량 부족') })
  expect(() => store.begin(KIND.CAPA, draft)).toThrow('용량 부족')
  expect(store.list()).toEqual([])
})
it('성공한 현재 작성 화면만 시작 요청하며 이전 화면의 늦은 응답은 현재 화면에 반환하지 않는다', async () => {
  const { draft } = setup(), begin = vi.fn(() => Promise.resolve({ created: true }))
  for (const candidate of [null, { ...draft, readOnly: true }, { ...draft, revision: 1 }]) expect(await beginReportVisit(candidate, begin)).toBeNull()
  expect(await beginReportVisit(draft, begin, () => false)).toBeNull()
  expect(begin).not.toHaveBeenCalled()
  expect(await beginReportVisit(draft, begin)).toEqual({ created: true })
  let resolve, current = true
  const pending = beginReportVisit(draft, () => new Promise(done => { resolve = done }), () => current)
  current = false; resolve({ created: true })
  expect(await pending).toBeNull()
  await expect(beginReportVisit(draft, () => Promise.reject(new Error('조회 실패')))).rejects.toThrow('조회 실패')
})
