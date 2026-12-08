import { shallowReactive } from 'vue'
import { reviewKey, QA_REVIEW } from './reviews'
import { submissionKey } from './submissions'
import { capaPath } from './qaCapa'
import { hasCapaResult } from './qaCapaResult'
import { evaluationKey, EVALUATION_STATE, EVALUATION_DECISION, capaEvaluations } from './qaCapaEvaluation'
import { reportNavigationState } from './qaReportNavigation'
import { reportEditsMatch } from './reportReview'
import { applyPolicyEdits } from './reportFieldPolicy'
import { ROLE } from './role'
import { CAPA_PDF_FORM_VERSION } from './reportFields'
import { extendCapaReportDraft } from './qaCapaReportForm'

export const CAPA_REPORT_STATE = { DRAFT: 'draft', COMPLETED: 'completed' }
export const CAPA_REPORT_STORAGE_KEY = 'yield-qa-capa-reports'
export const CAPA_REPORT_LABEL = { DRAFT: 'CAPA 보고서 작성 중', COMPLETED: 'CAPA 보고서 작성 완료', PENDING: 'CAPA 보고서 작성 중' }
const copy = value => JSON.parse(JSON.stringify(value))
export const capaReportKey = source => JSON.stringify([evaluationKey(source), source.evaluation.revision])
export const reportLabel = saved => saved?.status === CAPA_REPORT_STATE.COMPLETED ? CAPA_REPORT_LABEL.COMPLETED : saved?.revision ? CAPA_REPORT_LABEL.DRAFT : CAPA_REPORT_LABEL.PENDING
const matchesSource = (saved, source) => saved?.key === capaReportKey(source) &&
  JSON.stringify([saved.source.plan, saved.source.actionResult, saved.source.evaluation]) === JSON.stringify([source.plan, source.actionResult, source.evaluation])

export function completedReportSource(record) {
  return record ? { ...record, evaluation: capaEvaluations.get(record) ?? record.evaluation } : null
}
export function canWriteCapaReport(record) {
  const evaluation = record?.evaluation
  return hasCapaResult(record) && record.decision?.status === QA_REVIEW.APPROVED && record.source?.review?.status === QA_REVIEW.APPROVED &&
    !!record.source.report?.sections?.length && submissionKey(record.source.report) === submissionKey(record.identity) && evaluation?.status === EVALUATION_STATE.COMPLETED &&
    evaluation.planSignature === JSON.stringify(record.plan) && Number.isInteger(evaluation.revision) && evaluation.revision > 0 &&
    EVALUATION_DECISION.some(item => item.value === evaluation.decision) && typeof evaluation.opinion === 'string' && !!evaluation.opinion.trim()
}
export function capaReportTarget(source, query = {}, state = {}) {
  return { path: `${capaPath(source.identity)}/report/${encodeURIComponent(source.runId)}/${encodeURIComponent(source.actionResult.id)}/${source.evaluation.revision}`,
    query: { ...query }, state: reportNavigationState(source.identity, state) }
}
export function capaReportSource(record, incident = null) {
  if (!canWriteCapaReport(record)) throw new Error('같은 실행의 유효성 평가를 완료한 뒤 보고서를 작성할 수 있습니다')
  return copy({ identity: record.identity, runId: record.runId, attempt: record.attempt, status: record.status, decision: record.decision,
    plan: record.plan, actionResult: record.actionResult, evaluation: record.evaluation, source: { ...record.source, incident } })
}

function validReport(report) {
  return report?.title === 'CAPA 보고서' && Array.isArray(report.sections) && report.sections.length === 3 &&
    report.sections.every((s, index) => s.no === index + 1 && typeof s.name === 'string' && Array.isArray(s.rows) && s.rows.length &&
      s.rows.every(row => typeof row.k === 'string' && typeof row.v === 'string'))
}
// 연결값·표는 고정하고 보고서 사본의 편집 가능한 본문만 반영한다.
export function applyCapaReportEdits(original, edited, complete = false, source) {
  if (!validReport(original) || !validReport(edited)) throw new Error('보고서 본문 구성을 확인해 주세요')
  const next = applyPolicyEdits(original, edited, { actor: ROLE.QUALITY, type: 'capa', source, complete })
  if (!reportEditsMatch(next, edited)) throw new Error('연결 자료와 보고서 구성을 변경할 수 없습니다')
  return next
}

