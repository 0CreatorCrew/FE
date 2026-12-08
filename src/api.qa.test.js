import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

it('검토 API는 실제 보관된 제출 건에만 쓰고 공정 전송 상태·제출 본문을 바꾸지 않는다', async () => {
  const values = new Map()
  vi.stubGlobal('sessionStorage', { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) })
  const { api } = await import('./api')
  const { flow } = await import('./flow')
  const { QA_REVIEW } = await import('./reviews')
  const request = (await api.qaSubmissions())[0],
    identity = { ...request.report, submission: request.id }
  await expect(api.decideQaReview({ ...identity, submission: 'missing' }, '', QA_REVIEW.APPROVED)).rejects.toThrow('제출본')
  await api.saveQaReviewComment(identity, '근거 보완 필요')
  await api.decideQaReview(identity, '근거 보완 필요', QA_REVIEW.CHANGES)
  const restored = await api.qaSubmission(identity)
  expect(restored.report).toEqual(request.report)
  expect(restored.review).toEqual({ decidedAt: expect.any(Number), comment: '근거 보완 필요', status: QA_REVIEW.CHANGES, source: { report: request.report, analysis: request.analysis, incident: request.incident } })
  expect(flow.sent).toBe(false)
  await expect(api.decideQaReview(identity, '', QA_REVIEW.APPROVED)).rejects.toThrow('이미 처리')
})

it('QA 수율 상세는 같은 제품·배치로만 조회하고 RCA 분석을 대신 연결하지 않는다', async () => {
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const { api } = await import('./api')
  const { qaSubmissions } = await import('./data/qaSubmissions')
  const { batchCase } = await import('./data/batchCase')
  const request = qaSubmissions[0]
  expect(await api.qaBatchCase(request.report.code, request.report.batch)).toEqual({ glance: batchCase[request.report.batch].glance })
  expect((await api.batchCase(request.report.batch)).glance).toEqual(batchCase[request.report.batch].glance)
  expect(await api.qaBatchCase(23, request.report.batch)).toBeNull()
})

it('QA 저장소 오류는 QA에서 알리고 공정 보고서 목록과 보관 원문은 유지한다', async () => {
  const data = new Map([['yield-rca-submissions', '{']])
  vi.stubGlobal('sessionStorage', { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) })
  const { api } = await import('./api')
  await expect(api.qaSubmissions()).rejects.toThrow()
  const reports = await api.reportList()
  expect(reports.rows.length).toBeGreaterThan(0)
  expect(reports.rows.every((r) => !r.qaTo)).toBe(true)
  expect(data.get('yield-rca-submissions')).toBe('{')
})

it('공정 승인·분석·전송 없이 QA 초기 목록과 제출 건을 직접 조회한다', async () => {
  const data = new Map()
  vi.stubGlobal('sessionStorage', { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) })
  const { api } = await import('./api')
  const { flow } = await import('./flow')
  expect([flow.confirmed, flow.analysed, flow.sent]).toEqual([false, false, false])
  const requests = await api.qaSubmissions()
  expect(requests).toHaveLength(1)
  expect(requests.some(s => s.id === 'mock-rca-851')).toBe(true)
  const initial = requests[0]
  const opened = await api.qaSubmission({ ...initial.report, submission: initial.id })
  expect(opened).toEqual(initial)
  expect(opened.source).toBe('initial-mock')
  expect(opened.incident.code).toBe(opened.report.code)
  expect(opened.incident.batch).toBe(opened.report.batch)
  const { monitoringAnalysis } = await import('./qaDashboard')
  const whys = monitoringAnalysis(opened).causes[0].whys
  expect(whys).toHaveLength(5)
  expect(whys).toEqual(opened.analysis.causes[0].whys)
  expect(whys.map(why => why.q)).toEqual(opened.report.sections.find(section => section.no === 5).rows.map(row => row.v))
  expect([flow.confirmed, flow.analysed, flow.sent]).toEqual([false, false, false])
  expect(data.size).toBe(0)
})

it('5 Whys가 비어 있던 기존 초기 저장본은 조회 시 새 본문·분석으로 덮어쓰거나 보충하지 않는다', async () => {
  const { api } = await import('./api')
  const { qaSubmissions } = await import('./data/qaSubmissions')
  const { createReviewStore, QA_REVIEW } = await import('./reviews')
  const { monitoringAnalysis } = await import('./qaDashboard')
  for (const status of [QA_REVIEW.PENDING, QA_REVIEW.APPROVED]) {
    const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }
    vi.stubGlobal('sessionStorage', storage)
    const request = structuredClone(qaSubmissions[0]), identity = { ...request.report, submission: request.id }
    request.report.sections.find(section => section.no === 5).rows = []
    request.analysis.causes[0].whys = []
    const source = { report: request.report, analysis: request.analysis }, store = createReviewStore(storage)
    if (status === QA_REVIEW.PENDING) store.saveComment(identity, '보관된 검토 의견', source)
    else store.decide(identity, '보관된 검토 의견', status, source)
    const before = new Map(data), restored = await api.qaSubmission(identity)
    expect(restored.report).toEqual(source.report)
    expect(restored.analysis).toEqual(source.analysis)
    expect(monitoringAnalysis(restored).causes[0].whys).toEqual([])
    expect(restored.review.status).toBe(status)
    expect(data).toEqual(before)
  }
})

