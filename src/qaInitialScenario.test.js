import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { qaSubmissions, legacyQaSubmissions } from './data/qaSubmissions'
import { initialRcaScenario } from './data/qaRcaScenario'
import { createReviewStore, QA_REVIEW } from './reviews'
import { createSubmissionStore } from './submissions'
import { linkedAnalysis, rcaTrends } from './qaDashboard'
import { CAPA_STATE } from './qaCapa'
import { pdfRequest } from './data/reportPdf'
import { planForRequest } from './data/qaCapa'

let values, storage
beforeEach(() => {
  vi.resetModules()
  values = new Map()
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
})
afterEach(() => vi.unstubAllGlobals())
const identity = item => ({ code: item.report.code, batch: item.report.batch, docNo: item.report.docNo, submission: item.id })

it('초기 보고서·연결 분석·재현시험 근거는 같은 실제 R1만 사용하고 이전 자료나 다른 사건을 바꾸지 않는다', () => {
  const initial = qaSubmissions[0], before = JSON.stringify(legacyQaSubmissions)
  const roots = initial.report.sections.find(section => section.no === 4).rows.filter(row => row.cause)
  expect(roots.map(row => [row.cause.id, row.v])).toEqual([['R1', '상대습도 58%인 타정실에서 혼합분말이 25분간 개방 대기하며 흡습해 금형 배출 직후 치핑이 증가했고, 양품 수량이 감소했다.']])
  expect(initial.analysis.causes.map(cause => [cause.id, cause.title])).toEqual(roots.map(row => [row.cause.id, row.v]))
  expect(initial.analysis.causes[0].reportRows).toEqual(initial.report.sections.find(section => section.no === 4).rows.map(({ k, v }) => ({ k, v })))
  expect(initial.analysis.result.cards.map(cause => cause.name)).toEqual(['개방 대기 중 혼합분말 흡습'])
  const original = legacyQaSubmissions[0].analysis.result
  expect(initial.analysis.result.trend).toHaveLength(6)
  expect(initial.analysis.result.trend).toEqual(original.trend.map(item => ({ ...item, tags: [] })))
  expect(initial.analysis.result.batches).toEqual(original.batches)
  expect(rcaTrends(initial.analysis.result, 'R1')).toEqual(initial.analysis.result.trend)
  expect(rcaTrends({ trend: [] }, 'R1')).toEqual([])
  expect(initial.analysis.result.similar).toBeNull()
  const whyText = [
    '치핑 5,200정을 선별하면서 수율이 하한에 미달했다.',
    '모서리 손상은 금형 배출 직후 확인됐으며 배출력이 상승한 구간에 집중됐다.',
    '재현시험에서 투입 전 수분이 높은 개방 조건의 배출력과 치핑률이 높았다.',
    '개방 대기 중 수분이 0.6%p 증가했고 밀폐 조건에서는 0.1%p 증가했다.',
    '당시 제조지시와 작업 절차는 개방·밀폐 대기를 모두 허용했다.',
  ]
  expect(initial.analysis.causes[0].whys.map(why => why.q)).toEqual(whyText)
  expect(initial.analysis.causes[0].whys.every(why => !why.a && !why.k)).toBe(true)
  expect(initial.analysis.causes[0].whys.every(why => why.confirmed)).toBe(true)
  const whySection = initial.report.sections.find(section => section.no === 5)
  expect(whySection.rows.map(row => row.v)).toEqual(whyText)
  expect(whySection.filled).toBe(false)
  expect(initial.evidence).toBeNull()
  expect(initial.analysis.run_id).toBeUndefined()
  expect(initial.analysis.as_of).toBeUndefined()
  const other = structuredClone(legacyQaSubmissions[0]); other.report.batch = 850
  expect(initialRcaScenario(other)).toBe(other)
  expect(JSON.stringify(legacyQaSubmissions)).toBe(before)
})

it('기본 초기 주소 조회·새로고침은 본문을 저장하거나 승인하지 않고 같은 R1을 반환한다', async () => {
  const { api } = await import('./api'), key = identity(qaSubmissions[0])
  const request = await api.qaSubmission(key)
  expect(request.report).toEqual(pdfRequest(qaSubmissions[0]).report)
  expect(request.analysis).toEqual(pdfRequest(qaSubmissions[0]).analysis)
  expect(request.review.status).toBe(QA_REVIEW.PENDING)
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect(await restored.qaSubmission(key)).toEqual(request)
  expect(values.size).toBe(0)
  expect(await restored.qaCapa(key)).toBeNull()
  expect(values.size).toBe(0)
})

