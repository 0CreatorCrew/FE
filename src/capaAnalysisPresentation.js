import { capaCauseHeading } from './capaCauseHeading'

const invalid = () => { throw new Error('CAPA 사례·문서 근거 응답 형식을 확인해 주세요') }
const text = value => typeof value === 'string' && value.length ? value : invalid()
const nullable = value => value === null || typeof value === 'string' ? value : invalid()
const array = value => Array.isArray(value) ? value : invalid()
const id = value => Number.isSafeInteger(value) && value > 0 ? value : invalid()
function responseList(data, key) {
  return Object.hasOwn(data, key) ? { items: array(data[key]), missing: false } : { items: [], missing: true }
}
function similarCase(value) {
  const incidentId = id(value.incident_id), code = text(value.product_code), batch = text(value.batch_no)
  return { no: String(incidentId), incidentId, code, batch, label: `Code ${code}, Batch ${batch}`,
    capaNo: nullable(value.capa_no), matchedCategories: array(value.matched_categories).map(text),
    causes: array(value.root_causes).map(cause => ({ id: text(cause.label), title: text(cause.category_6m), text: text(cause.cause_desc) })),
    actionRows: array(value.actions).map(action => ({ id: text(action.action_id), type: text(action.action_type), cause: text(action.cause_label),
      content: text(action.action_desc), scope: text(action.scope), reason: nullable(action.rationale) })) }
}
function documentEvidence(value) {
  const source = text(value.source)
  if (!['sop', 'kgmp'].includes(source) || typeof value.reference !== 'boolean') invalid()
  const title = text(value.document), key = text(value.chunk_id), location = nullable(value.location), quote = nullable(value.excerpt)
  const actionIds = array(value.action_ids).map(text)
  return { id: key, label: `${source === 'sop' ? 'SOP' : 'KGMP'} ${title}${value.reference ? ' (참고 사례)' : ''}`,
    title, source, location, quote, actionIds, reference: value.reference, excerptOnly: true }
}
export function capaAnalysisRecord(data) {
  const cases = responseList(data, 'similar_cases'), documents = responseList(data, 'document_evidence')
  const similar = { cases: cases.items.map(similarCase) }, evidence = documents.items.map(documentEvidence)
  const plan = data.sections.plan
  const causes = plan.root_causes.map(cause => {
    const actions = plan.actions.filter(action => action.cause_label === cause.label).map(action => ({
      id: action.action_type === '시정조치' ? 'CA' : 'PA', actionId: action.action_id, content: action.action_desc,
      scope: action.scope ?? '기록 없음', reason: action.risk_desc ?? '기록 없음' }))
    return { id: cause.label, title: capaCauseHeading(cause.label, data, data.sourceRca,
      { real: true, code: data.report.code, no: data.report.batch, incident: { incident_id: data.incident_id } }), description: cause.cause_desc, actions,
      documents: evidence.filter(doc => doc.actionIds.some(key => actions.some(action => action.actionId === key))) }
  })
  return { real: true, incidentId: data.incident_id, identity: { code: data.report.code, batch: data.report.batch, docNo: data.capa_no },
    plan: { causes, similar, evidenceMissing: documents.missing, similarMissing: cases.missing,
      // 연결 조치가 없는 근거를 특정 원인에 임의로 붙이지 않는다.
      unlinkedDocuments: evidence.filter(doc => !causes.some(cause => cause.documents.includes(doc))) } }
}
