import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { capaIdentity, CAPA_STORAGE_KEY } from './qaCapa'
import { reportFieldPolicy, policyRowReview, fieldReviewScope, FIELD_REVIEW } from './reportFieldPolicy'
import { editReportRow } from './reportReview'
import { ROLE } from './role'
import { QA_REVIEW } from './reviews'
import { CAPA_REPORT_STORAGE_KEY, CAPA_REPORT_STATE, createCapaReportActions } from './qaCapaReport'
import { COMPLETION_REPORT_STORAGE_KEY, COMPLETION_REPORT_STATE, completionReportTarget } from './qaCompletionReport'

let values, storage, at
beforeEach(() => {
  vi.resetModules(); values = new Map(); at = 1000
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
  vi.spyOn(Date, 'now').mockImplementation(() => at)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })
const form = draft => ({ report: structuredClone(draft.report), revision: draft.revision })
function fill(draft) {
  const input = form(draft)
  const policy = reportFieldPolicy(draft.report, ROLE.QUALITY, 'completion', draft.source)
  for (const section of input.report.sections) for (const row of section.rows) if (policyRowReview(row, section.no, policy, fieldReviewScope(draft.report, ROLE.QUALITY, 'completion')) === FIELD_REVIEW.NEEDED) editReportRow(row, '기록과 평가 결과를 검토하였음.', true)
  return input
}
async function evaluated() {
  const { api } = await import('./api'), request = (await api.qaSubmissions())[0], identity = capaIdentity(request)
  await api.decideQaReview(identity, 'RCA 승인 검토 의견', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity); at += 12001
  await api.approveQaCapa(identity, running.runId); at += 3000
  const record = await api.qaCapaResult(identity, running.runId), scope = [identity, record.runId, record.actionResult.id]
  const evaluation = await api.qaCapaEvaluation(...scope)
  const completed = await api.completeQaCapaEvaluation(...scope, { ...evaluation, decision: 'observe', opinion: '추가 관찰을 유지하는 완료 평가 의견', opinionEdited: true })
  return { api, identity, reportScope: [...scope, completed.revision] }
}
async function completedCapa() {
  const result = await evaluated(), draft = await result.api.qaCapaReport(...result.reportScope), input = form(draft)
  input.report.sections[0].rows.find(row => row.kind !== 'record').v = '완료 CAPA에서 수정한 CA 본문'
  input.report.sections[2].rows.find(row => row.k === '평가 근거 요약').v = '완료 CAPA에서 수정한 판정 근거'
  const capa = await result.api.completeQaCapaReport(...result.reportScope, input)
  return { ...result, capa, scope: [...result.reportScope, capa.revision] }
}

it('그래프 조회는 평가 진입 전 결과 수신 시점부터 852를 반영하고 새로고침·이전 실행을 구분하며 저장하지 않는다', async () => {
  const { api } = await import('./api'), request = (await api.qaSubmissions())[0], identity = capaIdentity(request)
  await api.decideQaReview(identity, '', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity); at += 12001
  await api.approveQaCapa(identity, running.runId)
  const scope = { identity, runId: running.runId, resultId: `${running.runId}:result:1`, selectedBatch: '851' }
  const batch = data => data.products['13'].runs.flatMap(run => run.batches).find(item => item.no === 852)
  expect(batch(await api.monitoring(scope))).toMatchObject({ state: 'running', yield: null })
  at += 3000
  const before = new Map(values), after = await api.monitoring(scope)
  expect(batch(after)).toMatchObject({ state: 'done', yield: 98.3 })
  expect(values).toEqual(before)
  expect(batch(await api.monitoring({ ...scope, runId: 'previous' })).yield).toBeNull()
  expect(batch(await api.monitoring({ ...scope, identity: { ...identity, submission: 'other' } })).yield).toBeNull()
  expect(values.has('yield-qa-capa-evaluations')).toBe(false)
  expect(values.has(COMPLETION_REPORT_STORAGE_KEY)).toBe(false)
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect(batch(await restored.monitoring({ ...scope, selectedBatch: '852' }))).toMatchObject(batch(after))
  expect(values).toEqual(before)
}, 15000)

