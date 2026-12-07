import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { computed } from 'vue'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { CAPA_STATE, capaIdentity } from './qaCapa'
import { capaApprovalButton } from './qaCapaView'
import { capaEvaluationTarget } from './qaCapaResult'
import { capaEvaluations, createCapaEvaluationState, createCapaEvaluationStore, isCapaEvaluationCompleted, EVALUATION_STATE, EVALUATION_STORAGE_KEY } from './qaCapaEvaluation'
import { canWriteCapaReport, completedReportSource } from './qaCapaReport'
import { QA_REVIEW } from './reviews'

const record = () => {
  const request = qaSubmissions[0]
  const result = { identity: capaIdentity(request), runId: 'completion-run-851', attempt: 1, status: CAPA_STATE.ACTIVE, plan: structuredClone(planForRequest(request)),
    decision: { status: QA_REVIEW.APPROVED }, source: { report: request.report, review: { status: QA_REVIEW.APPROVED } } }
  return { ...result, actionResult: prepareCapaResult(result).result }
}
function setup() {
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  const source = record(), form = { ...capaEvaluationDraft(source), decision: null, opinionEdited: true, revision: 0 }
  return { source, form, values, storage, store: createCapaEvaluationStore(storage) }
}
beforeEach(() => capaEvaluations.reset())
afterEach(() => capaEvaluations.reset())

describe('평가 완료의 공통 CAPA 버튼 상태', () => {
  it.each(['effective', 'insufficient', 'observe'])('%s 판정의 임시저장은 활성 평가를 유지하고 완료 저장 성공만 세 화면을 즉시 갱신한다', decision => {
    const { source, form, store } = setup(), before = JSON.stringify(source)
    expect(capaApprovalButton({ record: { ...source, actionResult: null } })).toEqual({ visible: true, label: '조치 중', primary: false, disabled: true })
    const monitoring = computed(() => capaApprovalButton({ record: source })), detail = computed(() => capaApprovalButton({ record: source }))
    const evaluation = computed(() => isCapaEvaluationCompleted(source))
    const reportEntry = computed(() => canWriteCapaReport(completedReportSource(source)))
    const draft = store.save(source, { ...form, decision })
    capaEvaluations.receive(source, draft)
    expect(monitoring.value).toEqual({ visible: true, label: '유효성 평가', primary: true, disabled: false })
    expect(detail.value).toEqual(monitoring.value)
    expect(evaluation.value).toBe(false)
    expect(reportEntry.value).toBe(false)
    const completed = store.complete(source, draft)
    capaEvaluations.receive(source, completed)
    expect(monitoring.value).toEqual({ visible: false, label: '', primary: false, disabled: true })
    expect(detail.value).toEqual(monitoring.value)
    expect(evaluation.value).toBe(true)
    expect(reportEntry.value).toBe(true)
    expect(JSON.stringify(source)).toBe(before)
    expect(capaEvaluationTarget(source).path).toContain('/evaluation/' + source.runId)
    expect(store.get(source).status).toBe(EVALUATION_STATE.COMPLETED)
  })

  it('완료보다 먼저 시작된 조회가 늦게 오거나 빈 응답이 와도 공통 완료를 되돌리지 않는다', async () => {
    const { source, form, store } = setup(), draft = store.save(source, form)
    capaEvaluations.receive(source, draft)
    let resolve
    const pending = new Promise(done => { resolve = done }).then(saved => capaEvaluations.receive(source, saved))
    const completed = store.complete(source, { ...draft, decision: 'observe' })
    capaEvaluations.receive(source, completed)
    resolve(draft)
    expect((await pending).status).toBe(EVALUATION_STATE.COMPLETED)
    capaEvaluations.receive(source, null)
    capaEvaluations.receive(source, { ...draft, revision: completed.revision + 1 })
    const lateRecord = { ...source, evaluation: draft }
    expect(capaApprovalButton({ record: lateRecord })).toMatchObject({ visible: false, disabled: true, primary: false })
    expect(canWriteCapaReport(completedReportSource(lateRecord))).toBe(true)
    expect(isCapaEvaluationCompleted(lateRecord)).toBe(true)
  })

  it('저장 실패는 완료를 반영하지 않으며 재시도 성공과 새 모듈 조회에서만 완료를 복원한다', () => {
    const { source, form, store, storage, values } = setup(), write = storage.setItem
    storage.setItem = () => { throw new Error('저장 실패') }
    expect(() => store.complete(source, { ...form, decision: 'effective' })).toThrow('저장 실패')
    expect(capaApprovalButton({ record: source })).toMatchObject({ label: '유효성 평가', disabled: false })
    expect(canWriteCapaReport(completedReportSource(source))).toBe(false)
    expect(values.has(EVALUATION_STORAGE_KEY)).toBe(false)
    storage.setItem = write
    const completed = store.complete(source, { ...form, decision: 'effective' })
    capaEvaluations.receive(source, completed)
    const freshState = createCapaEvaluationState(), restored = createCapaEvaluationStore(storage).get(source)
    freshState.receive(source, restored)
    expect(isCapaEvaluationCompleted(source, freshState)).toBe(true)
    expect(capaApprovalButton({ record: { ...source, evaluation: restored } })).toMatchObject({ visible: false, disabled: true })
    expect(canWriteCapaReport({ ...source, evaluation: restored })).toBe(true)
    const returned = capaEvaluations.get(source)
    returned.status = EVALUATION_STATE.DRAFT
    expect(isCapaEvaluationCompleted(source)).toBe(true)
  })

  it('다른 사건·제출·계획 버전·실행 결과는 완료 상태를 공유하지 않는다', () => {
    const { source, form, store } = setup()
    const completed = store.complete(source, { ...form, decision: 'insufficient' })
    capaEvaluations.receive(source, completed)
    const others = ['code', 'batch', 'docNo', 'submission'].map(key => {
      const value = record(); value.identity[key] = 'other'; value.actionResult.identity[key] = 'other'; return value
    })
    for (const change of [
      r => { r.runId = 'other'; r.actionResult.runId = 'other' },
      r => { r.attempt++; r.actionResult.attempt++ },
      r => { r.actionResult.id = 'other-result' },
      r => { r.plan.steps.push('다른 계획'); r.actionResult.planSignature = JSON.stringify(r.plan) },
    ]) { const value = record(); change(value); others.push(value) }
    for (const value of others) {
      expect(isCapaEvaluationCompleted(value)).toBe(false)
      expect(capaApprovalButton({ record: value })).toMatchObject({ label: '유효성 평가', primary: true, disabled: false })
    }
    expect(isCapaEvaluationCompleted(source)).toBe(true)
  })
})
