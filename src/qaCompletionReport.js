import { shallowReactive } from 'vue'
import { reviewKey } from './reviews'
import { canWriteCapaReport, capaReportKey, capaReportTarget, CAPA_REPORT_STATE, createCapaReportActions, completedReportSource, capaReports } from './qaCapaReport'
import { isCapaEvaluationCompleted } from './qaCapaEvaluation'
import { hasCapaResult } from './qaCapaResult'
import { applyReportRowReview, editReportRow, reportEditsMatch, reportFieldError } from './reportReview'

export const COMPLETION_REPORT_STATE = { DRAFT: 'draft', COMPLETED: 'completed' }
export const COMPLETION_REPORT_LABEL = { DRAFT: '완료 보고서 작성 중', COMPLETED: '완료 보고서 작성 완료' }
export const COMPLETION_REPORT_STORAGE_KEY = 'yield-qa-completion-reports'
const copy = value => JSON.parse(JSON.stringify(value))
export const completionReportKey = source => JSON.stringify([source.key, source.revision])
export const completionReportLabel = saved => saved?.status === COMPLETION_REPORT_STATE.COMPLETED ? COMPLETION_REPORT_LABEL.COMPLETED : COMPLETION_REPORT_LABEL.DRAFT
export const completionSource = saved => saved ? copy({ key: saved.key, source: saved.source, report: saved.report, revision: saved.revision, status: saved.status, updatedAt: saved.updatedAt }) : null

export function canWriteCompletionReport(capa) {
  const source = capa?.source, incident = source?.source?.incident
  return capa?.status === CAPA_REPORT_STATE.COMPLETED && canWriteCapaReport(source) && capa.key === capaReportKey(source) &&
    Number.isInteger(capa.revision) && capa.revision > 0 && capa.report?.title === 'CAPA 보고서' && capa.report.sections?.length === 3 &&
    String(capa.report.code) === String(source.identity.code) && String(capa.report.batch) === String(source.identity.batch) &&
    !!incident?.sections?.length && String(incident.code) === String(source.identity.code) && String(incident.batch) === String(source.identity.batch)
}
export function completionReportTarget(source, query = {}, state = {}) {
  const base = capaReportTarget(source.source, query, state)
  return { ...base, path: `${base.path}/completion/${source.revision}` }
}
export function validCompletionReport(report) {
  return report?.title === '완료보고서' && report.sections?.length === 5 && report.sections.every((section, index) =>
    section.no === index + 1 && typeof section.name === 'string' && Array.isArray(section.rows) && section.rows.length > 0 &&
    section.rows.every(row => typeof row.k === 'string' && typeof row.v === 'string'))
}
export function applyCompletionReportEdits(original, edited, complete = false) {
  if (!validCompletionReport(original) || !validCompletionReport(edited)) throw new Error('완료보고서 구성을 확인해 주세요')
  const next = copy(original)
  for (const section of next.sections) {
    const input = edited.sections[section.no - 1]
    if (input.rows.length !== section.rows.length) throw new Error('완료보고서 항목 구성을 변경할 수 없습니다')
    for (const [index, row] of section.rows.entries()) {
      editReportRow(row, input.rows[index].v)
      applyReportRowReview(row, input.rows[index], 'completion', original.id)
      if (complete && !row.v.trim()) throw reportFieldError(section, row)
    }
  }
  if (!reportEditsMatch(next, edited)) throw new Error('연결 자료와 보고서 구성을 변경할 수 없습니다')
  return next
}

