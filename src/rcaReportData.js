import { reportEvidenceText, reportValueText } from './reportEvidence'
import { ROLE } from './role'

export const RCA_REPORT_STATUS = { WRITING: 'RCA 보고서 작성 중', REVIEW: 'RCA 보고서 검토 중' }
const FIELD_STATES = new Set(['editable', 'edited'])
const LABELS = { department: '조사 부서', investigation_scope: '조사 범위', observed_problem: '관찰된 문제', five_why: '5 Why 요약', limitations: '조사 한계', other_hypotheses: '기타 가설', evidence_ref: '근거 자료' }
const clone = value => JSON.parse(JSON.stringify(value))
const text = reportValueText
const requireContract = condition => { if (!condition) throw new Error('RCA 보고서 응답과 문서 식별자를 확인해 주세요') }
export function rcaReportIncidentId(value) {
  requireContract(/^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)))
  return Number(value)
}
export function assertRcaReportIdentity(body, identity) {
  requireContract(body?.incident_id === rcaReportIncidentId(identity.incidentId) && Number.isSafeInteger(body.rca_id) && body.rca_id > 0)
  for (const key of ['incident_no', 'rca_no', 'product_code', 'batch_no', 'status', 'status_label']) requireContract(typeof body[key] === 'string' && !!body[key])
  for (const [expected, actual] of [[identity.incidentNo, body.incident_no], [identity.docNo, body.rca_no], [identity.rcaId, body.rca_id], [identity.code, body.product_code], [identity.batch, body.batch_no]]) {
    requireContract(expected == null || String(expected) === String(actual))
  }
  requireContract(Array.isArray(body.documents) && body.sections?.basic?.rca_no === body.rca_no)
  for (const document of body.documents.filter(item => item.kind === 'rca')) requireContract(document.document_no == null || document.document_no === body.rca_no)
}
function fieldRow(label, field, expectedKey, writable = true, extra = {}) {
  requireContract(field && field.key === expectedKey && (field.value === null || typeof field.value === 'string'))
  return { k: label, v: field.value ?? '', emptyText: '기록 없음', kind: 'record', serverField: { ...clone(field), writable },
    ...(/:adoption_evidence$/.test(expectedKey) || expectedKey === 'evidence_ref' ? { evidenceValue: true } : {}), ...extra }
}
const record = (k, value) => ({ k, v: text(value), kind: 'record' })
function section(no, name, rows, tables = [], filled = false) { return { no, name, rows, tables, filled } }
function fishboneTables(fishbone) {
  requireContract(Array.isArray(fishbone?.categories))
  return fishbone.categories.map(category => {
    requireContract(Array.isArray(category.hypotheses))
    return { title: category.category_6m, columns: ['가설 코드', '제목', '가설', '판정', '주요 값', '우선순위', '점수', '판정 근거'],
      rows: category.hypotheses.map(h => [h.code, h.title, h.statement, h.review_status, h.key_value, h.priority, h.score, h.rationale].map(text)) }
  })
}
function rootRows(root) {
  requireContract(Array.isArray(root?.items))
  return root.items.flatMap(item => {
    requireContract(Number.isSafeInteger(item.cause_no) && item.cause_no > 0 && typeof item.label === 'string')
    return [{ ...record(`${item.label} 범주 및 가설`, [text(item.category_6m), text(item.hypothesis_code)].join(' / ')), causeId: item.label },
      fieldRow(`${item.label} 근본원인`, item.cause_desc, `root_cause:${item.cause_no}:cause_desc`, true, { causeId: item.label }),
      fieldRow(`${item.label} 채택 이유 및 검증 근거`, item.adoption_evidence, `root_cause:${item.cause_no}:adoption_evidence`, false, { causeId: item.label })]
  })
}
function whyTables(fiveWhy) {
  requireContract(Array.isArray(fiveWhy?.chains))
  return fiveWhy.chains.map(chain => {
    requireContract(Array.isArray(chain.whys))
    return { title: [chain.hypothesis_code, text(chain.title), text(chain.category_6m), chain.review_status].join(' / '), rcaWhyTable: true,
      columns: ['단계', '질문', '답변', '확인', '근거'], rows: chain.whys.map(why => [text(why.seq), text(why.question), text(why.answer), text(why.confirmation), reportEvidenceText(why.evidence)]) }
  })
}
export function readRcaReport(body, identity) {
  assertRcaReportIdentity(body, identity)
  for (const key of ['can_edit', 'can_submit', 'can_approve']) requireContract(typeof body[key] === 'boolean')
  requireContract(Array.isArray(body.missing_fields) && Number.isInteger(body.unconfirmed_count))
  const s = body.sections, basic = s.basic, unknown = s.undetermined
  const report = { id: `rca-report:${body.incident_id}:${body.rca_id}`, realRcaReport: true, incidentId: body.incident_id, rcaId: body.rca_id,
    incidentNo: body.incident_no, docNo: body.rca_no, code: body.product_code, batch: body.batch_no, type: 'RCA 보고서', title: 'RCA 보고서',
    status: body.status_label, serverRcaReport: clone(body), sections: [
      section(1, '조사 기본정보', [record('RCA 문서번호', basic.rca_no), fieldRow(LABELS.department, basic.department, 'department'),
        record('조사 담당자', basic.investigator?.person_name), { ...record('조사 시작', basic.started_at), fieldId: 'rca.start' }, { ...record('조사 종료', basic.ended_at), fieldId: 'rca.end' },
        fieldRow(LABELS.investigation_scope, basic.investigation_scope, 'investigation_scope'), record('사건번호', body.incident_no), record('공정', body.process_name)], [], basic.filled),
      section(2, '관찰된 문제', [fieldRow(LABELS.observed_problem, s.observed_problem.observed_problem, 'observed_problem')], [], s.observed_problem.filled),
      section(3, '특성요인도 및 6M', [record('특성요인도', s.fishbone?.fishbone_image_url)], fishboneTables(s.fishbone)),
      section(4, '채택된 근본원인', rootRows(s.root_causes), [], s.root_causes.filled),
      section(5, '가설별 5 Why', [fieldRow(LABELS.five_why, s.five_why?.summary, 'five_why')], whyTables(s.five_why)),
      section(6, '조사 한계 및 기타 가설', ['limitations', 'other_hypotheses', 'evidence_ref'].map(key => fieldRow(LABELS[key], unknown?.[key], key))),
    ] }
  const keys = report.sections.flatMap(item => item.rows.filter(row => row.serverField).map(row => row.serverField.key))
  requireContract(new Set(keys).size === keys.length)
  return report
}
export function canEditRcaReport(report, session) {
  return !!report?.realRcaReport && session?.ready === true && Number.isSafeInteger(session.personId) && session.personId > 0 && session.actor === ROLE.PROCESS &&
    report.serverRcaReport.can_edit === true && report.serverRcaReport.status === RCA_REPORT_STATUS.WRITING
}
export function canSubmitRcaReport(report, session) {
  return canEditRcaReport(report, session) && report.serverRcaReport.can_submit === true
}
export function canApproveRcaReport(report, session) {
  return !!report?.realRcaReport && session?.ready === true && Number.isSafeInteger(session.personId) && session.personId > 0 && session.actor === ROLE.QUALITY &&
    report.serverRcaReport.can_approve === true && report.serverRcaReport.status === RCA_REPORT_STATUS.REVIEW
}
export function rcaReportRowEditable(report, row, session) {
  return canEditRcaReport(report, session) && row?.serverField?.writable === true && FIELD_STATES.has(row.serverField.state)
}
export function rcaReportFields(report) { return report?.sections.flatMap(s => s.rows.filter(r => r.serverField)) ?? [] }
const presentationKeys = new Set(['first', 'displayLabel', 'editedFrom', 'review'])
function payloadShape(report) {
  return JSON.stringify(report, function (key, value) { return this?.serverField && presentationKeys.has(key) ? undefined : value })
}
function validateField(key, value) {
  if (value !== null && typeof value !== 'string') throw new Error('입력 값은 문자열 또는 빈 값이어야 합니다')
  if (key === 'department' && value != null && [...value].length > 50) throw new Error('조사 부서는 50자 이내로 입력해 주세요')
  if (/^root_cause:/.test(key) && !value?.trim()) throw new Error('근본원인 내용은 비울 수 없습니다')
}
export function rcaReportPatch(base, edited, session) {
  if (!canEditRcaReport(base, session)) throw new Error('현재 계정과 보고서의 편집 권한을 확인해 주세요')
  const checked = clone(base), fields = {}
  for (const s of checked.sections) for (const row of s.rows) {
    const incoming = edited?.sections?.find(part => part.no === s.no)?.rows.find(item => item.k === row.k)
    if (!incoming || row.v === incoming.v) continue
    if (!rcaReportRowEditable(base, row, session)) throw new Error('잠긴 보고서 항목은 변경할 수 없습니다')
    validateField(row.serverField.key, incoming.v)
    fields[row.serverField.key] = incoming.v
    row.v = incoming.v
  }
  if (payloadShape(checked) !== payloadShape(edited)) throw new Error('보고서의 기록 및 식별자는 변경할 수 없습니다')
  if (Object.keys(fields).length > 50) throw new Error('한 번에 저장할 항목은 50개 이하여야 합니다')
  return { fields }
}
export function rcaReportMissing(report, fields = report?.serverRcaReport?.missing_fields ?? []) {
  return fields.map(key => {
    const section = report?.sections.find(s => s.rows.some(row => row.serverField?.key === key))
    const row = section?.rows.find(row => row.serverField?.key === key)
    return { label: LABELS[key] ?? (key === 'qa_id' ? '품질 담당자 지정이 필요합니다' : key === 'root_causes' ? '채택된 근본원인이 필요합니다' : '서버 필수 항목을 확인해 주세요'),
      section: row ? section.no : undefined, key: row?.k }
  })
}
