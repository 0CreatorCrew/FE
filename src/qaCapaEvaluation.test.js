import { describe, expect, it, vi } from 'vitest'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { CAPA_STATE, capaIdentity } from './qaCapa'
import { EVALUATION_STATE, EVALUATION_STORAGE_KEY, createCapaEvaluationStore, createEvaluationActions, applyEvaluationDraft } from './qaCapaEvaluation'

const record = () => {
  const request = qaSubmissions[0]
  const result = { identity: capaIdentity(request), runId: 'run-851', attempt: 1, status: CAPA_STATE.ACTIVE, plan: structuredClone(planForRequest(request)) }
  return { ...result, actionResult: prepareCapaResult(result).result }
}
const form = () => ({ ...capaEvaluationDraft(record()), opinionEdited: false, decision: null, revision: 0, status: EVALUATION_STATE.DRAFT })
function setup() {
  const values = new Map([['yield-qa-reviews', '기존 RCA 승인'], ['yield-qa-capa', '기존 CAPA 계획']])
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  return { storage, values, store: createCapaEvaluationStore(storage) }
}
function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const state = () => ({ ...form(), error: '', processing: false, generating: false })

describe('사건·실행별 유효성 평가 보관', () => {
  it('임시저장은 완료하지 않고 재생성한 저장소에서 의견·판정을 복원하며 원래 본문을 보존한다', () => {
    const { store, storage, values } = setup(), source = record(), before = JSON.stringify(source)
    expect(store.get(source)).toBeNull()
    const input = { ...form(), opinion: '사례 1 문서 합성 비교 결과 문구도 사용자가 작성하면 보존', opinionEdited: true, decision: 'observe' }
    const saved = store.save(source, input)
    expect(saved).toMatchObject({ status: EVALUATION_STATE.DRAFT, opinion: input.opinion, decision: 'observe', revision: 1 })
    expect(createCapaEvaluationStore(storage).get(source)).toEqual(saved)
    expect(values.get('yield-qa-reviews')).toBe('기존 RCA 승인')
    expect(values.get('yield-qa-capa')).toBe('기존 CAPA 계획')
    expect(JSON.stringify(source)).toBe(before)
    saved.opinion = '반환 객체 변경'
    expect(store.get(source).opinion).toBe(input.opinion)
  })

  it('완료는 판정·의견을 검증하고 저장 성공 후에만 완료하며 완료 건의 재제출·수정을 거부한다', () => {
    const { store, values } = setup(), source = record(), input = form(), before = new Map(values)
    expect(() => store.complete(source, input)).toThrow('판정')
    expect(() => store.complete(source, { ...input, decision: 'effective', opinion: ' ' })).toThrow('의견')
    expect(values).toEqual(before)
    const completed = store.complete(source, { ...input, decision: 'effective' })
    expect(completed.status).toBe(EVALUATION_STATE.COMPLETED)
    const bytes = values.get(EVALUATION_STORAGE_KEY)
    expect(() => store.complete(source, completed)).toThrow('이미 완료')
    expect(() => store.save(source, completed)).toThrow('이미 완료')
    expect(store.get(source)).toEqual(completed)
    expect(values.get(EVALUATION_STORAGE_KEY)).toBe(bytes)
    expect(source.status).toBe(CAPA_STATE.ACTIVE)
  })

  it('제품·배치·문서·제출·실행·결과·실행 버전이 다르면 작성 내용을 공유하지 않는다', () => {
    const { store } = setup(), source = record()
    store.save(source, form())
    const variants = ['code', 'batch', 'docNo', 'submission'].map(key => {
      const other = record(); other.identity[key] = 'other'; other.actionResult.identity[key] = 'other'; return other
    })
    for (const change of [
      r => { r.runId = 'other'; r.actionResult.runId = 'other' },
      r => { r.actionResult.id = 'other-result' },
      r => { r.attempt++; r.actionResult.attempt++ },
    ]) { const other = record(); change(other); variants.push(other) }
    for (const other of variants) expect(store.get(other)).toBeNull()
    const changedPlan = record()
    changedPlan.plan.steps.push('새 버전')
    changedPlan.actionResult.planSignature = JSON.stringify(changedPlan.plan)
    expect(() => store.get(changedPlan)).toThrow('계획이 변경')
  })

  it('저장 실패·오래된 작성 버전·손상된 저장소는 원래 값을 덮거나 초기화하지 않는다', () => {
    const { store, storage, values } = setup(), source = record(), input = form()
    const saved = store.save(source, input), before = new Map(values), write = storage.setItem
    expect(() => store.save(source, input)).toThrow('변경됐습니다')
    storage.setItem = () => { throw new Error('저장 실패') }
    expect(() => store.complete(source, { ...saved, decision: 'observe' })).toThrow('저장 실패')
    expect(values).toEqual(before)
    storage.setItem = write
    values.set(EVALUATION_STORAGE_KEY, '{')
    expect(() => store.get(source)).toThrow()
    expect(values.get(EVALUATION_STORAGE_KEY)).toBe('{')
    expect(() => store.get({ ...source, actionResult: null })).toThrow('도착한 후')
  })
})

