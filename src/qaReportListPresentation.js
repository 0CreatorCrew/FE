import { reportDocumentStatus } from './reportDocumentStatus'
import { QA_REPORT_KIND } from './qaReports'
import { reportEntryState } from './qaReportNavigation'
import { REPORT_LIST_MARKER, reportListDate } from './reportListUi'
import { qaReportProgressValue } from './qaReportListState'
import { reportListStatusLabel } from './reportListStatus'
import { statusTone } from './status'

export function qaReportDocumentTarget(document, group, query) {
  if (!document.to) return null
  const to = typeof document.to === 'string' ? { path: document.to } : document.to
  return { ...to, query: { ...to.query, code: String(group.code), batch: String(group.batch), submission: group.identity.submission, capaRcaDoc: group.identity.docNo },
    state: reportEntryState(group.identity, { path: '/qa/reports', query }) }
}
function documentPresentation(document, group, query) {
  const to = qaReportDocumentTarget(document, group, query)
  const operation = document.current && !document.completed ? ((document.savedRevision === undefined ? document.exists : document.savedRevision > 0) ? '이어쓰기' : '작성하기') : '보기'
  return { id: document.id, sidebarKind: document.kind, sidebarRevision: document.savedRevision ?? null, number: document.docNo || '기록 없음', kindLabel: document.label, changed: reportListDate(document.updatedAt), status: reportDocumentStatus({ exists: document.exists !== false, completed: document.completed, submitted: document.kind === QA_REPORT_KIND.RCA, editing: document.exists && [QA_REPORT_KIND.CAPA, QA_REPORT_KIND.COMPLETION].includes(document.kind) }),
    action: to ? { to, label: `${document.label} ${operation}` } : null }
}
export function qaReportListRows(groups, query) {
  return groups.map(group => ({ id: group.id, label: `Code ${group.code} Batch ${group.batch} ${group.identity.docNo} 제출 보고서`,
    marker: group.type ? (group.type === '수율 일탈' ? REPORT_LIST_MARKER.DANGER : REPORT_LIST_MARKER.WARN) : null, tone: statusTone(group.status),
    values: { type: group.type || '기록 없음', code: `Code ${group.code}`, batch: group.batch, status: reportListStatusLabel(qaReportProgressValue(group.status)),
      owner: group.owner || '기록 없음', updatedAt: reportListDate(group.updatedAt) },
    documents: group.documents.map(document => documentPresentation(document, group, query)) }))
}
