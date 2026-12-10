import { ROLE } from './role'
import { incidentOpened, incidentRouteQuery, readIncidentQuery } from './incidentQuery'
import { capaIncidentTarget } from './capaFinalReportNavigation'

const modes = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(value => value.trim()))
const destinations = { capa: { key: 'capaReport', suffix: 'report' }, completion: { key: 'completionReport', suffix: 'completion' } }
const id = value => Number.isSafeInteger(value) && value > 0
const text = value => typeof value === 'string' && value.trim().length > 0
const copyContext = query => incidentRouteQuery(readIncidentQuery(query), incidentOpened(query))

function linkedDocument(row, document) {
  const incident = row.incident, reference = document.reference
  if (!incident || !reference || !destinations[reference.kind] || !modes.has(destinations[reference.kind].key)) return null
  if (!id(incident.incidentId) || reference.incidentId !== incident.incidentId || row.id !== `incident:${incident.incidentId}` ||
      reference.available !== true || !text(reference.documentNo) || document.number !== reference.documentNo ||
      !text(incident.productCode) || !text(incident.batchNo) || !Array.isArray(incident.documents)) return null
  const matches = incident.documents.filter(item => item.kind === reference.kind)
  return matches.length === 1 && matches[0].available === true && matches[0].documentNo === reference.documentNo ? reference : null
}

function withDocumentTarget(row, document, owner, query) {
  if (document.action) return document
  const reference = linkedDocument(row, document)
  if (!reference) return document
  const incident = row.incident
  // personId records the source owner; the existing destination does not validate it on return.
  const origin = { personId: owner.personId, incidentId: incident.incidentId, path: '/qa/reports', query: copyContext(query) }
  const to = capaIncidentTarget(incident.incidentId, destinations[reference.kind].suffix,
    { code: incident.productCode, batch: incident.batchNo, docNo: reference.documentNo }, { qaReportOrigin: origin })
  return { ...document, action: { to, label: `${document.kindLabel} ${reference.documentNo} 열기` } }
}

export function reportListDocumentTargets(rows, { owner, path, query = {} }) {
  if (path !== '/qa/reports' || owner?.role !== ROLE.QUALITY || !id(owner.personId) || !Number.isSafeInteger(owner.version) || owner.version < 0) return rows
  return rows.map(row => {
    if (!Array.isArray(row.documents)) return row
    const documents = row.documents.map(document => withDocumentTarget(row, document, owner, query))
    return documents.some((document, index) => document !== row.documents[index]) ? { ...row, documents } : row
  })
}