export function createCapaReportStore(storage, now = Date.now) {
  function read() {
    const items = JSON.parse(storage.getItem(CAPA_REPORT_STORAGE_KEY) || '{}')
    if (!items || Array.isArray(items) || typeof items !== 'object' || !Object.entries(items).every(([key, item]) =>
      canWriteCapaReport(item?.source) && key === capaReportKey(item.source) && item.key === key && validReport(item.report) &&
      Object.values(CAPA_REPORT_STATE).includes(item.status) && Number.isInteger(item.revision) && item.revision > 0 && Number.isFinite(item.updatedAt)))
      throw new Error('CAPA 보고서 저장 자료를 읽지 못했습니다')
    return items
  }
  function find(identity, runId, resultId, evaluationRevision) {
    return copy(Object.values(read()).find(item => reviewKey(item.source.identity) === reviewKey(identity) && item.source.runId === runId &&
      item.source.actionResult.id === resultId && String(item.source.evaluation.revision) === String(evaluationRevision)) ?? null)
  }
  function get(source) {
    if (!canWriteCapaReport(source)) return null
    const saved = read()[capaReportKey(source)]
    return saved && matchesSource(saved, source) ? copy(saved) : null
  }
  function persist(draft, form, complete) {
    if (!canWriteCapaReport(draft?.source)) throw new Error('완료된 유효성 평가를 확인해 주세요')
    const key = capaReportKey(draft.source), items = read(), current = items[key]
    if (current?.status === CAPA_REPORT_STATE.COMPLETED) throw new Error('이미 작성 완료된 CAPA 보고서입니다')
    if (current && JSON.stringify(current.source) !== JSON.stringify(draft.source)) throw new Error('보고서 연결 자료가 변경됐습니다. 최신 내용을 확인해 주세요')
    if ((current?.revision ?? 0) !== form.revision) throw new Error('저장된 보고서가 변경됐습니다. 최신 내용을 확인해 주세요')
    const original = current?.report ?? (form.report?.capaFormVersion ? draft.report : draft.previousReport ?? draft.report)
    if (original.capaFormVersion === CAPA_PDF_FORM_VERSION && form.report?.capaFormVersion !== CAPA_PDF_FORM_VERSION) throw new Error('보고서 양식이 변경됐습니다. 최신 내용을 확인해 주세요')
    const baseline = form.report?.capaFormVersion === CAPA_PDF_FORM_VERSION ? extendCapaReportDraft(original, draft.report, draft.previousReport) : original
    const report = applyCapaReportEdits(baseline, form.report, complete, draft.source)
    const saved = { key, source: copy(current?.source ?? draft.source), report, revision: form.revision + 1,
      status: complete ? CAPA_REPORT_STATE.COMPLETED : CAPA_REPORT_STATE.DRAFT, updatedAt: now() }
    storage.setItem(CAPA_REPORT_STORAGE_KEY, JSON.stringify({ ...items, [key]: saved }))
    return copy(saved)
  }
  return { get, find, list: () => copy(Object.values(read())), save: (draft, form) => persist(draft, form, false),
    complete: (draft, form) => persist(draft, form, true), reset: () => storage.removeItem(CAPA_REPORT_STORAGE_KEY) }
}

export function createCapaReportState() {
  const items = shallowReactive({})
  function receive(saved) {
    const current = items[saved.key]
    if (!current || (current.status !== CAPA_REPORT_STATE.COMPLETED && current.revision < saved.revision)) items[saved.key] = copy(saved)
    return copy(items[saved.key])
  }
  function get(source) {
    if (!canWriteCapaReport(source)) return null
    const saved = items[capaReportKey(source)]
    return saved && matchesSource(saved, source) ? copy(saved) : null
  }
  return { receive, get,
    reset: () => Object.keys(items).forEach(key => delete items[key]) }
}
export const capaReports = createCapaReportState()
export function restoreCapaReport(draft, shared = capaReports) {
  const saved = shared.get(draft.source)
  return saved && saved.revision > draft.revision ? saved : draft
}

export function createCapaReportActions(state, persist, notify, { validate = applyCapaReportEdits, name = 'CAPA 보고서', isCurrent = () => true, onCompleted, onError } = {}) {
  let active = true
  const current = () => active && isCurrent()
  async function save(complete) {
    if (!current() || state.processing || state.status === CAPA_REPORT_STATE.COMPLETED) return false
    state.processing = true
    state.error = ''
    try {
      validate(state.report, state.report, complete, state.source)
      const saved = await persist({ report: copy(state.report), revision: state.revision }, complete)
      if (!current()) return false
      Object.assign(state, saved)
      notify?.('ok', complete ? `${name} 작성을 완료했습니다` : `${name}를 임시저장했습니다`)
      if (complete && saved.status === CAPA_REPORT_STATE.COMPLETED && current()) await onCompleted?.(saved)
      return true
    } catch (error) { if (current()) { state.error = error.message || '보고서를 저장하지 못했습니다'; onError?.(error) } return false }
    finally { if (current()) state.processing = false }
  }
  return { save: () => save(false), complete: () => save(true), dispose: () => { active = false } }
}
