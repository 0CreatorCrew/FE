import { reviewKey } from './reviews'
import { hasCapaResult } from './qaCapaResult'
import { shallowReactive } from 'vue'

export const EVALUATION_STATE = { DRAFT: 'draft', COMPLETED: 'completed' }
export const EVALUATION_DECISION = [
  { value: 'effective', label: '효과적' }, { value: 'insufficient', label: '미흡' }, { value: 'observe', label: '추가 관찰' },
]
export const EVALUATION_STORAGE_KEY = 'yield-qa-capa-evaluations'
export const evaluationKey = record => JSON.stringify([...JSON.parse(reviewKey(record.identity)), record.runId, record.attempt, record.actionResult.id])
const copy = value => JSON.parse(JSON.stringify(value))
const validDecision = value => value === null || EVALUATION_DECISION.some(item => item.value === value)
const validForm = value => typeof value?.summary === 'string' && typeof value?.opinion === 'string' && typeof value?.opinionEdited === 'boolean' && validDecision(value.decision)

// 저장 성공과 조회 결과가 같은 실행별 상태를 갱신한다. 완료는 늦은 초안 응답으로 되돌리지 않는다.
export function createCapaEvaluationState() {
  const records = shallowReactive({})
  function get(record) {
    if (!hasCapaResult(record)) return null
    const saved = records[evaluationKey(record)]
    return saved?.planSignature === JSON.stringify(record.plan) ? copy(saved) : null
  }
  function receive(record, saved) {
    const current = get(record)
    if (!hasCapaResult(record) || !saved || saved.planSignature !== JSON.stringify(record.plan)) return current
    if (current?.status === EVALUATION_STATE.COMPLETED || (current?.revision ?? -1) >= saved.revision) return current
    records[evaluationKey(record)] = copy(saved)
    return get(record)
  }
  return { get, receive, reset: () => Object.keys(records).forEach(key => delete records[key]) }
}

export const capaEvaluations = createCapaEvaluationState()
export function isCapaEvaluationCompleted(record, shared = capaEvaluations) {
  if (!hasCapaResult(record)) return false
  const saved = shared.get(record) ?? record.evaluation
  return saved?.planSignature === JSON.stringify(record.plan) && saved.status === EVALUATION_STATE.COMPLETED
}

export function validateEvaluation(form, complete = false) {
  if (!validForm(form)) throw new Error('평가 작성 내용을 확인해 주세요')
  if (complete && !form.decision) throw new Error('종합 판정을 선택해 주세요')
  if (complete && !form.opinion.trim()) throw new Error('평가 의견을 입력해 주세요')
}

export function createCapaEvaluationStore(storage) {
  function read() {
    const values = JSON.parse(storage.getItem(EVALUATION_STORAGE_KEY) || '{}')
    if (!values || Array.isArray(values) || typeof values !== 'object' || !Object.entries(values).every(([key, item]) =>
      validForm(item) && Object.values(EVALUATION_STATE).includes(item.status) && Number.isInteger(item.revision) && item.revision > 0 &&
      Array.isArray(JSON.parse(key)) && JSON.parse(key).length === 7 && typeof item.planSignature === 'string')) throw new Error('유효성 평가 저장 자료를 읽지 못했습니다')
    return values
  }
  function get(record) {
    if (!hasCapaResult(record)) throw new Error('같은 실행의 조치 결과가 도착한 후 평가할 수 있습니다')
    const saved = read()[evaluationKey(record)]
    if (saved && saved.planSignature !== JSON.stringify(record.plan)) throw new Error('평가에 연결된 계획이 변경됐습니다')
    return saved ? copy(saved) : null
  }
  function write(record, form, complete) {
    const current = get(record)
    if (current?.status === EVALUATION_STATE.COMPLETED) throw new Error('이미 완료된 유효성 평가입니다')
    validateEvaluation(form, complete)
    if ((current?.revision ?? 0) !== form.revision) throw new Error('저장된 평가가 변경됐습니다. 최신 내용을 확인해 주세요')
    const saved = { summary: form.summary, opinion: form.opinion, opinionEdited: form.opinionEdited, decision: form.decision,
      status: complete ? EVALUATION_STATE.COMPLETED : EVALUATION_STATE.DRAFT, revision: (current?.revision ?? 0) + 1, planSignature: JSON.stringify(record.plan) }
    storage.setItem(EVALUATION_STORAGE_KEY, JSON.stringify({ ...read(), [evaluationKey(record)]: saved }))
    return copy(saved)
  }
  return { get, save: (record, form) => write(record, form, false), complete: (record, form) => write(record, form, true), reset: () => storage.removeItem(EVALUATION_STORAGE_KEY) }
}

export function applyEvaluationDraft(state, draft) {
  if (state.status === EVALUATION_STATE.COMPLETED) return
  state.summary = draft.summary
  if (!state.opinionEdited) state.opinion = draft.opinion
}

// 완료는 저장 성공 후에만 반영하고 재생성은 사용자가 수정한 의견을 보존한다.
export function createEvaluationActions(state, save, complete, generate, notify, { onCompleted, isCurrent = () => true } = {}) {
  let active = true
  const current = () => active && isCurrent()
  const busy = () => !current() || state.processing || state.generating || state.status === EVALUATION_STATE.COMPLETED
  async function persist(final) {
    if (busy()) return false
    state.processing = true
    state.error = ''
    try {
      validateEvaluation(state, final)
      const result = await (final ? complete : save)(copy(state))
      if (!current()) return false
      Object.assign(state, result)
      notify?.('ok', final ? '유효성 평가를 완료했습니다' : '유효성 평가를 임시저장했습니다')
      if (final && result.status === EVALUATION_STATE.COMPLETED) await onCompleted?.(result)
      return true
    } catch (error) { if (current()) state.error = error.message || '평가를 저장하지 못했습니다'; return false }
    finally { if (current()) state.processing = false }
  }
  async function regenerate() {
    if (busy()) return false
    state.generating = true
    state.error = ''
    try {
      const draft = await generate()
      if (!current()) return false
      applyEvaluationDraft(state, draft)
      return true
    } catch (error) { if (current()) state.error = error.message || '초안을 생성하지 못했습니다'; return false }
    finally { if (current()) state.generating = false }
  }
  return { save: () => persist(false), complete: () => persist(true), regenerate, dispose: () => { active = false } }
}
