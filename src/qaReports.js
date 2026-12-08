import { RCA_REVISION_STATUS } from './status'
import { reviewKey, QA_REVIEW, reviewLabel } from './reviews'
import { REPORT_START_KIND, reportStartFor } from './reportStarts'
import { incidentDocumentCompleted } from './reportDocumentStatus'
import { reportListStatusValue } from './reportListStatus'
import { reportListFilterOptions } from './reportListFilterOptions'
import { REPORT_LIST_ICON } from './reportListUi'
import { submissionPath } from './submissions'
import { capaIdentity } from './qaCapa'
import { QA_CASE_LABEL, QA_DOCUMENT_LABEL, QA_LIST_SUMMARY, QA_LIST_SORT, qaReportProgressValue, normalizeQaReportFilters } from './qaReportListState'
import { canWriteCapaReport, capaReportKey, capaReportTarget, capaReportSource, reportLabel, CAPA_REPORT_STATE } from './qaCapaReport'
import { canWriteCompletionReport, completionReportKey, completionReportTarget, completionReportLabel, completionSource, validCompletionReport, COMPLETION_REPORT_STATE } from './qaCompletionReport'

export const QA_REPORT_KIND = { INCIDENT: 'incident', RCA: 'rca', CAPA: 'capa', COMPLETION: 'completion' }
const SUMMARY_CARDS = [
  { key: QA_LIST_SUMMARY.RCA, label: 'RCA 보고서 검토', icon: REPORT_LIST_ICON.SEARCH },
  { key: QA_LIST_SUMMARY.CAPA, label: 'CAPA 보고서 작성', icon: REPORT_LIST_ICON.DOCUMENT },
  { key: QA_LIST_SUMMARY.COMPLETION, label: '완료보고서 작성', icon: REPORT_LIST_ICON.DOCUMENT },
]
function completionDocument(saved, current, started = null) {
  return { id: saved.key, kind: QA_REPORT_KIND.COMPLETION, label: current ? '완료보고서' : '완료보고서 (보관본)',
    docNo: saved.report.docNo, status: saved.revision || started ? completionReportLabel(saved) : QA_DOCUMENT_LABEL.COMPLETION_WAIT, to: completionReportTarget(saved.source), current,
    completed: saved.status === COMPLETION_REPORT_STATE.COMPLETED && saved.revision > 0 && validCompletionReport(saved.report), exists: !!saved.revision || !!started, savedRevision: saved.revision ?? 0, startedAt: started?.startedAt ?? null, updatedAt: saved.updatedAt ?? null }
}
function withCompletionReports(group, reports, completions, starts) {
  const sources = reports.filter(item => reviewKey(item.source.identity) === group.id && canWriteCompletionReport(item))
  const related = completions.filter(item => reviewKey(item.source.source.identity) === group.id)
  const documents = sources.flatMap(source => {
    const saved = related.find(item => item.key === completionReportKey(source))
    const current = (!saved || JSON.stringify(saved.source) === JSON.stringify(completionSource(source))) && group.active && group.documents.some(doc => doc.kind === QA_REPORT_KIND.CAPA && doc.current && doc.id === source.key)
    if (!current && !saved) return []
    const started = reportStartFor(REPORT_START_KIND.COMPLETION, completionReportKey(source), completionSource(source), starts)
    return [completionDocument(saved ?? { key: completionReportKey(source), source, report: { docNo: started?.docNo ?? null } }, current, started)]
  })
  documents.push(...related.filter(item => !documents.some(doc => doc.id === item.key)).map(item => completionDocument(item, false)))
  const current = documents.find(doc => doc.current), completionPending = group.active && !!current?.to && !current.completed
  return { ...group, documents: [...group.documents, ...documents], completionPending, pending: group.pending || completionPending }
}
function reportDocument(saved, current = false, started = null) {
  return { id: saved.key, kind: QA_REPORT_KIND.CAPA, label: current ? 'CAPA 보고서' : 'CAPA 보고서 (보관본)',
    docNo: saved.report.docNo, status: saved.revision || started ? reportLabel(saved) : QA_DOCUMENT_LABEL.CAPA_WAIT, to: capaReportTarget(saved.source), current,
    completed: saved.status === CAPA_REPORT_STATE.COMPLETED, exists: !!saved.revision || !!started, savedRevision: saved.revision ?? 0, startedAt: started?.startedAt ?? null, updatedAt: saved.updatedAt ?? null }
}
function currentDocuments(request, record, reports, starts) {
  const base = submissionPath(request)
  const incident = request.incident && String(request.incident.code) === String(request.report.code) && String(request.incident.batch) === String(request.report.batch)
  const documents = [
    ...(incident ? [{ id: base + '/incident', kind: QA_REPORT_KIND.INCIDENT, label: '발생보고서', docNo: request.incident.docNo, status: request.incident.status || '기록 없음', completed: incidentDocumentCompleted(request.incident, request, capaIdentity(request)), exists: true, updatedAt: request.incident.updatedAt ?? null, to: base + '/incident' }] : []),
    { id: base, kind: QA_REPORT_KIND.RCA, label: 'RCA 보고서', docNo: request.report.docNo, status: reviewLabel(request.review, !!request.parentSubmission), exists: true, updatedAt: request.report.updatedAt ?? null, to: base },
  ]
  if (request.review.status === QA_REVIEW.APPROVED && canWriteCapaReport(record)) {
    const saved = reports.find(item => item.key === capaReportKey(record))
    if (!saved || sameReportSource(saved.source, record, request.incident)) {
      const started = reportStartFor(REPORT_START_KIND.CAPA, capaReportKey(record), capaReportSource(record, request.incident), starts)
      const current = saved ?? { key: capaReportKey(record), source: record, report: { docNo: started?.docNo ?? record.plan.documentRefs?.capa } }
      documents.push(reportDocument(current, true, started))
    }
  }
  return [...documents, ...reports.filter(item => !documents.some(doc => doc.id === item.key)).map(item => reportDocument(item))]
}
function sameReportSource(source, record, incident) {
  return JSON.stringify(source) === JSON.stringify(capaReportSource(record, incident))
}
function requestGroup(request, records, reports, starts) {
  const identity = capaIdentity(request), key = reviewKey(identity), saved = reports.filter(item => reviewKey(item.source.identity) === key)
  const record = records.find(item => item?.identity && reviewKey(item.identity) === key)
  const documents = currentDocuments(request, record, saved, starts), current = documents.find(doc => doc.kind === QA_REPORT_KIND.CAPA && doc.current)
  const rcaPending = request.review.status === QA_REVIEW.PENDING, capaPending = !!current?.to && !current.completed
  return { id: key, identity, type: request.report.type, code: identity.code, batch: identity.batch, active: true,
    owner: null, documents, rcaPending, capaPending, pending: rcaPending || capaPending }
}
function caseStatus(group, requests) {
  if (!group.active) return QA_CASE_LABEL.ARCHIVED
  const request = requests.find(item => reviewKey(capaIdentity(item)) === group.id)
  if (request.review.status === QA_REVIEW.PENDING) return request.parentSubmission ? RCA_REVISION_STATUS.REVIEW : QA_CASE_LABEL.RCA
  if (request.review.status === QA_REVIEW.CHANGES) return QA_CASE_LABEL.CHANGES
  const current = kind => group.documents.find(doc => doc.kind === kind && doc.current)
  if (current(QA_REPORT_KIND.COMPLETION)?.completed) return QA_CASE_LABEL.DONE
  return current(QA_REPORT_KIND.CAPA)?.completed ? QA_CASE_LABEL.COMPLETION : QA_CASE_LABEL.CAPA
}
export function qaReportGroups(requests, records, reports, completions = [], starts = []) {
  const groups = new Map(requests.map(request => { const group = requestGroup(request, records, reports, starts); return [group.id, group] }))
  for (const saved of [...reports, ...completions]) {
    const identity = saved.source.identity ?? saved.source.source.identity, key = reviewKey(identity)
    if (groups.has(key)) continue
    groups.set(key, { id: key, identity, code: identity.code, batch: identity.batch, type: saved.report.type, active: false,
      owner: null, documents: reports.filter(item => reviewKey(item.source.identity) === key).map(item => reportDocument(item)),
      rcaPending: false, capaPending: false, pending: false })
  }
  return [...groups.values()].map(group => withCompletionReports(group, reports, completions, starts)).map(group => ({ ...group,
    status: caseStatus(group, requests),
    updatedAt: Math.max(0, ...group.documents.map(doc => Number.isFinite(doc.updatedAt) ? doc.updatedAt : 0)) || null }))
}
export function qaReportSummary(groups, selected = '') {
  return SUMMARY_CARDS.map(card => ({ ...card, count: groups.filter(row => row[card.key]).length, selected: selected === card.key }))
}
export function sortQaReports(groups, key = 'updatedAt', direction = 'desc') {
  const field = QA_LIST_SORT.includes(key) ? key : 'updatedAt'
  return [...groups].sort((a, b) => {
    const missing = value => value == null || value === '' || ['code', 'batch', 'updatedAt'].includes(field) && !Number.isFinite(Number(value))
    if (missing(a[field]) !== missing(b[field])) return missing(a[field]) ? 1 : -1
    const result = ['code', 'batch', 'updatedAt'].includes(field) ? Number(a[field] ?? 0) - Number(b[field] ?? 0)
      : String(a[field] ?? '').localeCompare(String(b[field] ?? ''), 'ko')
    return result * (direction === 'asc' ? 1 : -1) || String(a.id).localeCompare(String(b.id))
  })
}
export const qaReportCounts = groups => ({ submissions: groups.length, documents: groups.reduce((count, group) => count + group.documents.filter(doc => doc.exists).length, 0) })
export function filterQaReports(groups, filters, query = '', summary = '') {
  filters = normalizeQaReportFilters(filters)
  const search = query.trim().toLowerCase(), selected = Object.values(QA_LIST_SUMMARY).includes(summary) ? summary : ''
  return groups.filter(row => (!filters.pending || row.pending) && (!filters.type.length || filters.type.includes(row.type)) &&
    (!filters.code.length || filters.code.includes(String(row.code))) && (!filters.progress.length || filters.progress.includes(reportListStatusValue(qaReportProgressValue(row.status)))) && (!selected || row[selected]) &&
    (!search || [row.code, row.batch, ...row.documents.map(doc => doc.docNo)].filter(value => value != null).some(value => String(value).toLowerCase().includes(search))))
}

export const qaReportFilterOptions = products => reportListFilterOptions(products, { statusKey: 'progress', productPrefix: '' })
