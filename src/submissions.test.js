import { describe, expect, it } from 'vitest'
import { createSubmissionStore, saveAndMarkSent, mergeSubmissions, findSubmission } from './submissions'
import { qaSubmissions } from './data/qaSubmissions'
import { linkedAnalysis, requestForBatch } from './qaDashboard'
import { createRoleSession, ROLE } from './role'

const report = (batch = 851, docNo = 'RCA-851') => ({ code: 13, batch, docNo, sections: [{ no: 1, rows: [{ k: '원인', v: '수정한 원인' }] }] })
const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
}
const identity = (r, submission) => ({ code: r.code, batch: r.batch, docNo: r.docNo, submission })

describe('제출본 보존', () => {
  it('전송한 본문과 분석을 함께 복사하고 역할 전환·저장소 재조회 후에도 같은 자료를 복원한다', async () => {
    const storage = memory(), store = createSubmissionStore(storage), initial = qaSubmissions[0]
    const draft = { ...report(851, initial.report.docNo), analysis: structuredClone(initial.analysis) }
    const expected = structuredClone(draft), state = { sent: false }
    const pending = saveAndMarkSent(draft, async (body) => {
      await Promise.resolve()
      return store.save(body, null, 'new-analysis-submission')
    }, state)
    draft.sections[0].rows[0].v = '전송 후 본문 변경'
    draft.analysis.result.cards[0].name = '전송 후 원본 분석 변경'
    const saved = await pending
    saved.analysis.result.cards[0].name = '반환 분석 변경'
    const role = createRoleSession(storage)
    role.choose(ROLE.PROCESS); role.clear(); role.choose(ROLE.QUALITY)
    const restored = requestForBatch(mergeSubmissions(qaSubmissions, createSubmissionStore(storage).list()), 13, 851, saved.id)
    expect(restored.report.sections).toEqual(expected.sections)
    expect(linkedAnalysis(restored)).toEqual(expected.analysis)
    expect(restored.report.analysis).toBeUndefined()
    expect(restored.evidence).toBeNull()
    expect(state.sent).toBe(true)
  })

  it('다른 제품·배치 분석은 저장하지 않고 전송 완료로 바꾸지 않는다', async () => {
    const store = createSubmissionStore(memory()), state = { sent: false }
    for (const change of [{ code: 23 }, { batch: 850 }]) {
      const draft = { ...report(), analysis: { ...qaSubmissions[0].analysis, ...change } }
      await expect(saveAndMarkSent(draft, (body) => store.save(body, null, 'mismatch'), state)).rejects.toThrow('제품·배치')
    }
    expect(state.sent).toBe(false)
    expect(store.list()).toEqual([])
  })

  it('기존 미연결 제출본에는 나중에 받은 분석을 소급해서 붙이지 않는다', () => {
    const storage = memory(), store = createSubmissionStore(storage), initial = qaSubmissions[0]
    const draft = report(851, initial.report.docNo), saved = store.save(draft, null, 'legacy')
    const before = storage.getItem('yield-rca-submissions')
    const duplicate = store.save({ ...draft, analysis: initial.analysis }, null, 'new')
    expect(duplicate).toEqual(saved)
    expect(linkedAnalysis(duplicate)).toBeNull()
    expect(storage.getItem('yield-rca-submissions')).toBe(before)
  })

  it('손상된 기존 항목은 전송 성공으로 처리하거나 덮어쓰지 않는다', async () => {
    const storage = memory(),
      draft = report(),
      state = { sent: false }
    const broken = JSON.stringify({ [JSON.stringify(['13', '851', draft.docNo])]: { id: 'broken' } })
    storage.setItem('yield-rca-submissions', broken)
    const store = createSubmissionStore(storage)
    expect(() => store.list()).toThrow('제출본 저장소')
    await expect(saveAndMarkSent(draft, (r) => store.save(r, null, 'new'), state)).rejects.toThrow('제출본 저장소')
    expect(state.sent).toBe(false)
    expect(storage.getItem('yield-rca-submissions')).toBe(broken)
  })

  it('저장이나 공정 흐름 없이 초기 검토 요청을 열고 반환값 수정 후에도 같은 내용으로 다시 조회한다', () => {
    const requests = mergeSubmissions(qaSubmissions, [])
    const initial = requests[0]
    const key = identity(initial.report, initial.id)
    const opened = findSubmission(requests, key)
    expect(opened.source).toBe('initial-mock')
    expect(opened.incident.code).toBe(opened.report.code)
    expect(opened.incident.batch).toBe(opened.report.batch)
    opened.report.sections[0].rows[0].v = '조회 객체 변경'
    expect(findSubmission(mergeSubmissions(qaSubmissions, []), key)).toEqual(initial)
    expect(opened.evidence).toBeNull()
    expect(findSubmission(requests, { ...key, submission: 'missing' })).toBeNull()
    expect(mergeSubmissions([], [])).toEqual([])
  })

  it('사용자가 전송한 동일 문서를 초기 mock과 중복시키거나 덮어쓰지 않는다', () => {
    const storage = memory(),
      store = createSubmissionStore(storage),
      initial = qaSubmissions[0]
    const draft = report(initial.report.batch, initial.report.docNo)
    const saved = store.save(draft, null, 'user-submission')
    const merged = mergeSubmissions(qaSubmissions, store.list())
    expect(merged).toHaveLength(qaSubmissions.length)
    expect(merged[0]).toEqual(saved)
    expect(merged[0].source).toBe('local-submission')
    expect(findSubmission(merged, identity(initial.report, initial.id))).toBeNull()
    expect(createSubmissionStore(storage).get(identity(draft, saved.id))).toEqual(saved)
    store.reset()
    expect(mergeSubmissions(qaSubmissions, store.list())[0].id).toBe(initial.id)
  })

  it('저장을 기다리는 동안 초안이 바뀌어도 전송 버튼을 누른 내용만 보존한다', async () => {
    const store = createSubmissionStore(memory()),
      draft = report(),
      state = { sent: false }
    const pending = saveAndMarkSent(
      draft,
      async (body) => {
        await Promise.resolve()
        return store.save(body, null, 'a')
      },
      state,
    )
    draft.sections[0].rows[0].v = '기다리는 동안 수정'
    expect(state.sent).toBe(false)
    await pending
    expect(store.get(identity(draft, 'a')).report.sections[0].rows[0].v).toBe('수정한 원인')
  })

  it('전송 표시만 남고 제출본이 없는 경우 원본으로 대체하지 않는다', () => {
    expect(createSubmissionStore(memory()).get(identity(report(), 'legacy'))).toBeNull()
  })

  it('초안과 반환값의 수정이 보관본에 영향을 주지 않고 새 저장소에서도 복원된다', () => {
    const storage = memory(),
      store = createSubmissionStore(storage),
      draft = report()
    const incident = report(851, 'INC-851')
    const saved = store.save(draft, incident, 'submission-a')
    draft.sections[0].rows[0].v = '제출 후 수정'
    incident.sections[0].rows[0].v = '발생보고서 수정'
    saved.report.sections[0].rows[0].v = '반환값 수정'
    const restored = createSubmissionStore(storage).get(identity(draft, 'submission-a'))
    expect(restored.report.sections[0].rows[0].v).toBe('수정한 원인')
    expect(restored.incident.sections[0].rows[0].v).toBe('수정한 원인')
    expect(restored.evidence).toBeNull()
  })

  it('제품, 배치, 문서, 제출 건이 다른 조회를 섞지 않고 중복 전송은 보관본을 유지한다', () => {
    const store = createSubmissionStore(memory()),
      a = report(),
      b = report(850),
      c = report(851, 'RCA-other')
    store.save(a, null, 'a')
    store.save(b, null, 'b')
    store.save(c, null, 'c')
    a.sections[0].rows[0].v = '두 번째 클릭'
    expect(store.save(a, null, 'duplicate').id).toBe('a')
    expect(store.list()).toHaveLength(3)
    expect(store.get(identity(a, 'b'))).toBeNull()
    expect(store.get({ ...identity(a, 'a'), code: 23 })).toBeNull()
    expect(store.get({ ...identity(a, 'a'), batch: 850 })).toBeNull()
    expect(store.get(identity(c, 'c')).report.docNo).toBe('RCA-other')
    expect(store.get(identity(a, 'a')).report.sections[0].rows[0].v).toBe('수정한 원인')
  })

  it('다른 배치의 발생보고서를 연결하지 않는다', () => {
    const store = createSubmissionStore(memory()),
      draft = report()
    expect(store.save(draft, report(790, 'INC-790'), 'a').incident).toBeNull()
  })

  it('저장 실패 시 전송 완료가 되지 않으며 같은 수정 내용으로 재시도할 수 있다', async () => {
    const storage = memory(),
      draft = report(),
      state = { sent: false }
    const failure = {
      ...storage,
      setItem: () => {
        throw new Error('저장 실패')
      },
    }
    await expect(saveAndMarkSent(draft, (r) => createSubmissionStore(failure).save(r, null, 'a'), state)).rejects.toThrow('저장 실패')
    expect(state.sent).toBe(false)
    expect(createSubmissionStore(storage).list()).toEqual([])
    await saveAndMarkSent(draft, (r) => createSubmissionStore(storage).save(r, null, 'a'), state)
    expect(state.sent).toBe(true)
    expect(draft.sections[0].rows[0].v).toBe('수정한 원인')
  })
})
