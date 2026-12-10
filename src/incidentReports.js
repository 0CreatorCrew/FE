import { reportDateTime } from './reportDateTime'
import { ApiError } from './http'
import { INCIDENT_CARD_STATUSES, INCIDENT_DISPLAY_STATUSES, INCIDENT_SERVER_ROLES, REPORT_KINDS, REPORT_TITLES } from './incidentQuery'
import { REPORT_LIST_ICON } from './reportListUi'
import { statusTone } from './status'
import { REAL_RCA_REPORT } from './rcaReportConfig'

const text = value => typeof value === 'string'
const id = value => Number.isSafeInteger(value) && value > 0
const count = value => Number.isSafeInteger(value) && value >= 0
const nullableText = value => value === null || text(value)
const requireContract = value => { if (!value) throw new ApiError(200, '서버 보고서 조회 응답 형식을 확인하지 못했습니다.', '') }
function readPage(body, read) {
  requireContract(body && Array.isArray(body.items) && count(body.total) && id(body.limit) && body.limit <= 100 && count(body.offset) && body.items.length <= body.limit && body.total >= body.items.length)
  return { items: body.items.map(read), total: body.total, limit: body.limit, offset: body.offset }
}
function readDocument(document) {
  requireContract(document && REPORT_KINDS.includes(document.kind) && text(document.title) && nullableText(document.document_no) && text(document.status_label) && typeof document.available === 'boolean')
  return { kind: document.kind, title: REPORT_TITLES[document.kind], documentNo: document.document_no, status: document.status_label, available: document.available }
}
function readIncident(item) {
  requireContract(item && id(item.incident_id) && text(item.incident_no) && text(item.incident_type) && text(item.incident_type_label) &&
    text(item.product_code) && text(item.product_name) && text(item.batch_no) && id(item.order_id) && Number.isSafeInteger(item.step_no) &&
    text(item.process_name) && text(item.status) && Object.hasOwn(INCIDENT_DISPLAY_STATUSES, item.display_status) &&
    text(item.updated_at) && typeof item.pending === 'boolean' && Array.isArray(item.documents))
  const owner = item.assignee
  requireContract(owner && text(owner.role) && (owner.person_id === null || id(owner.person_id)) && nullableText(owner.person_name))
  const documents = item.documents.filter(document => document && REPORT_KINDS.includes(document.kind)).map(readDocument)
  requireContract(new Set(documents.map(document => document.kind)).size === documents.length)
  return { incidentId: item.incident_id, incidentNo: item.incident_no, incidentType: item.incident_type, incidentTypeLabel: item.incident_type_label,
    productCode: item.product_code, productName: item.product_name, batchNo: item.batch_no, orderId: item.order_id, stepNo: item.step_no,
    processName: item.process_name, status: item.status, displayStatus: item.display_status, updatedAt: item.updated_at, pending: item.pending,
    assignee: { role: owner.role, personId: owner.person_id, name: owner.person_name }, documents }
}
export function readIncidentPage(body) {
  const page = readPage(body, readIncident)
  requireContract(new Set(page.items.map(item => item.incidentId)).size === page.items.length)
  return page
}
export function readIncidentSummary(body) {
  requireContract(body && (body.role === null || Object.values(INCIDENT_SERVER_ROLES).includes(body.role)) && count(body.total) && Array.isArray(body.cards))
  const cards = body.cards.map(card => {
    requireContract(card && Object.hasOwn(INCIDENT_CARD_STATUSES, card.key) && text(card.label) && count(card.pending) && count(card.total) && card.pending <= card.total)
    return { key: card.key, label: card.label, count: card.pending, total: card.total, statuses: [...INCIDENT_CARD_STATUSES[card.key]],
      icon: card.key.startsWith('rca') ? REPORT_LIST_ICON.SEARCH : REPORT_LIST_ICON.DOCUMENT }
  })
  requireContract(new Set(cards.map(card => card.key)).size === cards.length)
  return { role: body.role, total: body.total, cards }
}
export function readProductsPage(body) {
  return readPage(body, item => {
    requireContract(item && id(item.product_id) && text(item.product_code) && text(item.product_name))
    return { productId: item.product_id, code: item.product_code, name: item.product_name }
  })
}
export async function reportProductCatalog(read, options) {
  const items = []; let offset = 0, total = 0
  do {
    const page = await read({ limit: 100, offset }, options)
    requireContract(page.offset === offset && (page.items.length > 0 || page.total === 0))
    items.push(...page.items); total = page.total; offset += page.limit
  } while (offset < total)
  return items
}
function reportTarget(item, document, context, personId, quality) {
  return { path: `${quality ? '/qa' : ''}/reports/incidents/${item.incidentId}/${document.kind}`,
    state: { reportQueryTarget: { personId, incidentId: item.incidentId, incidentNo: item.incidentNo, kind: document.kind, documentNo: document.documentNo,
      batchNo: item.batchNo, productCode: item.productCode, orderId: item.orderId, stepNo: item.stepNo,
      returnTo: { path: quality ? '/qa/reports' : '/reports', query: context } } } }
}
export function incidentReportRows(page, context, personId, quality = false) {
  return (page?.items ?? []).map(item => ({ id: `incident:${item.incidentId}`, incident: item,
    label: `${item.incidentNo}, Batch ${item.batchNo}`, marker: item.incidentType === '수율 일탈' ? 'danger' : item.incidentType === '수율 이상' ? 'warn' : null, tone: statusTone(item.displayStatus),
    values: { incident_type: item.incidentTypeLabel, product: `Code ${item.productCode} ${item.productName}`, batch: item.batchNo,
      status: item.displayStatus, assignee: item.assignee.name || '기록 없음', updated_at: reportDateTime(item.updatedAt) },
    documents: item.documents.filter(document => typeof document.documentNo === 'string' && document.documentNo.trim().length > 0).map(document => ({ id: `${item.incidentId}:${document.kind}`, reference: { incidentId: item.incidentId, ...document },
      number: document.documentNo, kindLabel: document.title, status: document.status,
      action: document.available && (document.kind === 'incident' || REAL_RCA_REPORT && document.kind === 'rca' || !quality && ['capa', 'completion'].includes(document.kind)) ? { to: reportTarget(item, document, context, personId, quality), label: `${document.title} ${document.documentNo ?? ''} 열기` } : null })) }))
}