describe('평가 저장·재생성 요청 처리', () => {
  it('완료 검증 실패는 요청을 보내지 않고 중복 저장·완료 클릭을 차단한다', async () => {
    const current = state(), pending = deferred(), save = vi.fn(() => pending.promise), complete = vi.fn()
    const onCompleted = vi.fn(), actions = createEvaluationActions(current, save, complete, vi.fn(), undefined, { onCompleted })
    expect(await actions.complete()).toBe(false)
    expect(complete).not.toHaveBeenCalled()
    const saving = actions.save()
    expect(current.processing).toBe(true)
    expect(await actions.save()).toBe(false)
    expect(await actions.complete()).toBe(false)
    pending.resolve({ revision: 1, status: EVALUATION_STATE.DRAFT })
    expect(await saving).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
    expect(current.status).toBe(EVALUATION_STATE.DRAFT)
    expect(onCompleted).not.toHaveBeenCalled()
  })

  it('완료 저장 실패 시 입력·판정을 보존하고 같은 입력으로 재시도한다', async () => {
    const current = { ...state(), opinion: '사용자가 쓴 의견', opinionEdited: true, decision: 'observe' }
    const complete = vi.fn().mockRejectedValueOnce(new Error('용량 부족')).mockResolvedValueOnce({ revision: 1, status: EVALUATION_STATE.COMPLETED })
    const onCompleted = vi.fn(), actions = createEvaluationActions(current, vi.fn(), complete, vi.fn(), undefined, { onCompleted })
    expect(await actions.complete()).toBe(false)
    expect(current).toMatchObject({ status: EVALUATION_STATE.DRAFT, opinion: '사용자가 쓴 의견', decision: 'observe', error: '용량 부족' })
    expect(onCompleted).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(true)
    expect(current.status).toBe(EVALUATION_STATE.COMPLETED)
    expect(await actions.complete()).toBe(false)
    expect(await actions.regenerate()).toBe(false)
    expect(complete).toHaveBeenCalledTimes(2)
    expect(onCompleted).toHaveBeenCalledExactlyOnceWith({ revision: 1, status: EVALUATION_STATE.COMPLETED })
  })

  it('완료 평가 재열람과 단순 상태 복원은 저장·완료 후 이동 콜백을 실행하지 않는다', async () => {
    const current = { ...state(), status: EVALUATION_STATE.COMPLETED, decision: 'observe', revision: 1 }
    const onCompleted = vi.fn(), complete = vi.fn()
    const actions = createEvaluationActions(current, vi.fn(), complete, vi.fn(), undefined, { onCompleted })
    expect(onCompleted).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(false)
    expect(await actions.save()).toBe(false)
    expect(complete).not.toHaveBeenCalled()
    expect(onCompleted).not.toHaveBeenCalled()
  })

  it.each([['사건 전환', false], ['사건 전환', true], ['화면 해제', false], ['화면 해제', true]])('%s 이후의 늦은 응답(실패: %s)은 이동·알림·입력을 변경하지 않는다', async (change, fail) => {
    const current = { ...state(), opinion: '저장 대기 중 의견', decision: 'insufficient' }, pending = deferred()
    const expectedPath = '/qa/capa/13/851/rca/submission/evaluation/run-851'
    let path = expectedPath
    const onCompleted = vi.fn(), notify = vi.fn(), complete = vi.fn(() => pending.promise)
    const actions = createEvaluationActions(current, vi.fn(), complete, vi.fn(), notify, { onCompleted, isCurrent: () => path === expectedPath })
    const saving = actions.complete()
    if (change === '사건 전환') path = '/qa/capa/13/790/other/other/evaluation/run-790'
    else actions.dispose()
    if (fail) pending.reject(new Error('이전 실행 저장 실패'))
    else pending.resolve({ status: EVALUATION_STATE.COMPLETED, revision: 1 })
    expect(await saving).toBe(false)
    expect(current).toMatchObject({ status: EVALUATION_STATE.DRAFT, opinion: '저장 대기 중 의견', decision: 'insufficient', error: '' })
    expect(onCompleted).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(false)
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it('재생성 중의 사용자 수정·판정과 복원된 의견을 덮지 않고 자동으로 완료하지 않는다', async () => {
    const current = state(), pending = deferred(), generate = vi.fn(() => pending.promise)
    const actions = createEvaluationActions(current, vi.fn(), vi.fn(), generate)
    const generating = actions.regenerate()
    current.opinion = ''; current.opinionEdited = true; current.decision = 'insufficient'
    expect(await actions.regenerate()).toBe(false)
    pending.resolve({ summary: '같은 사건의 최신 요약', opinion: '새로운 AI 의견' })
    expect(await generating).toBe(true)
    expect(current).toMatchObject({ summary: '같은 사건의 최신 요약', opinion: '', opinionEdited: true, decision: 'insufficient', status: EVALUATION_STATE.DRAFT })
    applyEvaluationDraft(current, { summary: '다음 요약', opinion: '의견 교체 시도' })
    expect(current.opinion).toBe('')
  })

  it('수정 전 의견만 새 초안으로 채우며 초안은 현재 결과의 숫자만 사용하고 판정을 선택하지 않는다', () => {
    const source = record(), before = JSON.stringify(source), draft = capaEvaluationDraft(source), current = state()
    current.decision = null
    applyEvaluationDraft(current, draft)
    expect(current.summary).toContain('Batch 851')
    expect(current.summary).toContain('Batch 852')
    expect(current.summary).toContain('4.5 %p')
    expect(current.summary).toContain('230 N')
    expect(current.summary).not.toContain('228 N')
    expect(current.decision).toBeNull()
    expect(JSON.stringify(source)).toBe(before)
  })
})