it('API가 초안과 함께 제공한 분석을 전송 본문과 보관하고 조회 객체의 후속 변경과 격리한다', async () => {
  const values = new Map()
  vi.stubGlobal('sessionStorage', { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) })
  const { api } = await import('./api')
  const { flow } = await import('./flow')
  const before = { confirmed: flow.confirmed, analysed: flow.analysed, sent: flow.sent }
  try {
    const draft = await api.rcaReport(851)
    draft.sections[1].rows[0].v = '전송 시 수정한 내용'
    const expected = structuredClone(draft.analysis)
    expect(expected).toMatchObject({ code: draft.code, batch: draft.batch })
    flow.analysed = true
    const saved = await api.submitRcaReport(draft)
    draft.analysis.result.cards[0].name = '초안 분석 변경'
    saved.analysis.result.cards[0].name = '반환 분석 변경'
    const restored = await api.qaSubmission({ ...saved.report, submission: saved.id })
    expect(restored.report.sections[1].rows[0].v).toBe('전송 시 수정한 내용')
    expect(restored.analysis).toEqual(expected)
    expect(restored.source).toBe('local-submission')
    expect(restored.evidence).toBeNull()
    const requests = await api.qaSubmissions()
    expect(requests.filter(s => s.report.docNo === saved.report.docNo).map(s => s.id)).toEqual([saved.id])
    expect(requests.map(s => s.id)).toEqual([saved.id])
  } finally { Object.assign(flow, before) }
})

it('항목 확인 API는 별도 저장·복원하고 본문 변경 무효화와 저장 실패가 승인 원문에 영향을 주지 않는다', async () => {
  const values = new Map([['original', '승인 원문']])
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  vi.stubGlobal('sessionStorage', storage)
  const { api } = await import('./api')
  expect(await api.reportFieldReviews('case-run-revision')).toEqual({})
  expect(values.size).toBe(1)
  await api.confirmReportField('case-run-revision', 'section-row', '확인할 원문')
  expect(await api.reportFieldReviews('case-run-revision')).toEqual({ 'section-row': { value: '확인할 원문' } })
  expect(await api.reportFieldReviews('other-revision')).toEqual({})
  await api.invalidateReportField('case-run-revision', 'section-row')
  expect((await api.reportFieldReviews('case-run-revision'))['section-row'].value).toBeNull()
  const before = new Map(values)
  storage.setItem = () => { throw new Error('저장 실패') }
  await expect(api.confirmReportField('case-run-revision', 'section-row', '새 원문')).rejects.toThrow('저장 실패')
  expect(values).toEqual(before)
})

it('재분석의 검토 버전은 조회로 만들지 않고 실제 시작 경계에서 갱신하며 모듈 복원 후에도 유지한다', async () => {
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  vi.stubGlobal('sessionStorage', storage)
  const { api } = await import('./api')
  const before = await api.rcaReport(851)
  expect(values.size).toBe(0)
  await api.beginReportFieldReview(851)
  const first = await api.rcaReport(851)
  expect(first.fieldReviewVersion).toBeTruthy()
  expect(first.sections).toEqual(before.sections)
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect((await restored.rcaReport(851)).fieldReviewVersion).toBe(first.fieldReviewVersion)
  await restored.beginReportFieldReview(851)
  expect((await restored.rcaReport(851)).fieldReviewVersion).not.toBe(first.fieldReviewVersion)
})

it('공정 RCA의 입력 저장과 확인 후 잠금은 API에서도 같고 제출 후 변경과 오래된 실행 응답을 거부한다', async () => {
  vi.resetModules()
  const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }
  vi.stubGlobal('sessionStorage', storage)
  const { api } = await import('./api'), { flow } = await import('./flow'), { ROLE } = await import('./role')
  const { fieldReviewScope } = await import('./reportFieldPolicy'), { editReportRow, confirmReportRow } = await import('./reportReview')
  const report = await api.rcaReport(851), scope = fieldReviewScope(report, ROLE.PROCESS, 'rca')
  const row = report.sections[1].rows[0], key = JSON.stringify([2, row.k]), locked = report.sections[0].rows[0]
  await expect(api.saveProcessReportField(851, 1, locked.k, '기본 정보 무단 변경', scope)).rejects.toThrow('잠긴')
  expect(values.size).toBe(0)
  await api.saveProcessReportField(851, 2, row.k, '수정 중인 관찰된 문제', scope)
  expect(await api.reportFieldReviews(scope)).toEqual({})
  editReportRow(row, '수정 중인 관찰된 문제', true)
  await api.confirmReportField(scope, key, row.v); confirmReportRow(row, scope)
  const before = new Map(values)
  await expect(api.saveProcessReportField(851, 2, row.k, '확인 후 무단 변경', scope)).rejects.toThrow('잠긴')
  expect(values).toEqual(before)
  flow.analysed = true
  const submitted = await api.submitRcaReport(report)
  expect(submitted.report.sections[1].rows[0].v).toBe(row.v)
  const bytes = values.get('yield-rca-submissions')
  await expect(api.saveProcessReportField(851, 2, row.k, '제출 후 수정', scope)).rejects.toThrow('읽기 전용')
  expect(values.get('yield-rca-submissions')).toBe(bytes)
  flow.sent = false
  await api.beginReportFieldReview(851)
  await expect(api.saveProcessReportField(851, 2, row.k, '이전 실행의 늦은 저장', scope)).rejects.toThrow('버전')
}, 10000)