it('완료 CAPA 이전 조회·저장·완료는 차단하고 초안 조회만으로 보고서를 만들지 않는다', async () => {
  const { api, reportScope } = await evaluated(), before = new Map(values), scope = [...reportScope, 1]
  expect(await api.qaCompletionReport(...scope)).toBeNull()
  await expect(api.saveQaCompletionReport(...scope, {})).rejects.toThrow('작성 완료된 CAPA')
  await expect(api.completeQaCompletionReport(...scope, {})).rejects.toThrow('작성 완료된 CAPA')
  expect(values).toEqual(before)
  const capaDraft = await api.qaCapaReport(...reportScope)
  const savedCapa = await api.saveQaCapaReport(...reportScope, form(capaDraft))
  expect(savedCapa.status).toBe(CAPA_REPORT_STATE.DRAFT)
  expect(await api.qaCompletionReport(...scope)).toBeNull()
  const state = { ...savedCapa, processing: false, error: '' }, navigate = vi.fn()
  const actions = createCapaReportActions(state, (form, complete) => (complete ? api.completeQaCapaReport : api.saveQaCapaReport)(...reportScope, form), undefined,
    { onCompleted: saved => navigate(completionReportTarget(saved)) })
  const completing = actions.complete()
  expect(await actions.complete()).toBe(false)
  expect(await completing).toBe(true)
  expect(navigate).toHaveBeenCalledExactlyOnceWith(completionReportTarget(state))
  const original = new Map(values), draft = await api.qaCompletionReport(...reportScope, state.revision)
  expect(draft.revision).toBe(0)
  expect(values.has(COMPLETION_REPORT_STORAGE_KEY)).toBe(false)
  expect(values).toEqual(original)
}, 15000)

it('실제 완료 CAPA 본문·판정을 사용하고 임시저장·역할 전환·모듈 복원·완료 후에도 같은 문서와 연결 기록을 유지한다', async () => {
  const { api, identity, scope, capa } = await completedCapa(), before = new Map(values)
  const draft = await api.qaCompletionReport(...scope)
  expect(draft.source).toEqual(capa)
  expect(draft.report.sections[3].rows.some(row => row.v === '완료 CAPA에서 수정한 CA 본문')).toBe(true)
  expect(draft.report.sections[4].rows.some(row => row.v === '완료 CAPA에서 수정한 판정 근거')).toBe(true)
  expect(values).toEqual(before)
  const input = fill(draft); input.report.sections[4].rows.at(-1).v = '사용자가 기록한 QA 최종 의견'
  const saved = await api.saveQaCompletionReport(...scope, input)
  expect(saved.status).toBe(COMPLETION_REPORT_STATE.DRAFT)
  const { createRoleSession, ROLE } = await import('./role'), role = createRoleSession(storage)
  role.choose(ROLE.QUALITY); role.clear(); role.choose(ROLE.PROCESS); role.clear(); role.choose(ROLE.QUALITY)
  vi.resetModules()
  const { api: restored } = await import('./api')
  const reopened = await restored.qaCompletionReport(...scope)
  expect(reopened.report).toEqual(saved.report)
  const capaPage = await restored.qaCapaReport(...scope.slice(0, 4))
  expect(capaPage).toMatchObject({ report: capa.report, readOnly: true })
  const { createCompletionReportActions, qaReportProgress, completionReportButton } = await import('./qaCompletionReport')
  const { completionReportBackLink } = await import('./qaDashboard')
  const state = { ...reopened, processing: false, error: '' }, navigate = vi.fn()
  const actions = createCompletionReportActions(state, (form, complete) => (complete ? restored.completeQaCompletionReport : restored.saveQaCompletionReport)(...scope, form), undefined, undefined,
    saved => navigate(completionReportBackLink(saved).to))
  const completing = actions.complete()
  expect(await actions.complete()).toBe(false)
  expect(await completing).toBe(true)
  expect(navigate).toHaveBeenCalledExactlyOnceWith(completionReportBackLink(state).to)
  expect(structuredClone(navigate.mock.calls[0][0].state).qaCapaFocusReport).toEqual({ key: state.key, revision: state.revision })
  const completed = await restored.qaCompletionReport(...scope), bytes = values.get(COMPLETION_REPORT_STORAGE_KEY)
  expect(await restored.qaCompletionReport(...scope)).toMatchObject({ report: completed.report, readOnly: true })
  const [monitoring, detail, list] = await Promise.all([restored.qaCapa(identity), restored.qaCapa(identity), restored.qaReports()])
  for (const record of [monitoring, detail]) {
    expect(record.completionReport.key).toBe(completed.key)
    expect(record.evaluation.decision).toBe('observe')
    expect(record.status).toBe('active')
    expect(qaReportProgress(record)).toMatchObject({ completed: true, capaCompleted: true, showEvaluation: false })
    expect(completionReportButton(qaReportProgress(record))).toEqual({ label: '완료 보고서 보기', primary: false, disabled: false })
  }
  expect(list[0].documents.find(doc => doc.kind === 'completion')).toMatchObject({ id: completed.key, completed: true })
  const { dashboardStages, QA_STAGE } = await import('./qaDashboard')
  expect(dashboardStages(await restored.qaSubmission(identity), monitoring).at(-1).state).toBe(QA_STAGE.DONE)
  await restored.qaSubmission(identity); await restored.qaCapaReport(...scope.slice(0, 4))
  expect(dashboardStages(await restored.qaSubmission(identity), await restored.qaCapa(identity)).at(-1).state).toBe(QA_STAGE.DONE)
  for (const [key, value] of before) expect(values.get(key)).toBe(value)
  vi.resetModules()
  const { api: refreshed } = await import('./api'), { qaReportProgress: restoredProgress } = await import('./qaCompletionReport')
  expect(restoredProgress(await refreshed.qaCapa(identity))).toMatchObject({ completed: true, showEvaluation: false })
  values.set(CAPA_REPORT_STORAGE_KEY, '{')
  expect(await restored.qaCompletionReport(...scope)).toMatchObject({ report: completed.report, readOnly: true })
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe(bytes)
}, 15000)

