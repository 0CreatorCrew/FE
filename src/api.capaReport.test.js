import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { capaIdentity, CAPA_STORAGE_KEY } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { CAPA_REPORT_STORAGE_KEY, CAPA_REPORT_STATE } from './qaCapaReport'
import { EVALUATION_STORAGE_KEY } from './qaCapaEvaluation'

let values, storage, at
beforeEach(() => {
  vi.resetModules(); values = new Map(); at = 1000
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
  vi.spyOn(Date, 'now').mockImplementation(() => at)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
async function evaluated() {
  const { api } = await import('./api'), request = (await api.qaSubmissions())[0], identity = capaIdentity(request)
  await api.decideQaReview(identity, 'RCA 승인 의견', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity); at += 12001
  await api.approveQaCapa(identity, running.runId); at += 3000
  const record = await api.qaCapaResult(identity, running.runId), scope = [identity, record.runId, record.actionResult.id]
  const evaluation = await api.qaCapaEvaluation(...scope)
  return { api, identity, scope, evaluation }
}
const form = draft => ({ report: structuredClone(draft.report), revision: draft.revision })
const opinion = report => report.sections[2].rows.find(row => row.k === '평가 근거 요약')

it('미완료 평가에서는 생성하지 않고 완료 평가 조회도 저장하지 않는다. 임시저장·완료본은 역할 전환과 모듈 복원 후 같은 본문을 연다', async () => {
  const { api, identity, scope, evaluation } = await evaluated()
  const reportScope = [...scope, 1], before = new Map(values)
  expect(await api.qaCapaReport(...reportScope)).toBeNull()
  expect(values).toEqual(before)
  const { createEvaluationActions } = await import('./qaCapaEvaluation'), { capaReportTarget } = await import('./qaCapaReport')
  const record = await api.qaCapaResult(identity, scope[1]), navigate = vi.fn()
  const complete = vi.fn(form => api.completeQaCapaEvaluation(...scope, form))
  const state = { ...evaluation, decision: 'insufficient', opinion: '평가가 미흡하다는 저장 의견', opinionEdited: true, error: '', processing: false, generating: false }
  let completed
  const actions = createEvaluationActions(state, form => api.saveQaCapaEvaluation(...scope, form), complete, vi.fn(), undefined, {
    onCompleted: saved => { completed = saved; navigate(capaReportTarget({ ...record, evaluation: saved })) },
  })
  const completing = actions.complete()
  expect(await actions.complete()).toBe(false)
  expect(await completing).toBe(true)
  expect(complete).toHaveBeenCalledTimes(1)
  expect(navigate).toHaveBeenCalledExactlyOnceWith(capaReportTarget({ ...record, evaluation: completed }))
  expect(navigate.mock.calls[0][0].path).toContain(`/${identity.submission}/report/${encodeURIComponent(scope[1])}/${encodeURIComponent(scope[2])}/${completed.revision}`)
  expect(values.has(CAPA_REPORT_STORAGE_KEY)).toBe(false)
  const original = new Map(values), draft = await api.qaCapaReport(...reportScope)
  expect(draft.source.evaluation).toEqual(completed)
  expect(draft.revision).toBe(0)
  expect(values).toEqual(original)
  const input = form(draft); opinion(input.report).v = '보고서에서 별도로 수정한 내용'
  const saved = await api.saveQaCapaReport(...reportScope, input)
  expect(saved.status).toBe(CAPA_REPORT_STATE.DRAFT)
  const { createRoleSession, ROLE } = await import('./role'), role = createRoleSession(storage)
  role.choose(ROLE.QUALITY); role.clear(); role.choose(ROLE.PROCESS); role.clear(); role.choose(ROLE.QUALITY)
  vi.resetModules()
  const { api: restored } = await import('./api')
  const reopened = await restored.qaCapaReport(...reportScope)
  expect(reopened.report).toEqual(saved.report)
  const reportBytes = values.get(CAPA_REPORT_STORAGE_KEY)
  expect((await restored.qaCapaReport(...reportScope)).report).toEqual(saved.report)
  expect(values.get(CAPA_REPORT_STORAGE_KEY)).toBe(reportBytes)
  const finished = await restored.completeQaCapaReport(...reportScope, form(reopened))
  expect(finished.status).toBe(CAPA_REPORT_STATE.COMPLETED)
  const [monitoring, detail, report, list] = await Promise.all([restored.qaCapa(identity), restored.qaCapa(identity), restored.qaCapaReport(...reportScope), restored.qaReports()])
  for (const record of [monitoring, detail]) expect(record.capaReport.key).toBe(finished.key)
  expect(report).toMatchObject({ readOnly: true, report: finished.report })
  expect(list[0].documents.find(document => document.current)).toMatchObject({ id: finished.key, completed: true })
  expect(values.get(EVALUATION_STORAGE_KEY)).toBe(original.get(EVALUATION_STORAGE_KEY))
  expect(values.get(CAPA_STORAGE_KEY)).toBe(original.get(CAPA_STORAGE_KEY))
  for (const [key, value] of original) expect(values.get(key)).toBe(value)
  expect((await restored.qaCapa(identity)).status).toBe('active')
}, 15000)

it('보고서 저장 실패·중복 완료·다른 사건과 결과·평가 버전을 거부하고 이전 완료본을 소급 변경하지 않는다', async () => {
  const { api, identity, scope, evaluation } = await evaluated()
  await api.completeQaCapaEvaluation(...scope, { ...evaluation, decision: 'observe' })
  const reportScope = [...scope, 1], draft = await api.qaCapaReport(...reportScope), input = form(draft)
  const before = new Map(values), write = storage.setItem
  storage.setItem = (key, value) => { if (key === CAPA_REPORT_STORAGE_KEY) throw new Error('용량 부족'); write(key, value) }
  await expect(api.completeQaCapaReport(...reportScope, input)).rejects.toThrow('용량 부족')
  expect(values).toEqual(before)
  storage.setItem = write
  const saved = await api.completeQaCapaReport(...reportScope, input), bytes = values.get(CAPA_REPORT_STORAGE_KEY)
  await expect(api.completeQaCapaReport(...reportScope, form(saved))).rejects.toThrow('이미 작성 완료')
  for (const wrong of [[{ ...identity, batch: 790 }, ...reportScope.slice(1)], [identity, 'old', ...reportScope.slice(2)], [identity, scope[1], 'other-result', 1], [...scope, 2]]) {
    expect(await api.qaCapaReport(...wrong)).toBeNull()
    await expect(api.saveQaCapaReport(...wrong, form(saved))).rejects.toThrow()
  }
  expect(values.get(CAPA_REPORT_STORAGE_KEY)).toBe(bytes)
  values.set(CAPA_REPORT_STORAGE_KEY, '{')
  expect((await api.qaCapa(identity)).status).toBe('active')
  await expect(api.qaCapaReport(...reportScope)).rejects.toThrow()
  expect(values.get(CAPA_REPORT_STORAGE_KEY)).toBe('{')
  values.set(CAPA_REPORT_STORAGE_KEY, bytes)
  const records = JSON.parse(values.get(CAPA_STORAGE_KEY)), key = Object.keys(records)[0]
  records[key].runId = 'next-run'
  values.set(CAPA_STORAGE_KEY, JSON.stringify(records))
  expect(await api.qaCapaReport(...reportScope)).toMatchObject({ readOnly: true, report: saved.report })
}, 15000)

it('PDF 구 초안은 조회 중 저장하지 않고 사용자 수정을 보존한 전체 양식으로 저장·재열람한다', async () => {
  const { api, scope, evaluation } = await evaluated()
  await api.completeQaCapaEvaluation(...scope, { ...evaluation, decision: 'insufficient', opinion: '현재 평가 의견', opinionEdited: true })
  const reportScope = [...scope, 1], fresh = await api.qaCapaReport(...reportScope)
  const { legacyCapaReportDraft } = await import('./data/qaCapaReport')
  const { createCapaReportStore } = await import('./qaCapaReport')
  const old = { ...fresh, report: legacyCapaReportDraft(fresh.source) }
  const edited = form(old)
  opinion(edited.report).v = '이전 초안의 사용자 최종 근거'
  edited.report.sections[0].rows.find(row => row.k === 'R1 CA 조치 계획').v = '이전 초안의 사용자 CA 본문'
  const saved = createCapaReportStore(storage, () => at).save(old, edited), before = new Map(values)
  const opened = await api.qaCapaReport(...reportScope)
  expect(opened.report.capaFormVersion).toBe('capa-pdf-full-v1')
  expect(opened.report.sections[0].rows.slice(0, 4).map(row => row.k)).toEqual(['CAPA 번호', '계획 버전', '제품', '사건 배치'])
  expect(opinion(opened.report).v).toBe('이전 초안의 사용자 최종 근거')
  expect(opened.report.sections[0].rows.find(row => row.k === 'R1 CA 조치 계획').v).toBe('이전 초안의 사용자 CA 본문')
  expect(opened.revision).toBe(saved.revision)
  expect(values).toEqual(before)
  const persisted = await api.saveQaCapaReport(...reportScope, form(opened))
  expect((await api.qaCapaReport(...reportScope)).report).toEqual(persisted.report)
  const completed = await api.completeQaCapaReport(...reportScope, form(persisted)), completeBytes = values.get(CAPA_REPORT_STORAGE_KEY)
  expect(await api.qaCapaReport(...reportScope)).toMatchObject({ readOnly: true, report: completed.report, status: CAPA_REPORT_STATE.COMPLETED })
  expect(values.get(CAPA_REPORT_STORAGE_KEY)).toBe(completeBytes)
  for (const [key, value] of before) if (key !== CAPA_REPORT_STORAGE_KEY) expect(values.get(key)).toBe(value)
}, 15000)
