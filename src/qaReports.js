import { reviewKey, QA_REVIEW, reviewLabel } from './reviews'
import { submissionPath } from './submissions'
import { capaIdentity } from './qaCapa'
import { canWriteCapaReport, capaReportKey, capaReportTarget, reportLabel, CAPA_REPORT_STATE, CAPA_REPORT_LABEL } from './qaCapaReport'
import { canWriteCompletionReport, completionReportKey, completionReportTarget, completionReportLabel, COMPLETION_REPORT_STATE, COMPLETION_REPORT_LABEL } from './qaCompletionReport'

export const QA_REPORT_KIND = { INCIDENT: 'incident', RCA: 'rca', CAPA: 'capa', COMPLETION: 'completion' }
export const QA_REPORT_KIND_LABEL = { incident: '발생보고서', rca: 'RCA 보고서', capa: 'CAPA 보고서', completion: '완료보고서' }
function completionDocument(saved, current) {
  return { id: saved.key, kind: QA_REPORT_KIND.COMPLETION, label: current ? '완료보고서' : '완료보고서 (이전 실행)',
    docNo: saved.report.docNo, status: completionReportLabel(saved), to: completionReportTarget(saved.source), current,
    completed: saved.status === COMPLETION_REPORT_STATE.COMPLETED, updatedAt: saved.updatedAt ?? null }
}
function withCompletionReports(group, reports, completions) {
  const sources = reports.filter(item => reviewKey(item.source.identity) === group.id && canWriteCompletionReport(item))
  const related = completions.filter(item => reviewKey(item.source.source.identity) === group.id)
  const documents = sources.map(source => {
    const saved = related.find(item => item.key === completionReportKey(source) && JSON.stringify(item.source) === JSON.stringify(source)) ?? { key: completionReportKey(source), source, report: { docNo: null } }
    return completionDocument(saved, group.documents.some(doc => doc.kind === QA_REPORT_KIND.CAPA && doc.current && doc.id === source.key))
  })
  documents.push(...related.filter(item => !documents.some(doc => doc.id === item.key)).map(item => completionDocument(item, false)))
  const current = documents.find(doc => doc.current), completionPending = !!current && !current.completed
  return { ...group, documents: [...group.documents, ...documents], completionPending, pending: group.pending || completionPending,
    status: current?.status ?? group.status }
}
function reportDocument(saved, current = false) {
  return { id: saved.key, kind: QA_REPORT_KIND.CAPA, label: current ? 'CAPA 보고서' : 'CAPA 보고서 (이전 실행)',
    docNo: saved.report.docNo, status: reportLabel(saved), to: capaReportTarget(saved.source), current,
    completed: saved.status === CAPA_REPORT_STATE.COMPLETED, updatedAt: saved.updatedAt ?? null }
}
function currentDocuments(request, record, reports) {
  const base = submissionPath(request)
  const documents = [
    ...(request.incident ? [{ id: base + '/incident', kind: QA_REPORT_KIND.INCIDENT, label: '발생보고서', docNo: request.incident.docNo, status: '읽기 전용', to: base + '/incident' }] : []),
    { id: base, kind: QA_REPORT_KIND.RCA, label: 'RCA 보고서', docNo: request.report.docNo, status: reviewLabel(request.review, !!request.parentSubmission), to: base },
  ]
  if (canWriteCapaReport(record)) {
    const current = reports.find(item => item.key === capaReportKey(record)) ?? { key: capaReportKey(record), source: record, report: { docNo: record.plan.documentRefs?.capa } }
    documents.push(reportDocument(current, true))
  }
  return [...documents, ...reports.filter(item => !documents.some(doc => doc.id === item.key)).map(item => reportDocument(item))]
}
export function qaReportGroups(requests, records, reports, completions = []) {
  const groups = new Map()
  for (const request of requests) {
    const identity = capaIdentity(request), key = reviewKey(identity), saved = reports.filter(item => reviewKey(item.source.identity) === key)
    const record = records.find(item => item?.identity && reviewKey(item.identity) === key)
    const documents = currentDocuments(request, record, saved), current = documents.find(doc => doc.kind === QA_REPORT_KIND.CAPA && doc.current)
    const rcaPending = request.review.status === QA_REVIEW.PENDING, capaPending = !!current && !current.completed
    groups.set(key, { id: key, identity, type: request.report.type, code: identity.code, batch: identity.batch,
      status: current?.status ?? (request.review.status === QA_REVIEW.APPROVED ? 'CAPA 진행 중' : reviewLabel(request.review, !!request.parentSubmission)),
      owner: request.owner ?? request.report.owner ?? null, documents, rcaPending, capaPending, pending: rcaPending || capaPending })
  }
  for (const saved of reports) {
    const key = reviewKey(saved.source.identity)
    if (groups.has(key)) continue
    const related = reports.filter(item => reviewKey(item.source.identity) === key)
    groups.set(key, { id: key, identity: saved.source.identity, code: saved.source.identity.code, batch: saved.source.identity.batch,
      type: saved.report.type, status: '보관된 CAPA 보고서', documents: related.map(item => reportDocument(item)), rcaPending: false, capaPending: false, pending: false })
  }
  for (const saved of completions) {
    const identity = saved.source.source.identity, key = reviewKey(identity)
    if (!groups.has(key)) groups.set(key, { id: key, identity, code: identity.code, batch: identity.batch, type: saved.report.type,
      status: '보관된 완료보고서', documents: [], rcaPending: false, capaPending: false, pending: false })
  }
  return [...groups.values()].map(group => withCompletionReports(group, reports, completions))
    .map(group => ({ ...group, updatedAt: Math.max(0, ...group.documents.map(doc => doc.updatedAt ?? 0)) }))
}
export function qaReportSummary(groups) {
  return [
    { key: 'rcaPending', label: 'RCA 보고서 검토 대기', count: groups.filter(row => row.rcaPending).length },
    { key: 'capaPending', label: CAPA_REPORT_LABEL.PENDING, count: groups.filter(row => row.capaPending).length },
    { key: 'completionPending', label: COMPLETION_REPORT_LABEL.DRAFT, count: groups.filter(row => row.completionPending).length },
  ]
}
export function sortQaReports(groups, key = 'updatedAt', direction = 'desc') {
  const field = ['type', 'code', 'batch', 'status', 'owner', 'updatedAt'].includes(key) ? key : 'updatedAt'
  return [...groups].sort((a, b) => {
    const result = ['code', 'batch', 'updatedAt'].includes(field) ? Number(a[field] ?? 0) - Number(b[field] ?? 0)
      : String(a[field] ?? '').localeCompare(String(b[field] ?? ''), 'ko')
    return result * (direction === 'asc' ? 1 : -1) || String(a.id).localeCompare(String(b.id))
  })
}
export const qaReportCounts = groups => ({ incidents: groups.length, documents: groups.reduce((count, group) => count + group.documents.length, 0) })
function matchesDocumentFilters(group, filters) {
  const documents = group.documents.filter(doc => !filters.kind?.length || filters.kind.includes(doc.kind))
  return (!filters.kind?.length || documents.length > 0) && (!filters.status.length || documents.some(doc => filters.status.includes(doc.status)) ||
    (!filters.kind?.length && filters.status.includes(group.status)))
}
function matchesSummary(group, summary) {
  const completedKind = { capaCompleted: QA_REPORT_KIND.CAPA, completionCompleted: QA_REPORT_KIND.COMPLETION }[summary]
  return !summary || (completedKind ? group.documents.some(doc => doc.kind === completedKind && doc.current && doc.completed) : group[summary])
}
export function filterQaReports(groups, filters, query = '', summary = '') {
  const search = query.trim().toLowerCase()
  return groups.filter(row => (!filters.pending || row.pending) && (!filters.type.length || filters.type.includes(row.type)) &&
    (!filters.code.length || filters.code.includes(String(row.code))) && matchesDocumentFilters(row, filters) && matchesSummary(row, summary) &&
    (!search || [row.code, row.batch, ...row.documents.map(doc => doc.docNo)].filter(value => value != null).some(value => String(value).toLowerCase().includes(search))))
}
