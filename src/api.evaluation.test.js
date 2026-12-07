import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CAPA_STATE, CAPA_STORAGE_KEY, capaIdentity } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STORAGE_KEY, EVALUATION_STATE } from './qaCapaEvaluation'

let values, storage, at
beforeEach(() => {
  vi.resetModules()
  values = new Map()
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
  at = 1000
  vi.spyOn(Date, 'now').mockImplementation(() => at)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
async function arrive() {
  const { api } = await import('./api')
  const request = (await api.qaSubmissions())[0], identity = capaIdentity(request)
  await api.decideQaReview(identity, '', QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity)
  at += 12001
  await api.approveQaCapa(identity, running.runId)
  at += 3000
  const record = await api.qaCapaResult(identity, running.runId)
  return { api, record, scope: [identity, record.runId, record.actionResult.id] }
}

it('평가 API는 임시저장·새 모듈 복원·의견 보존을 처리하고 실제 RCA·계획·실행을 바꾸지 않는다', async () => {
  const { api, record, scope } = await arrive(), before = new Map(values)
  const initial = await api.qaCapaEvaluation(...scope)
  expect(initial).toMatchObject({ status: EVALUATION_STATE.DRAFT, decision: 'effective', revision: 0 })
  expect(values).toEqual(before)
  const input = { ...initial, opinion: '사용자 작성 문서 합성 비교 결과를 포함한 의견', opinionEdited: true, decision: 'observe' }
  await api.saveQaCapaEvaluation(...scope, input)
  vi.resetModules()
  const { api: restored } = await import('./api')
  const saved = await restored.qaCapaEvaluation(...scope)
  expect(saved).toMatchObject({ opinion: input.opinion, opinionEdited: true, decision: 'observe', status: EVALUATION_STATE.DRAFT, revision: 1 })
  const { capaApprovalButton } = await import('./qaCapaView')
  expect(capaApprovalButton({ record: await restored.qaCapa(scope[0]) })).toMatchObject({ label: '유효성 평가', primary: true, disabled: false })
  const savedBytes = values.get(EVALUATION_STORAGE_KEY)
  const draft = await restored.generateQaCapaEvaluation(...scope)
  expect(draft.summary).toContain('Batch 852')
  expect(values.get(EVALUATION_STORAGE_KEY)).toBe(savedBytes)
  let selected = saved
  for (const decision of [null, 'insufficient', 'effective']) {
    selected = await restored.saveQaCapaEvaluation(...scope, { ...selected, decision })
    const storedBytes = values.get(EVALUATION_STORAGE_KEY)
    expect((await restored.qaCapaEvaluation(...scope)).decision).toBe(decision)
    await restored.generateQaCapaEvaluation(...scope)
    expect((await restored.qaCapaEvaluation(...scope)).decision).toBe(decision)
    expect(values.get(EVALUATION_STORAGE_KEY)).toBe(storedBytes)
  }
  expect((await restored.qaCapaResult(scope[0], scope[1])).source).toEqual(record.source)
  for (const [key, value] of before) expect(values.get(key)).toBe(value)
}, 15000)

it('완료 검증·실패·재시도·중복 차단을 저장소에서 처리하고 일탈 종결은 실행하지 않는다', async () => {
  const { api, scope } = await arrive(), initial = await api.qaCapaEvaluation(...scope)
  await expect(api.completeQaCapaEvaluation(...scope, { ...initial, decision: null })).rejects.toThrow('판정')
  expect(values.has(EVALUATION_STORAGE_KEY)).toBe(false)
  const { capaApprovalButton } = await import('./qaCapaView')
  const { canWriteCapaReport, completedReportSource } = await import('./qaCapaReport')
  const [monitoring, detail] = await Promise.all([api.qaCapa(scope[0]), api.qaCapa(scope[0])])
  const input = { ...initial, decision: 'effective', opinion: '검토한 의견', opinionEdited: true }, before = new Map(values), write = storage.setItem
  storage.setItem = (key, value) => { if (key === EVALUATION_STORAGE_KEY) throw new Error('용량 부족'); write(key, value) }
  await expect(api.completeQaCapaEvaluation(...scope, input)).rejects.toThrow('용량 부족')
  for (const record of [monitoring, detail]) expect(capaApprovalButton({ record })).toMatchObject({ label: '유효성 평가', primary: true, disabled: false })
  expect(values).toEqual(before)
  storage.setItem = write
  const completed = await api.completeQaCapaEvaluation(...scope, input)
  expect(completed.status).toBe(EVALUATION_STATE.COMPLETED)
  for (const record of [monitoring, detail]) {
    expect(capaApprovalButton({ record })).toEqual({ visible: false, label: '', primary: false, disabled: true })
    expect(canWriteCapaReport(completedReportSource(record))).toBe(true)
  }
  await expect(api.completeQaCapaEvaluation(...scope, completed)).rejects.toThrow('이미 완료')
  await expect(api.saveQaCapaEvaluation(...scope, completed)).rejects.toThrow('이미 완료')
  await expect(api.generateQaCapaEvaluation(...scope)).rejects.toThrow('이미 완료')
  vi.resetModules()
  const { api: restored } = await import('./api')
  expect(await restored.qaCapaEvaluation(...scope)).toEqual(completed)
  const { capaApprovalButton: restoredButton } = await import('./qaCapaView')
  for (const record of await Promise.all([restored.qaCapa(scope[0]), restored.qaCapaResult(scope[0], scope[1])])) {
    expect(record.evaluation).toEqual(completed)
    expect(restoredButton({ record })).toEqual({ visible: false, label: '', primary: false, disabled: true })
    expect(canWriteCapaReport(record)).toBe(true)
  }
  expect((await restored.qaCapa(scope[0])).status).toBe(CAPA_STATE.ACTIVE)
  expect(values.get(CAPA_STORAGE_KEY)).toBe(before.get(CAPA_STORAGE_KEY))
  const { dashboardStages, QA_STAGE } = await import('./qaDashboard')
  expect(dashboardStages(await restored.qaSubmission(scope[0]), await restored.qaCapa(scope[0])).at(-1).state).toBe(QA_STAGE.WAIT)
}, 15000)

it('다른 제출·실행·결과의 평가 읽기·저장·초안 생성을 거부하며 기존 저장 바이트를 보존한다', async () => {
  const { api, scope } = await arrive(), form = await api.qaCapaEvaluation(...scope), before = new Map(values)
  for (const wrong of [[{ ...scope[0], submission: 'other' }, scope[1], scope[2]], [scope[0], 'old-run', scope[2]], [scope[0], scope[1], 'other-result']]) {
    await expect(api.qaCapaEvaluation(...wrong)).rejects.toThrow()
    await expect(api.saveQaCapaEvaluation(...wrong, form)).rejects.toThrow()
    await expect(api.generateQaCapaEvaluation(...wrong)).rejects.toThrow()
  }
  expect(values).toEqual(before)
}, 15000)
