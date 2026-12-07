import { reviewKey, QA_REVIEW, reviewLabel } from './reviews'
import { submissionPath } from './submissions'
import { capaIdentity } from './qaCapa'
import { canWriteCapaReport, capaReportKey, capaReportTarget, reportLabel, CAPA_REPORT_STATE, CAPA_REPORT_LABEL } from './qaCapaReport'

export const QA_REPORT_KIND = { INCIDENT: 'incident', RCA: 'rca', CAPA: 'capa' }
function reportDocument(saved, current = false) {
  return { id: saved.key, kind: QA_REPORT_KIND.CAPA, label: current ? 'CAPA 보고서' : 'CAPA 보고서 (이전 실행)',
    docNo: saved.report.docNo, status: reportLabel(saved), to: capaReportTarget(saved.source), current,
    completed: saved.status === CAPA_REPORT_STATE.COMPLETED, updatedAt: saved.updatedAt ?? null }
}
function currentDocuments(request, record, reports) {
  const base = submissionPath(request)
  const documents = [
    ...(request.incident ? [{ id: base + '/incident', kind: QA_REPORT_KIND.INCIDENT, label: '발생보고서', docNo: request.incident.docNo, status: '읽기 전용', to: base + '/incident' }] : []),
    { id: base, kind: QA_REPORT_KIND.RCA, label: 'RCA 보고서', docNo: request.report.docNo, status: reviewLabel(request.review), to: base },
  ]
  if (canWriteCapaReport(record)) {
    const current = reports.find(item => item.key === capaReportKey(record)) ?? { key: capaReportKey(record), source: record, report: { docNo: record.plan.documentRefs?.capa } }
    documents.push(reportDocument(current, true))
  }
  return [...documents, ...reports.filter(item => !documents.some(doc => doc.id === item.key)).map(item => reportDocument(item))]
}
export function qaReportGroups(requests, records, reports) {
  const groups = new Map()
  for (const request of requests) {
    const identity = capaIdentity(request), key = reviewKey(identity), saved = reports.filter(item => reviewKey(item.source.identity) === key)
    const record = records.find(item => item?.identity && reviewKey(item.identity) === key)
    const documents = currentDocuments(request, record, saved), current = documents.find(doc => doc.kind === QA_REPORT_KIND.CAPA && doc.current)
    const rcaPending = request.review.status === QA_REVIEW.PENDING, capaPending = !!current && !current.completed
    groups.set(key, { id: key, identity, type: request.report.type, code: identity.code, batch: identity.batch,
      status: current?.status ?? (request.review.status === QA_REVIEW.APPROVED ? 'CAPA 진행 중' : reviewLabel(request.review)),
      documents, rcaPending, capaPending, pending: rcaPending || capaPending })
  }
  for (const saved of reports) {
    const key = reviewKey(saved.source.identity)
    if (groups.has(key)) continue
    const related = reports.filter(item => reviewKey(item.source.identity) === key)
    groups.set(key, { id: key, identity: saved.source.identity, code: saved.source.identity.code, batch: saved.source.identity.batch,
      type: saved.report.type, status: '보관된 CAPA 보고서', documents: related.map(item => reportDocument(item)), rcaPending: false, capaPending: false, pending: false })
  }
  return [...groups.values()].map(group => ({ ...group, updatedAt: Math.max(0, ...group.documents.map(doc => doc.updatedAt ?? 0)) }))
}
export function qaReportSummary(groups) {
  return [
    { key: 'rcaPending', label: 'RCA 보고서 검토 대기', count: groups.filter(row => row.rcaPending).length },
    { key: 'capaPending', label: CAPA_REPORT_LABEL.PENDING, count: groups.filter(row => row.capaPending).length },
    { key: 'capaCompleted', label: CAPA_REPORT_LABEL.COMPLETED, count: groups.filter(row => row.documents.some(doc => doc.kind === QA_REPORT_KIND.CAPA && doc.current && doc.completed)).length },
  ]
}
export function filterQaReports(groups, filters, query = '', summary = '') {
  const search = query.trim().toLowerCase()
  return groups.filter(row => (!filters.pending || row.pending) && (!filters.type.length || filters.type.includes(row.type)) &&
    (!filters.code.length || filters.code.includes(String(row.code))) && (!filters.status.length || filters.status.includes(row.status)) &&
    (!summary || (summary === 'capaCompleted' ? row.documents.some(doc => doc.current && doc.completed) : row[summary])) &&
    (!search || [row.code, row.batch, ...row.documents.map(doc => doc.docNo)].filter(value => value != null).some(value => String(value).toLowerCase().includes(search))))
}