it('저장 실패는 본문·원본을 보존하고 다른 사건·버전과 동시 저장·중복 완료를 거부한다', async () => {
  const { api, identity, scope } = await completedCapa(), draft = await api.qaCompletionReport(...scope), input = fill(draft)
  const original = new Map(values), write = storage.setItem
  storage.setItem = (key, value) => { if (key === COMPLETION_REPORT_STORAGE_KEY) throw new Error('용량 부족'); write(key, value) }
  await expect(api.saveQaCompletionReport(...scope, input)).rejects.toThrow('용량 부족')
  await expect(api.completeQaCompletionReport(...scope, input)).rejects.toThrow('용량 부족')
  expect(values).toEqual(original)
  storage.setItem = write
  for (const wrong of [[{ ...identity, batch: 850 }, ...scope.slice(1)], [{ ...identity, submission: 'other' }, ...scope.slice(1)],
    [identity, 'other-run', ...scope.slice(2)], [identity, scope[1], 'other-result', ...scope.slice(3)], [identity, scope[1], scope[2], 5, scope[4]], [...scope.slice(0, 4), 99]]) {
    expect(await api.qaCompletionReport(...wrong)).toBeNull()
    await expect(api.saveQaCompletionReport(...wrong, input)).rejects.toThrow()
  }
  const results = await Promise.allSettled([api.saveQaCompletionReport(...scope, input), api.saveQaCompletionReport(...scope, input)])
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  const saved = results.find(result => result.status === 'fulfilled').value
  const completed = await api.completeQaCompletionReport(...scope, form(saved)), bytes = values.get(COMPLETION_REPORT_STORAGE_KEY)
  await expect(api.completeQaCompletionReport(...scope, form(completed))).rejects.toThrow('이미 작성 완료')
  await expect(api.saveQaCompletionReport(...scope, form(completed))).rejects.toThrow('이미 작성 완료')
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe(bytes)
  for (const [key, value] of original) expect(values.get(key)).toBe(value)
  expect(values.get(CAPA_STORAGE_KEY)).toBe(original.get(CAPA_STORAGE_KEY))
  values.set(COMPLETION_REPORT_STORAGE_KEY, '{')
  await expect(api.qaCompletionReport(...scope)).rejects.toThrow()
  expect((await api.qaCapa(identity)).completionReportError).toBeTruthy()
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe('{')
}, 20000)

it('완료보고서 real 모드는 새 서버 계약을 만들지 않고 미연동 오류를 반환한다', async () => {
  vi.stubEnv('VITE_API_REAL', 'qaCompletionReport,saveQaCompletionReport,completeQaCompletionReport')
  const { api } = await import('./api')
  for (const name of ['qaCompletionReport', 'saveQaCompletionReport', 'completeQaCompletionReport']) await expect(api[name]()).rejects.toThrow()
  expect(values.size).toBe(0)
})
