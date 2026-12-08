import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { capaIdentity, CAPA_STORAGE_KEY } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { CAPA_REPORT_STORAGE_KEY } from './qaCapaReport'
import { COMPLETION_REPORT_STORAGE_KEY } from './qaCompletionReport'
import { beginReportVisit, REPORT_START_STORAGE_KEY } from './reportStarts'
import { qaReportListRows } from './qaReportListPresentation'
import { reportFieldPolicy, policyRowReview, fieldReviewScope, FIELD_REVIEW } from './reportFieldPolicy'
import { editReportRow } from './reportReview'
import { ROLE } from './role'

let values, storage, at
beforeEach(() => {
  vi.resetModules(); values = new Map(); at = 1000
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
  vi.spyOn(Date, 'now').mockImplementation(() => at)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
const form = draft => ({ report: structuredClone(draft.report), revision: draft.revision })
async function evaluated() {
  const { api } = await import('./api'), request = (await api.qaSubmissions())[0], identity = capaIdentity(request)
  await api.decideQaReview(identity, 'RCA 승인 의견', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity); at += 12001
  await api.approveQaCapa(identity, running.runId); at += 3000
  const record = await api.qaCapaResult(identity, running.runId), scope = [identity, record.runId, record.actionResult.id]
  const evaluation = await api.qaCapaEvaluation(...scope)
  const completed = await api.completeQaCapaEvaluation(...scope, { ...evaluation, decision: 'observe', opinion: '완료 평가 의견', opinionEdited: true })
  return { api, identity, scope: [...scope, completed.revision] }
}
async function documentState(api, kind) {
  const groups = await api.qaReports(), document = groups[0].documents.find(item => item.kind === kind && item.current)
  return { document, presented: qaReportListRows(groups, {})[0].documents.find(item => item.id === document.id), pending: groups[0].pending }
}
function completeInput(draft) {
  const input = form(draft), policy = reportFieldPolicy(draft.report, ROLE.QUALITY, 'completion', draft.source)
  for (const section of input.report.sections) for (const row of section.rows) if (policyRowReview(row, section.no, policy, fieldReviewScope(draft.report, ROLE.QUALITY, 'completion')) === FIELD_REVIEW.NEEDED) editReportRow(row, '기록과 평가 결과를 검토하였음.', true)
  return input
}
it('CAPA 작성 진입은 본문 저장 없이 목록과 재접속에 반영하고 저장·완료 성공만 상태를 전진시킨다', async () => {
  let { api, identity, scope } = await evaluated()
  const before = new Map(values), draft = await api.qaCapaReport(...scope)
  expect(values).toEqual(before)
  expect((await documentState(api, 'capa')).presented.status).toBeNull()
  await beginReportVisit(draft, () => api.beginQaCapaReport(...scope))
  expect(values.has(CAPA_REPORT_STORAGE_KEY)).toBe(false)
  const first = await documentState(api, 'capa')
  expect(first.document).toMatchObject({ exists: true, savedRevision: 0, updatedAt: null, startedAt: at })
  expect(first.presented).toMatchObject({ status: '작성 중', changed: '기록 없음' })
  expect(first.pending).toBe(true)
  const bytes = values.get(REPORT_START_STORAGE_KEY)
  expect((await api.beginQaCapaReport(...scope)).created).toBe(false)
  expect(values.get(REPORT_START_STORAGE_KEY)).toBe(bytes)
  vi.resetModules(); ({ api } = await import('./api'))
  expect((await documentState(api, 'capa')).presented.status).toBe('작성 중')
  expect((await api.qaCapaReport(...scope)).revision).toBe(0)
  const write = storage.setItem
  storage.setItem = (key, value) => { if (key === CAPA_REPORT_STORAGE_KEY) throw new Error('용량 부족'); write(key, value) }
  await expect(api.saveQaCapaReport(...scope, form(draft))).rejects.toThrow('용량 부족')
  await expect(api.completeQaCapaReport(...scope, form(draft))).rejects.toThrow('용량 부족')
  expect((await documentState(api, 'capa')).presented.status).toBe('작성 중')
  storage.setItem = write; at += 1000
  const saved = await api.saveQaCapaReport(...scope, form(draft))
  expect((await documentState(api, 'capa')).document).toMatchObject({ savedRevision: 1, updatedAt: at })
  expect((await documentState(api, 'capa')).presented.status).toBe('작성 중')
  const completed = await api.completeQaCapaReport(...scope, form(saved))
  expect((await documentState(api, 'capa')).presented.status).toBe('작성 완료')
  const opened = await api.qaCapaReport(...scope)
  expect(opened).toMatchObject({ readOnly: true, revision: completed.revision })
  expect(await beginReportVisit(opened, () => api.beginQaCapaReport(...scope))).toBeNull()
  expect(await api.beginQaCapaReport(...scope)).toBeNull()
  expect(values.get(REPORT_START_STORAGE_KEY)).toBe(bytes)
  expect((await api.qaCapa(identity)).status).toBe('active')
  for (const [key, value] of before) expect(values.get(key)).toBe(value)
}, 20000)
it('완료보고서도 정상 작성 진입·재조회·실패·저장·완료를 구분하고 잘못된 제출/이전 실행은 시작하지 않는다', async () => {
  let { api, identity, scope: capaScope } = await evaluated()
  const capa = await api.completeQaCapaReport(...capaScope, form(await api.qaCapaReport(...capaScope)))
  const scope = [...capaScope, capa.revision], draft = await api.qaCompletionReport(...scope)
  expect(values.has(COMPLETION_REPORT_STORAGE_KEY)).toBe(false)
  await beginReportVisit(draft, () => api.beginQaCompletionReport(...scope))
  const bytes = values.get(REPORT_START_STORAGE_KEY)
  expect((await documentState(api, 'completion')).document).toMatchObject({ exists: true, savedRevision: 0, updatedAt: null })
  expect((await documentState(api, 'completion')).presented).toMatchObject({ status: '작성 중', changed: '기록 없음' })
  expect(values.has(COMPLETION_REPORT_STORAGE_KEY)).toBe(false)
  vi.resetModules(); ({ api } = await import('./api'))
  expect((await api.qaCompletionReport(...scope)).revision).toBe(0)
  expect((await documentState(api, 'completion')).presented.status).toBe('작성 중')
  for (const wrong of [[{ ...identity, submission: 'other' }, ...scope.slice(1)], [identity, 'old-run', ...scope.slice(2)], [...scope.slice(0, 4), 99]]) {
    expect(await api.qaCompletionReport(...wrong)).toBeNull()
    await expect(api.beginQaCompletionReport(...wrong)).rejects.toThrow()
  }
  expect(values.get(REPORT_START_STORAGE_KEY)).toBe(bytes)
  const priorRecords = values.get(CAPA_STORAGE_KEY), old = JSON.parse(priorRecords), oldKey = Object.keys(old)[0]
  old[oldKey].runId = 'previous-run'; values.set(CAPA_STORAGE_KEY, JSON.stringify(old))
  expect(await api.qaCompletionReport(...scope)).toBeNull()
  await expect(api.beginQaCompletionReport(...scope)).rejects.toThrow('현재 실행')
  values.set(CAPA_STORAGE_KEY, priorRecords)
  const write = storage.setItem
  storage.setItem = (key, value) => { if (key === COMPLETION_REPORT_STORAGE_KEY) throw new Error('용량 부족'); write(key, value) }
  await expect(api.saveQaCompletionReport(...scope, form(draft))).rejects.toThrow('용량 부족')
  await expect(api.completeQaCompletionReport(...scope, form(draft))).rejects.toThrow('용량 부족')
  expect((await documentState(api, 'completion')).presented.status).toBe('작성 중')
  storage.setItem = write
  const saved = await api.saveQaCompletionReport(...scope, completeInput(draft))
  expect((await documentState(api, 'completion')).presented.status).toBe('작성 중')
  const completed = await api.completeQaCompletionReport(...scope, form(saved))
  expect((await documentState(api, 'completion')).presented.status).toBe('작성 완료')
  expect(await api.beginQaCompletionReport(...scope)).toBeNull()
  expect(await api.qaCompletionReport(...scope)).toMatchObject({ readOnly: true, revision: completed.revision })
  expect(values.get(REPORT_START_STORAGE_KEY)).toBe(bytes)
  const records = JSON.parse(values.get(CAPA_STORAGE_KEY)), key = Object.keys(records)[0]
  records[key].runId = 'next-run'; values.set(CAPA_STORAGE_KEY, JSON.stringify(records))
  expect(await api.qaCompletionReport(...scope)).toMatchObject({ readOnly: true, report: completed.report })
  await expect(api.beginQaCapaReport(identity, 'next-run', capaScope[2], capaScope[3])).rejects.toThrow()
  expect(values.get(REPORT_START_STORAGE_KEY)).toBe(bytes)
}, 20000)
it('조회 실패·미완료 평가·잘못된 문서 진입은 시작 기록이나 본문을 만들지 않는다', async () => {
  const { api } = await import('./api'), request = (await api.qaSubmissions())[0], identity = capaIdentity(request)
  const before = new Map(values)
  expect(await api.qaCapaReport(identity, 'missing', 'missing', 1)).toBeNull()
  await expect(api.beginQaCapaReport(identity, 'missing', 'missing', 1)).rejects.toThrow()
  await expect(api.beginQaCompletionReport(identity, 'missing', 'missing', 1, 1)).rejects.toThrow()
  expect(values).toEqual(before)
})
