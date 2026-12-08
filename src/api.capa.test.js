import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CAPA_STATE, CAPA_STORAGE_KEY, capaIdentity, createCapaStore } from './qaCapa'
import { QA_REVIEW, createReviewStore } from './reviews'
import { createSubmissionStore } from './submissions'
import { monitoringAnalysis, linkedAnalysis } from './qaDashboard'
import { capaApprovalButton } from './qaCapaView'
import { qaSubmissions, legacyQaSubmissions } from './data/qaSubmissions'
import { pdfRequest } from './data/reportPdf'
import { planForRequest } from './data/qaCapa'

let values, storage
beforeEach(() => {
  vi.resetModules()
  values = new Map()
  storage = { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) }
  vi.stubGlobal('sessionStorage', storage)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function processSubmission(api) {
  const { flow } = await import('./flow')
  flow.analysed = true
  return api.submitRcaReport(await api.rcaReport(851))
}

it('기본 mock-rca-851 주소는 공정 생성과 같은 흡습 R1을 열고 명시적 승인 뒤에만 같은 제출 건의 CAPA를 시작한다', async () => {
  let at = 1000
  vi.spyOn(Date, 'now').mockImplementation(() => at)
  const { api } = await import('./api')
  const identity = { code: 13, batch: 851, docNo: 'RCA-2021-0122-851', submission: 'mock-rca-851' }
  const initial = await api.qaSubmission(identity), draft = await api.rcaReport(851)
  const { analysis, ...body } = draft
  expect(initial.report).toEqual(pdfRequest(qaSubmissions[0]).report)
  expect(initial.analysis).toEqual(pdfRequest(qaSubmissions[0]).analysis)
  expect(planForRequest(initial).causes.map(cause => cause.reference)).toEqual(planForRequest({ report: body, analysis }).causes.map(cause => cause.reference))
  expect(monitoringAnalysis(initial).result.cards.map(cause => cause.name)).toEqual(['개방 대기 중 혼합분말 흡습'])
  expect((await api.qaSubmissions()).map(item => item.id)).toEqual(['mock-rca-851'])
  expect(initial.review.status).toBe(QA_REVIEW.PENDING)
  expect(await api.qaCapa(identity)).toBeNull()
  expect(values.size).toBe(0)
  await api.saveQaReviewComment(identity, 'R1 검토 의견')
  expect((await api.qaSubmission(identity)).analysis).toEqual(initial.analysis)
  await api.decideQaReview(identity, 'R1 검토 의견', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity)
  expect(running).toMatchObject({ status: CAPA_STATE.RUNNING, identity })
  expect(running.source.report).toEqual(initial.report)
  expect(running.source.analysis).toEqual(initial.analysis)
  expect(running.plan.causes.map(cause => cause.title)).toEqual(['개방 대기 중 혼합분말 흡습'])
  const bytes = new Map(values)
  at += 12001
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect((await restored.qaSubmission(identity)).report).toEqual(initial.report)
  expect(await restored.qaCapa(identity)).toMatchObject({ status: CAPA_STATE.READY, runId: running.runId })
  expect(values).toEqual(bytes)
}, 15000)

it.each([QA_REVIEW.PENDING, QA_REVIEW.APPROVED, QA_REVIEW.CHANGES])('기본 초기 ID의 과거 %s 기록을 새 흡습 본문과 결합하거나 조회 중 덮어쓰지 않는다', async (status) => {
  const { api } = await import('./api')
  const initial = legacyQaSubmissions[0], identity = capaIdentity(initial), store = createReviewStore(storage)
  if (status === QA_REVIEW.PENDING) store.saveComment(identity, '기존 조사 의견')
  else store.decide(identity, '기존 조사 의견', status)
  const before = new Map(values), request = await api.qaSubmission(identity)
  expect(request.report).toEqual(initial.report)
  expect(request.analysis).toEqual(initial.analysis)
  expect(request.review).toEqual({ status, comment: '기존 조사 의견' })
  expect(request.referencePlan).toBeNull()
  expect(await api.qaCapa(identity)).toBeNull()
  expect(values).toEqual(before)
})

it('같은 초기 ID에 CAPA 승인 당시 사본이 있으면 기본 mock보다 그 본문·분석을 먼저 복원한다', async () => {
  const { api } = await import('./api')
  const initial = structuredClone(legacyQaSubmissions[0]), identity = capaIdentity(initial)
  initial.report.sections[0].rows[0].v = '기존 검토 당시 보관 본문'
  const review = createReviewStore(storage).decide(identity, '과거 승인 의견', QA_REVIEW.APPROVED)
  const store = createCapaStore(storage), reserved = store.reserve({ ...initial, review }).record
  store.finish(reserved, null, 0)
  const before = new Map(values), restored = await api.qaSubmission(identity)
  expect(restored.report).toEqual(initial.report)
  expect(restored.analysis).toEqual(initial.analysis)
  expect(restored.referencePlan).toBeNull()
  expect(values).toEqual(before)
})

it('초기 R1 승인 후 CAPA 시작만 실패해도 검토 당시 R1 본문을 복원하고 동일 실행을 재시도한다', async () => {
  const { api } = await import('./api')
  const initial = (await api.qaSubmissions())[0], identity = capaIdentity(initial)
  vi.spyOn(api, 'startQaCapa').mockRejectedValueOnce(new Error('시작 연결 실패'))
  await expect(api.decideQaReview(identity, '', QA_REVIEW.APPROVED)).resolves.toMatchObject({ status: QA_REVIEW.APPROVED, capaStartError: '시작 연결 실패' })
  const before = values.get('yield-qa-reviews'), failed = await api.qaCapa(identity)
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect((await restored.qaSubmission(identity)).report).toEqual(initial.report)
  expect(await restored.startQaCapa(identity)).toMatchObject({ status: CAPA_STATE.RUNNING, runId: failed.runId, attempt: 2 })
  expect(values.get('yield-qa-reviews')).toBe(before)
}, 10000)

it('CAPA 승인 저장 실패는 검토 대기를 보존하고 성공 후 두 화면·새 모듈에서 조치 중과 재처리 잠금을 복원한다', async () => {
  let at = 1000
  vi.spyOn(Date, 'now').mockImplementation(() => at)
  const { api } = await import('./api')
  const initial = await processSubmission(api), identity = capaIdentity(initial)
  createReviewStore(storage).decide(identity, '보존할 RCA 검토 결과', QA_REVIEW.APPROVED)
  const running = await api.startQaCapa(identity)
  at += 12001
  const [monitoring, detail] = await Promise.all([api.qaCapa(identity), api.qaCapa(identity)])
  const before = values.get(CAPA_STORAGE_KEY), reviewBefore = values.get('yield-qa-reviews'), write = storage.setItem
  storage.setItem = (key, value) => { if (key === CAPA_STORAGE_KEY) throw new Error('승인 저장 실패'); write(key, value) }
  await expect(api.approveQaCapa(identity, running.runId)).rejects.toThrow('승인 저장 실패')
  expect(values.get(CAPA_STORAGE_KEY)).toBe(before)
  for (const record of [monitoring, detail, await api.qaCapa(identity)])
    expect(capaApprovalButton({ record })).toMatchObject({ label: '승인하기', disabled: false })
  storage.setItem = write
  const pending = api.approveQaCapa(identity, running.runId)
  expect(capaApprovalButton({ record: monitoring, processing: true })).toMatchObject({ label: '승인하기', disabled: true })
  const saved = await pending
  const expected = { visible: true, label: '조치 중', primary: false, disabled: true }
  expect(capaApprovalButton({ record: saved })).toEqual(expected)
  expect(capaApprovalButton({ record: await api.qaCapa(identity) })).toEqual(expected)
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect(capaApprovalButton({ record: await restored.qaCapa(identity) })).toEqual(expected)
  await expect(restored.approveQaCapa(identity, running.runId)).rejects.toThrow('최신')
  await expect(restored.reanalyzeQaCapa(identity, running.runId)).rejects.toThrow('계획')
  expect(values.get('yield-qa-reviews')).toBe(reviewBefore)
  expect((await restored.qaCapa(identity)).source.report).toEqual(initial.report)
}, 10000)

it('기존 공정에서 실제 전송한 수정 RCA를 승인하면 같은 제출 건의 CAPA를 시작하고 본문·분석을 보존한다', async () => {
  let at = 1000
  vi.spyOn(Date, 'now').mockImplementation(() => at)
  const { api } = await import('./api')
  const { flow } = await import('./flow')
  const draft = await api.rcaReport(851)
  const process = await api.rca(851), batch = await api.batchCase(851)
  expect(draft.sections.find(section => section.no === 4).rows.filter(row => row.cause).map(row => [row.cause.id, row.v])).toEqual([['R1', '상대습도 58%인 타정실에서 혼합분말이 25분간 개방 대기하며 흡습해 금형 배출 직후 치핑이 증가했고, 양품 수량이 감소했다.']])
  expect(process.causes.map(cause => [cause.id, cause.short])).toEqual([['R1', '개방 대기 중 혼합분말 흡습']])
  expect(batch.result.cards).toEqual(draft.analysis.result.cards)
  expect(process.causes).toEqual(draft.analysis.causes)
  draft.sections[1].rows[0].v = '사용자가 실제 수정한 조사 본문'
  flow.analysed = true
  const initial = await api.submitRcaReport(draft),
    identity = capaIdentity(initial)
  expect(initial.report.docNo).toBe('RCA-2021-0122-851')
  expect((await api.qaSubmissions()).map((s) => s.id)).toEqual([initial.id])
  expect(await api.qaCapa(identity)).toBeNull()
  const pendingReview = await api.qaSubmission(identity)
  expect(monitoringAnalysis(pendingReview).result.cards.map((c) => [c.id, c.name])).toEqual([['R1', '개방 대기 중 혼합분말 흡습']])
  expect(pendingReview.analysis).toEqual(initial.analysis)
  await expect(api.startQaCapa(identity)).rejects.toThrow('RCA 승인')
  await api.decideQaReview(identity, '', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity)
  expect(running.status).toBe(CAPA_STATE.RUNNING)
  expect(running.source.report).toEqual(initial.report)
  expect(running.plan.rcaPreview.unconfirmed).toBe(initial.report.unconfirmed)
  expect(running.source.analysis).toEqual(initial.analysis)
  expect(running.identity).toEqual(identity)
  expect(running.plan.similar.cases.map((c) => c.no)).toEqual([720, 684, 563])
  const serialized = values.get(CAPA_STORAGE_KEY)
  at += 12001
  expect(await api.qaCapa(identity)).toMatchObject({ runId: running.runId, status: CAPA_STATE.READY })
  expect(values.get(CAPA_STORAGE_KEY)).toBe(serialized)
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect(await restored.qaCapa(identity)).toMatchObject({ runId: running.runId, status: CAPA_STATE.READY })
  expect(await restored.startQaCapa(identity)).toMatchObject({ runId: running.runId, status: CAPA_STATE.READY })
  expect((await restored.qaSubmission(identity)).review.status).toBe(QA_REVIEW.APPROVED)
  expect((await restored.qaSubmission(identity)).report).toEqual(initial.report)
}, 10000)

it('이전 구현의 자료 없음 기록도 초기화 없이 같은 실행으로 재시도하고 기존 승인을 재사용한다', async () => {
  const { api } = await import('./api')
  const original = await processSubmission(api),
    identity = capaIdentity(original)
  const review = createReviewStore(storage).decide(identity, '기존 승인 의견', QA_REVIEW.APPROVED)
  const request = { ...original, review },
    store = createCapaStore(storage)
  const reserved = store.reserve(request).record
  store.finish(reserved, null, 0)
  const reviewBytes = values.get('yield-qa-reviews')
  const before = await api.qaCapa(identity)
  expect(before.status).toBe(CAPA_STATE.EMPTY)
  const retried = await api.startQaCapa(identity)
  expect(retried).toMatchObject({ runId: before.runId, attempt: 2, status: CAPA_STATE.RUNNING })
  expect(values.get('yield-qa-reviews')).toBe(reviewBytes)
  expect(retried.source.report).toEqual(original.report)
}, 10000)

it('RCA 저장 실패는 CAPA를 시작하지 않고 CAPA 시작 실패는 승인을 보존하며 재시도한다', async () => {
  const { api } = await import('./api')
  const initial = await processSubmission(api),
    identity = capaIdentity(initial)
  const start = vi.spyOn(api, 'startQaCapa')
  const write = storage.setItem
  storage.setItem = () => {
    throw new Error('RCA 저장 실패')
  }
  await expect(api.decideQaReview(identity, '', QA_REVIEW.APPROVED)).rejects.toThrow('RCA 저장 실패')
  expect(start).not.toHaveBeenCalled()
  storage.setItem = write
  start.mockRejectedValueOnce(new Error('CAPA 시작 실패'))
  expect(await api.decideQaReview(identity, '', QA_REVIEW.APPROVED)).toMatchObject({ status: QA_REVIEW.APPROVED, capaStartError: 'CAPA 시작 실패' })
  const failed = await api.qaCapa(identity)
  expect(failed.status).toBe(CAPA_STATE.FAILED)
  expect((await api.qaSubmission(identity)).review.status).toBe(QA_REVIEW.APPROVED)
  const retry = await api.startQaCapa(identity)
  expect(retry).toMatchObject({ status: CAPA_STATE.RUNNING, runId: failed.runId, attempt: 2 })
  await expect(api.decideQaReview(identity, '', QA_REVIEW.APPROVED)).rejects.toThrow('이미 처리')
}, 10000)

it('과거 승인·CAPA 기록 없음과 미지원 자료를 구분하고 잘못된 사건은 거부한다', async () => {
  const { api } = await import('./api')
  const legacy = legacyQaSubmissions[0],
    identity = capaIdentity(legacy)
  createReviewStore(storage).decide(identity, '', QA_REVIEW.APPROVED)
  expect(await api.qaCapa(identity)).toBeNull()
  expect(values.has(CAPA_STORAGE_KEY)).toBe(false)
  await expect(api.startQaCapa({ ...identity, code: 23 })).rejects.toThrow('제출본')
  expect(await api.startQaCapa(identity)).toMatchObject({ status: CAPA_STATE.EMPTY })
  expect((await api.qaSubmission(identity)).report).toEqual(legacy.report)
  const other = createSubmissionStore(storage).save({ ...legacy.report, code: 23, batch: 790, docNo: 'RCA-other' }, null, 'other-case')
  const otherIdentity = capaIdentity(other)
  createReviewStore(storage).decide(otherIdentity, '', QA_REVIEW.APPROVED)
  expect(await api.startQaCapa(otherIdentity)).toMatchObject({ status: CAPA_STATE.EMPTY })
}, 10000)

it.each([CAPA_STATE.READY, CAPA_STATE.ACTIVE])('이전 로트·셋업 제출본의 %s CAPA를 흡습 계획으로 소급 연결하지 않고 저장 바이트를 보존한다', async (status) => {
  const { api } = await import('./api')
  const initial = legacyQaSubmissions[0]
  const original = createSubmissionStore(storage).save({ ...initial.report, analysis: initial.analysis }, initial.incident, 'legacy-submission'),
    identity = capaIdentity(original)
  const review = createReviewStore(storage).decide(identity, '보관된 승인 의견', QA_REVIEW.APPROVED)
  const store = createCapaStore(storage),
    reserved = store.reserve({ ...original, review }).record
  const oldPlan = { root: { id: 'R1', title: '이전 R1' }, progress: [{ id: 'R2', title: '과립 수분 저하' }], actions: [{ id: 'CA', content: '이전 계획' }] }
  store.finish(reserved, oldPlan, 0)
  if (status === CAPA_STATE.ACTIVE) store.activate({ ...original, review }, reserved.runId)
  const before = values.get(CAPA_STORAGE_KEY),
    reviewBefore = values.get('yield-qa-reviews'), submissionBefore = values.get('yield-rca-submissions')
  const shown = await api.qaCapa(identity)
  expect(shown.identity).toEqual(identity)
  expect(shown.source.report).toEqual(original.report)
  expect(shown.status).toBe(CAPA_STATE.EMPTY)
  expect(shown.plan).toBeNull()
  expect(shown.referencePlan).toBeUndefined()
  const current = await api.qaSubmission(identity)
  expect(monitoringAnalysis(current, shown)).toEqual(original.analysis)
  expect(linkedAnalysis(current)).toEqual(original.analysis)
  expect(values.get(CAPA_STORAGE_KEY)).toBe(before)
  expect(values.get('yield-qa-reviews')).toBe(reviewBefore)
  await expect(api.approveQaCapa(identity, shown.runId)).rejects.toThrow('연결된 CAPA 계획 자료')
  expect(await api.startQaCapa(identity)).toMatchObject({ status: CAPA_STATE.EMPTY, runId: shown.runId })
  expect(values.get(CAPA_STORAGE_KEY)).toBe(before)
  expect(store.get(identity).plan).toEqual(oldPlan)
  expect(store.get(identity).status).toBe(status)
  expect(values.get('yield-rca-submissions')).toBe(submissionBefore)
  expect((await api.qaSubmission(identity)).report).toEqual(original.report)
  expect((await api.qaSubmission(identity)).analysis).toEqual(original.analysis)
  expect(await api.rcaReport(original.report.batch)).toEqual({ ...original.report, analysis: original.analysis })
  expect(values.get('yield-rca-submissions')).toBe(submissionBefore)
}, 10000)


it('신규 진입은 RCA 요청 하나뿐이며 과거 별도 완료 건의 확인 이력을 삭제하거나 다시 등록하지 않는다', async () => {
  const { api } = await import('./api')
  const { createQaNoticeStore, QA_NOTICE_ACTION } = await import('./qaNotices')
  const oldIdentity = { code: 13, batch: 851, docNo: 'RCA-2021-0122-851', submission: 'mock-capa-result-851-r1', runId: 'mock-capa-execution-851-r1', resultId: 'mock-capa-result-receipt-851-r1' }
  createQaNoticeStore(storage).mark(oldIdentity, QA_NOTICE_ACTION.READ)
  const before = new Map(values)
  expect((await api.qaSubmissions()).map(item => item.id)).toEqual(['mock-rca-851'])
  expect(await api.qaSubmission(oldIdentity)).toBeNull()
  const notices = await api.qaNotifications()
  expect(notices).toHaveLength(1)
  expect(notices[0]).toMatchObject({ title: 'RCA 보고서 검토 요청', unread: true })
  expect(values).toEqual(before)
})

it('RCA 승인·분석에는 예약하지 않고 계획 승인 저장 성공 후 3초 경계에서 같은 실행의 결과와 알림을 복원한다', async () => {
  let at = 1000
  vi.spyOn(Date, 'now').mockImplementation(() => at)
  const { api } = await import('./api')
  const initial = (await api.qaSubmissions())[0], identity = capaIdentity(initial)
  await api.decideQaReview(identity, '', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity)
  expect(running.mockResultDelivery).toBeUndefined()
  at += 12001
  const ready = await api.qaCapa(identity)
  expect(ready.status).toBe(CAPA_STATE.READY)
  expect(ready.mockResultDelivery).toBeUndefined()
  const before = new Map(values), write = storage.setItem
  storage.setItem = (key, value) => { if (key === CAPA_STORAGE_KEY) throw new Error('승인 저장 실패'); write(key, value) }
  await expect(api.approveQaCapa(identity, ready.runId)).rejects.toThrow('승인 저장 실패')
  expect(values).toEqual(before)
  storage.setItem = write
  const saved = await api.approveQaCapa(identity, ready.runId)
  const dueAt = at + 3000, approvedBytes = values.get(CAPA_STORAGE_KEY)
  expect(saved.mockResultDelivery.dueAt).toBe(dueAt)
  expect(capaApprovalButton({ record: saved })).toMatchObject({ label: '조치 중', disabled: true })
  await expect(api.approveQaCapa(identity, ready.runId)).rejects.toThrow('최신')
  expect(values.get(CAPA_STORAGE_KEY)).toBe(approvedBytes)
  at = dueAt - 1
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect(capaApprovalButton({ record: await restored.qaCapa(identity) })).toMatchObject({ label: '조치 중', disabled: true })
  expect((await restored.qaNotifications()).some(item => item.identity.resultId)).toBe(false)
  expect(await restored.qaCapaResult(identity, ready.runId)).toBeNull()
  at = dueAt
  const [monitoring, detail] = await Promise.all([restored.qaCapa(identity), restored.qaCapa(identity)])
  for (const record of [monitoring, detail]) expect(capaApprovalButton({ record })).toMatchObject({ label: '유효성 평가', primary: true, disabled: false })
  expect(monitoring.actionResult.identity).toEqual(identity)
  expect(monitoring.actionResult.runId).toBe(running.runId)
  expect(monitoring.source.report).toEqual(initial.report)
  expect(monitoring.source.analysis).toEqual(initial.analysis)
  const notices = await restored.qaNotifications(), notice = notices.find(item => item.identity.resultId)
  expect(notice).toMatchObject({ text: 'Batch 851의 CAPA 조치 결과가 도착했습니다. 유효성 평가를 진행해 주세요.', unread: true })
  const { QA_NOTICE_ACTION } = await import('./qaNotices')
  await restored.saveQaNotice(notice.identity, QA_NOTICE_ACTION.CLOSE)
  vi.resetModules()
  const { api: again } = await import('./api')
  expect((await again.qaNotifications()).find(item => item.id === notice.id)).toMatchObject({ frontClosed: true, unread: true })
  await again.saveQaNotice(notice.identity, QA_NOTICE_ACTION.READ)
  expect((await again.qaNotifications()).find(item => item.id === notice.id)).toMatchObject({ frontClosed: true, unread: false })
  expect(await again.qaCapaResult(identity, running.runId)).toEqual(monitoring)
  expect(await again.qaCapaResult(identity, 'old-run')).toBeNull()
  expect((await again.qaSubmissions()).map(item => item.id)).toEqual([initial.id])
  expect(values.get(CAPA_STORAGE_KEY)).toBe(approvedBytes)
  const { dashboardStages, QA_STAGE } = await import('./qaDashboard')
  expect(dashboardStages(await again.qaSubmission(identity), monitoring).at(-1).state).toBe(QA_STAGE.WAIT)
}, 20000)

it('이미 승인된 저장 계획에는 새 결과를 소급 예약하거나 다른 비교 자료를 붙이지 않는다', async () => {
  const { api } = await import('./api')
  const initial = await processSubmission(api), identity = capaIdentity(initial)
  const review = createReviewStore(storage).decide(identity, '기존 의견', QA_REVIEW.APPROVED)
  let at = 1000
  vi.spyOn(Date, 'now').mockImplementation(() => at)
  const running = await api.startQaCapa(identity)
  at += 12001
  createCapaStore(storage).activate({ ...initial, review }, running.runId)
  at += 100000000
  const before = new Map(values), record = await api.qaCapa(identity)
  expect(capaApprovalButton({ record })).toMatchObject({ label: '조치 중', disabled: true })
  expect(record.mockResultDelivery).toBeUndefined()
  expect((await api.qaNotifications()).some(item => item.identity.resultId)).toBe(false)
  expect(await api.qaCapaResult(identity, running.runId)).toBeNull()
  expect(values).toEqual(before)
}, 15000)
