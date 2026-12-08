import { beforeEach, expect, it, vi } from 'vitest'
import { qaSubmissions } from './data/qaSubmissions'
import { QA_REVIEW, createReviewStore, createReviewActions, reviewKey } from './reviews'
import { createSubmissionStore } from './submissions'
import { createRevisionStore, createRevisionRunner, REVISION_AGENT, revisionIdentity, revisionFieldKey, applyRevisionProposal, mergeRevisionResult, isAiRevision, revisionNotices, assertCurrentRevision } from './rcaRevision'
import { mockRcaRevision } from './data/rcaRevision'
import { createRevisionActions } from './rcaRevisionActions'
import { editReportRow } from './reportReview'
import { ROLE } from './role'

const fixture = () => ({ ...structuredClone(qaSubmissions[0]), review: { comment: '검증 근거를 기존 기록과 연결해 주세요', status: QA_REVIEW.CHANGES } })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const field = record => record.report.sections.find(s => s.no === 3).rows.find(row => row.fieldId === 'rca.records')
let storage, values, store, request, identity
beforeEach(() => {
  values = new Map()
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  store = createRevisionStore(storage)
  request = fixture()
  identity = revisionIdentity(request)
})
it('공백 의견·중복 보완 요청과 실패 후 입력 유실을 막는다', async () => {
  const state = { comment: '  ', status: QA_REVIEW.PENDING }, save = vi.fn(), gate = deferred()
  const decide = vi.fn(() => gate.promise), actions = createReviewActions(state, identity, save, decide)
  expect(await actions.perform(QA_REVIEW.CHANGES)).toBe(false)
  expect(decide).not.toHaveBeenCalled()
  state.comment = '근거 보완'
  const first = actions.perform(QA_REVIEW.CHANGES)
  expect(await actions.perform(QA_REVIEW.CHANGES)).toBe(false)
  await Promise.resolve()
  gate.reject(new Error('요청 실패'))
  expect(await first).toBe(false)
  expect(state.comment).toBe('근거 보완')
  expect(state.status).toBe(QA_REVIEW.PENDING)
  expect(decide).toHaveBeenCalledTimes(1)
})
it('같은 사건·제출본 의견과 초안을 묶고 원래 제출본·검토 이력을 보존한다', () => {
  const record = store.ensure(request), reviews = createReviewStore(storage), submissions = createSubmissionStore(storage)
  reviews.decide(identity, request.review.comment, QA_REVIEW.CHANGES, { report: request.report })
  expect(record.source).toEqual(request)
  expect(record.report.revisionRequest).toBe(reviewKey(identity))
  expect(revisionNotices([request], {})[0].to.query.revision).toBe(request.id)
  const submitted = submissions.resubmit(request, record.report, 'second')
  expect(submitted.parentSubmission).toBe(request.id)
  expect(submitted.version).toBe(2)
  expect(submissions.get(identity).report).toEqual(request.report)
  expect(reviews.get(identity).comment).toBe(request.review.comment)
  expect(reviews.get({ ...identity, submission: 'second' }).status).toBe(QA_REVIEW.PENDING)
  expect(submissions.resubmit(request, record.report, 'duplicate').id).toBe('second')
  expect(submissions.history()).toHaveLength(1)
  for (const key of ['code', 'batch', 'docNo', 'submission']) {
    expect(() => assertCurrentRevision(request, { ...request, id: key }, ROLE.PROCESS)).toThrow()
  }
  expect(() => assertCurrentRevision(request, request, ROLE.QUALITY)).toThrow('공정 엔지니어')
  expect(() => assertCurrentRevision(request, submitted, ROLE.PROCESS)).toThrow('최신 제출본')
})
it('실제 변경 필드만 AI 보완으로 표시하고 출처·사용자 수정·검토 상태를 구분한다', () => {
  const baseline = store.ensure(request), patches = mockRcaRevision(request, baseline.report)
  expect(patches).toHaveLength(1)
  const changed = applyRevisionProposal(baseline, baseline, patches)
  expect(isAiRevision(field(changed))).toBe(true)
  expect(field(changed).review).toBeUndefined()
  expect(field(changed).editedFrom).toBeUndefined()
  expect(changed.report.sections.flatMap(s => s.rows).filter(isAiRevision)).toHaveLength(1)
  const unchanged = applyRevisionProposal(baseline, baseline, [{ ...patches[0], value: field(baseline).v }])
  expect(unchanged.report.sections.flatMap(s => s.rows).some(isAiRevision)).toBe(false)
  expect(() => applyRevisionProposal(baseline, baseline, [{ ...patches[0], refs: [] }])).toThrow('근거')
  expect(() => applyRevisionProposal(baseline, baseline, [{ ...patches[0], refs: [{ section: 2, key: '가짜 근거', value: '999' }] }])).toThrow('근거')
  const mine = structuredClone(changed.report)
  editReportRow(field({ report: mine }), '사용자 수정', true)
  expect(isAiRevision(field({ report: mine }))).toBe(false)
  expect(field({ report: mine }).aiRevision.refs).toEqual(patches[0].refs)
})
it('처리 중 저장·편집과 원래 값으로 되돌린 사용자 필드를 늦은 결과로 덮지 않는다', () => {
  store.ensure(request)
  const { record: baseline } = store.reserve(identity), form = structuredClone(baseline.report), key = revisionFieldKey(3, field(baseline).k)
  editReportRow(field({ report: form }), '사용자가 고친 본문', true)
  const saved = store.save(identity, form, baseline.version, [key])
  const done = store.complete(baseline, mockRcaRevision(request, baseline.report))
  expect(field(done).v).toBe('사용자가 고친 본문')
  expect(done.version).toBeGreaterThan(saved.version)
  expect(store.complete(baseline, []).version).toBe(done.version)
  const incoming = applyRevisionProposal(baseline, baseline, mockRcaRevision(request, baseline.report)).report
  const original = structuredClone(baseline.report)
  const merged = mergeRevisionResult(original, incoming, new Set([key]))
  expect(field({ report: merged }).v).toBe(field(baseline).v)
  expect(isAiRevision(field({ report: merged }))).toBe(false)
})
it('새로고침·재진입·중복 실행을 막고 실패·중단 후에만 재시도한다', async () => {
  store.ensure(request)
  const gate = deferred(), generate = vi.fn(() => gate.promise), validate = vi.fn()
  const runner = createRevisionRunner(store, generate, validate)
  const first = runner.run(identity), duplicate = runner.run(identity)
  expect(first).toBe(duplicate)
  const running = createRevisionStore(storage).get(identity)
  expect(runner.receive(running).agent.status).toBe(REVISION_AGENT.RUNNING)
  gate.reject(new Error('Agent 실패'))
  const failed = await first
  expect(failed.agent.status).toBe(REVISION_AGENT.FAILED)
  expect(failed.report).toEqual(running.report)
  const retry = createRevisionRunner(store, (source, report) => mockRcaRevision(source, report), validate)
  const done = await retry.run(identity)
  expect(done.agent.attempt).toBe(2)
  expect((await retry.run(identity)).version).toBe(done.version)
  expect(generate).toHaveBeenCalledTimes(1)
  const other = { ...fixture(), id: 'another' }
  store.ensure(other); store.reserve(revisionIdentity(other))
  const interrupted = retry.receive(store.get(revisionIdentity(other)))
  expect(interrupted.agent.status).toBe(REVISION_AGENT.FAILED)
  expect(interrupted.agent.error).toContain('중단')
})
it('Agent 완료 시점에 최신 제출본을 다시 검증하고 실패하면 기존 본문을 유지한다', async () => {
  const initial = store.ensure(request)
  const runner = createRevisionRunner(store, (source, report) => mockRcaRevision(source, report), () => { throw new Error('최신 제출본 변경') })
  const result = await runner.run(identity)
  expect(result.agent.status).toBe(REVISION_AGENT.FAILED)
  expect(result.report).toEqual(initial.report)
})
it('임시저장·복원·버전·권한 검사와 저장 실패 시 기존 저장값 보존을 검증한다', () => {
  const record = store.ensure(request), form = structuredClone(record.report)
  editReportRow(field({ report: form }), '저장한 수정안', true)
  const saved = store.save(identity, form, record.version)
  expect(createRevisionStore(storage).get(identity)).toEqual(saved)
  expect(() => store.save(identity, form, record.version)).toThrow('버전')
  const locked = structuredClone(saved.report); locked.sections[0].rows[0].v += ' 변조'
  expect(() => store.save(identity, locked, saved.version)).toThrow('잠긴')
  const before = new Map(values), failedStore = createRevisionStore({ ...storage, setItem: () => { throw new Error('저장 실패') } })
  editReportRow(field({ report: form }), '실패 시 보존할 입력', true)
  expect(() => failedStore.save(identity, form, saved.version)).toThrow('저장 실패')
  expect(field({ report: form }).v).toBe('실패 시 보존할 입력')
  expect(values).toEqual(before)
  const blank = structuredClone(saved.report)
  editReportRow(field({ report: blank }), '', true)
  expect(() => store.prepare(identity, blank, saved.version)).toThrow('필수')
  const { record: running } = store.reserve(identity)
  const after = store.complete(running, mockRcaRevision(request, running.report))
  expect(field(after).v).toBe('저장한 수정안')
})
it('화면 동작은 사용자 입력을 보존하고 저장·제출 실패·중복·화면 이탈을 구분한다', async () => {
  const record = store.ensure(request), state = { record, form: structuredClone(record.report), touched: new Set(), locked: false }, gate = deferred()
  const sent = vi.fn(), port = { runRcaRevision: () => gate.promise, saveRcaRevision: vi.fn().mockRejectedValue(new Error('저장 실패')), resubmitRcaRevision: vi.fn() }
  const actions = createRevisionActions(state, port, vi.fn(), sent)
  const running = actions.run(), key = field(record).k
  actions.edit({ section: 3, key, value: '화면에서 입력 중' })
  const incoming = applyRevisionProposal(record, record, mockRcaRevision(request, record.report))
  incoming.agent.status = REVISION_AGENT.SUCCEEDED
  gate.resolve(incoming)
  expect(await running).toBe(true)
  expect(field({ report: state.form }).v).toBe('화면에서 입력 중')
  expect(await actions.save()).toBe(false)
  expect(field({ report: state.form }).v).toBe('화면에서 입력 중')
  expect(sent).not.toHaveBeenCalled()
  const pending = deferred()
  port.resubmitRcaRevision.mockReturnValue(pending.promise)
  const submitting = actions.submit()
  expect(await actions.submit()).toBe(false)
  actions.dispose(); pending.resolve({ id: 'late' })
  expect(await submitting).toBe(false)
  expect(sent).not.toHaveBeenCalled()
})