export function createCompletionReportStore(storage, now = Date.now) {
  function read() {
    const items = JSON.parse(storage.getItem(COMPLETION_REPORT_STORAGE_KEY) || '{}')
    if (!items || Array.isArray(items) || typeof items !== 'object' || !Object.entries(items).every(([key, item]) =>
      canWriteCompletionReport(item?.source) && key === completionReportKey(item.source) && item.key === key && validCompletionReport(item.report) &&
      Object.values(COMPLETION_REPORT_STATE).includes(item.status) && Number.isInteger(item.revision) && item.revision > 0 && Number.isFinite(item.updatedAt)))
      throw new Error('완료보고서 저장 자료를 읽지 못했습니다')
    return items
  }
  function find(identity, runId, resultId, evaluationRevision, capaRevision) {
    return copy(Object.values(read()).find(item => {
      const capa = item.source, source = capa.source
      return reviewKey(source.identity) === reviewKey(identity) && source.runId === runId && source.actionResult.id === resultId &&
        String(source.evaluation.revision) === String(evaluationRevision) && String(capa.revision) === String(capaRevision)
    }) ?? null)
  }
  function get(source) {
    if (!canWriteCompletionReport(source)) return null
    const saved = read()[completionReportKey(source)]
    if (saved && JSON.stringify(saved.source) !== JSON.stringify(source)) throw new Error('완료보고서 연결 자료가 변경됐습니다')
    return copy(saved ?? null)
  }
  function persist(draft, form, complete) {
    if (!canWriteCompletionReport(draft?.source)) throw new Error('작성 완료된 CAPA 보고서를 확인해 주세요')
    const items = read(), key = completionReportKey(draft.source), current = get(draft.source)
    if (current?.status === COMPLETION_REPORT_STATE.COMPLETED) throw new Error('이미 작성 완료된 완료보고서입니다')
    if ((current?.revision ?? 0) !== form.revision) throw new Error('저장된 완료보고서가 변경됐습니다. 최신 내용을 확인해 주세요')
    const report = applyCompletionReportEdits(current?.report ?? draft.report, form.report, complete)
    const saved = { key, source: copy(current?.source ?? draft.source), report, revision: form.revision + 1,
      status: complete ? COMPLETION_REPORT_STATE.COMPLETED : COMPLETION_REPORT_STATE.DRAFT, updatedAt: now() }
    storage.setItem(COMPLETION_REPORT_STORAGE_KEY, JSON.stringify({ ...items, [key]: saved }))
    return copy(saved)
  }
  return { get, find, list: () => copy(Object.values(read())), save: (draft, form) => persist(draft, form, false),
    complete: (draft, form) => persist(draft, form, true), reset: () => storage.removeItem(COMPLETION_REPORT_STORAGE_KEY) }
}
export function createCompletionReportState() {
  const items = shallowReactive({})
  function get(source) {
    if (!canWriteCompletionReport(source)) return null
    const saved = items[completionReportKey(source)]
    return saved && JSON.stringify(saved.source) === JSON.stringify(source) ? copy(saved) : null
  }
  function receive(saved) {
    const current = items[saved.key]
    if (!current || (current.status !== COMPLETION_REPORT_STATE.COMPLETED && current.revision < saved.revision)) items[saved.key] = copy(saved)
    return copy(items[saved.key])
  }
  return { get, receive, reset: () => Object.keys(items).forEach(key => delete items[key]) }
}
export const completionReports = createCompletionReportState()
export function qaReportProgress(record, reports = capaReports, completions = completionReports) {
  const source = completedReportSource(record)
  const candidate = canWriteCapaReport(source) ? reports.get(source) ?? record.capaReport : null
  const sameCapa = canWriteCapaReport(candidate?.source) && candidate.key === capaReportKey(candidate.source) && candidate.key === capaReportKey(source) &&
    JSON.stringify([candidate.source.plan, candidate.source.actionResult, candidate.source.evaluation]) === JSON.stringify([source.plan, source.actionResult, source.evaluation])
  const capaReport = sameCapa ? completionSource(candidate) : null
  const writable = canWriteCompletionReport(capaReport)
  const saved = writable ? completions.get(capaReport) ?? record.completionReport : null
  const completionReport = validCompletionReport(saved?.report) && saved?.key === (writable ? completionReportKey(capaReport) : null) &&
    JSON.stringify(saved?.source) === JSON.stringify(capaReport) ? saved : null
  const completed = completionReport?.status === COMPLETION_REPORT_STATE.COMPLETED && completionReport.revision > 0
  return { capaReport, completionReport, writable, capaCompleted: capaReport?.status === CAPA_REPORT_STATE.COMPLETED && capaReport.revision > 0,
    completed, showEvaluation: hasCapaResult(record) && !!record.evaluation && !isCapaEvaluationCompleted(record) }
}
export function completionReportButton(progress) {
  return { label: progress.completed ? '완료 보고서 보기' : '완료 보고서 작성', primary: progress.writable && !progress.completed, disabled: !progress.writable }
}
export const completionFocusScope = report => report ? { key: report.key, revision: report.revision } : null
export function createCompletionReportActions(state, persist, notify, isCurrent, onCompleted, onError) {
  return createCapaReportActions(state, persist, notify, { validate: applyCompletionReportEdits, name: '완료 보고서', isCurrent, onCompleted, onError })
}
