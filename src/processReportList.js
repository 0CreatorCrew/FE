import { reportListStatusLabel, reportListStatusValue, normalizeReportListStatuses } from './reportListStatus'
import { reportDocumentStatus } from './reportDocumentStatus'
import { processReportTarget } from './processReportNavigation'
import { RCA_REVISION_STATUS, statusTone } from './status'
import { reportListFilterOptions } from './reportListFilterOptions'
import { REPORT_LIST_MARKER, REPORT_LIST_ICON, reportListDate } from './reportListUi'

const KINDS = ['발생', 'RCA', 'CAPA', '완료']
const STATUS = { DONE: '완료', INCIDENT: '발생보고서 확인 중', RCA: 'RCA 진행 중', RCA_REVIEW: 'RCA 보고서 검토 중' }
const CARDS = [
  { key: 'inc', label: '발생보고서 확인', statuses: [STATUS.INCIDENT], icon: REPORT_LIST_ICON.DOCUMENT },
  { key: 'rca', label: 'RCA 보고서 작성', statuses: [STATUS.RCA, STATUS.RCA_REVIEW, RCA_REVISION_STATUS.NEEDED, RCA_REVISION_STATUS.EDITING, RCA_REVISION_STATUS.REVIEW], icon: REPORT_LIST_ICON.SEARCH },
]
export function processReportGroups(rows) {
  const by = new Map()
  for (const row of rows) {
    const key = JSON.stringify([String(row.code), String(row.batch)])
    if (!by.has(key)) by.set(key, [])
    by.get(key).push(row)
  }
  return [...by.entries()].map(([id, docs]) => {
    docs.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
    const current = docs.findLast(doc => doc.status !== STATUS.DONE) ?? docs.at(-1)
    return { id, batch: current.batch, docs, type: current.type, code: current.code, status: current.status, tone: statusTone(current.status),
      owner: current.owner, changed: docs.map(doc => doc.changed).sort().pop() }
  })
}
export function processReportCards(groups, me, selected) {
  return CARDS.map(card => ({ ...card, selected: selected === card.key,
    count: groups.filter(group => group.owner === me && card.statuses.includes(group.status)).length }))
}
export const processReportFilterOptions = products => reportListFilterOptions(products)
export function filterProcessReports(groups, state, me) {
  const { filters, summary, pending, sort, direction } = state, search = state.search.trim().toLowerCase()
  const statuses = normalizeReportListStatuses(filters.status)
  const mine = group => group.owner === me
  const compare = (a, b) => (typeof a[sort] === 'number' ? a[sort] - b[sort] : String(a[sort]).localeCompare(String(b[sort]), 'ko')) * direction
  return groups.filter(group => (!pending || mine(group) && group.status !== STATUS.DONE) && (!summary || mine(group)) &&
    (!filters.type.length || filters.type.includes(group.type)) && (!filters.code.length || filters.code.includes(`Code ${group.code}`)) &&
    (!statuses.length || statuses.includes(reportListStatusValue(group.status))) &&
    (!search || String(group.batch).includes(search) || group.docs.some(doc => doc.id.toLowerCase().includes(search)))).sort(compare)
}
function documentAction(document, context) {
  const target = typeof document.to === 'string' ? { path: document.to } : document.to
  const navigation = target && processReportTarget({ code: document.code, batch: document.batch, docNo: document.id }, target.path, { path: '/reports', query: context })
  const to = navigation ? { ...navigation, query: { ...navigation.query, ...target.query } } : undefined
  return { to, label: `${document.kindLabel} ${document.id} 보기`, message: document.note ?? (document.status === STATUS.DONE
    ? `${document.id}: 끝난 보고서라 목록에서만 볼 수 있습니다` : `${document.id}: ${document.owner}가 처리하고 있습니다`) }
}
export function processReportListRows(groups, context = {}) {
  return groups.map(group => ({ id: group.id, label: `Batch ${group.batch} 보고서`,
    marker: group.type === '수율 일탈' ? REPORT_LIST_MARKER.DANGER : REPORT_LIST_MARKER.WARN, tone: group.tone,
    values: { type: group.type, code: `Code ${group.code}`, batch: group.batch, status: reportListStatusLabel(group.status), owner: group.owner, changed: group.changed },
    documents: group.docs.map(doc => ({ id: doc.id, number: doc.id, kindLabel: doc.kindLabel, changed: reportListDate(doc.changed), status: reportDocumentStatus({ exists: !!doc.to || !!doc.qaTo || doc.incidentApproved === true || doc.status === STATUS.DONE, completed: doc.status === STATUS.DONE, submitted: !!doc.qaTo && !doc.to?.query?.revision, approved: doc.incidentApproved === true, editing: !!doc.to }), action: documentAction(doc, context) })) }))
}