it.each([QA_REVIEW.PENDING, QA_REVIEW.APPROVED, QA_REVIEW.CHANGES])('기존 초기 ID의 %s 검토는 당시 로트·셋업 본문으로 복원하고 저장 바이트를 보존한다', async status => {
  const initial = legacyQaSubmissions[0], key = identity(initial), store = createReviewStore(storage)
  if (status === QA_REVIEW.PENDING) store.saveComment(key, '과거 조사 의견')
  else store.decide(key, '과거 조사 의견', status)
  const before = new Map(values), { api } = await import('./api'), request = await api.qaSubmission(key)
  expect(request.report).toEqual(initial.report)
  expect(request.analysis).toEqual(initial.analysis)
  expect(request.review).toEqual({ comment: '과거 조사 의견', status })
  expect(values).toEqual(before)
})

it('새 R1의 명시적 의견 저장·승인 시 보관한 본문·분석을 복원하고 재승인을 잠근다', async () => {
  const { api } = await import('./api'), key = identity(qaSubmissions[0])
  await api.saveQaReviewComment(key, 'R1 검토 의견')
  await api.decideQaReview(key, 'R1 검토 의견', QA_REVIEW.APPROVED)
  const bytes = new Map(values)
  vi.resetModules()
  const { api: restored } = await import('./api'), request = await restored.qaSubmission(key)
  expect(request.report).toEqual(pdfRequest(qaSubmissions[0]).report)
  expect(request.analysis).toEqual(pdfRequest(qaSubmissions[0]).analysis)
  expect(request.review.source).toEqual({ report: request.report, analysis: request.analysis, incident: request.incident })
  expect(request.review.status).toBe(QA_REVIEW.APPROVED)
  expect(values).toEqual(bytes)
  await expect(restored.decideQaReview(key, '', QA_REVIEW.APPROVED)).rejects.toThrow('이미 처리')
  const capa = await restored.qaCapa(key)
  expect(capa.status).toBe(CAPA_STATE.RUNNING)
  expect(capa.source.report).toEqual(request.report)
  expect(capa.source.analysis).toEqual(request.analysis)
  expect(values).toEqual(bytes)
})

it('기존 실제 제출본과 분석 미연결 상태는 초기 R1으로 바꾸거나 보충하지 않는다', async () => {
  const initial = legacyQaSubmissions[0], store = createSubmissionStore(storage)
  const saved = store.save(initial.report, initial.incident, 'existing-submission'), before = new Map(values)
  const { api } = await import('./api'), requests = await api.qaSubmissions()
  expect(requests.map(item => item.id)).toEqual([saved.id])
  expect(requests[0].report).toEqual(saved.report)
  expect(linkedAnalysis(requests[0])).toBeNull()
  expect(await api.qaSubmission(identity(initial))).toBeNull()
  expect(values).toEqual(before)
})

it('새 공정 전송은 CAPA에 연결된 R1 본문·분석을 보관하고 초기 mock이나 과거 제출본으로 바꾸지 않는다', async () => {
  const { api } = await import('./api'), { flow } = await import('./flow')
  const draft = await api.rcaReport(851), { analysis, ...body } = draft
  expect(body).not.toEqual(legacyQaSubmissions[0].report)
  expect(planForRequest({ report: body, analysis })?.causes.map(cause => cause.title)).toEqual(['개방 대기 중 혼합분말 흡습'])
  flow.analysed = true
  const saved = await api.submitRcaReport(draft), bytes = new Map(values), request = await api.qaSubmission(identity(saved))
  expect(request.id).toBe(saved.id)
  expect(request.report).toEqual(saved.report)
  expect(request.analysis).toEqual(saved.analysis)
  expect((await api.qaSubmissions()).map(item => item.id)).toEqual([saved.id])
  expect(values).toEqual(bytes)
  expect(analysis.causes.map(cause => cause.short)).toEqual(['개방 대기 중 혼합분말 흡습'])
}, 10000)
