import { INCIDENT_FIELD, isIncidentRow } from './incidentReport'
import { RCA_FIELD, RCA_PDF_FORM_VERSION } from './reportFields'
import { ROLE } from './role'
import { hasReportValue, reportReviewScope } from './reportReview'
import { capaResultGroups } from './qaCapaResult'
import { planField } from './capaPlanFields'
import { rcaReportPatch, RCA_REPORT_STATUS } from './rcaReportData'

export const FIELD_REVIEW = { FILLED: '채움', NEEDED: '검토 필요' }
export const FIELD = {
  LINKED_CAUSE: 'capa.linkedCause', ACTION: 'capa.action', SCOPE: 'capa.scope', NOTE: 'capa.note',
  METHOD: 'capa.method', OBSERVATION: 'capa.observation', PERIOD: 'capa.period', CRITERIA: 'capa.criteria', DECISION: 'capa.decision', REASON: 'capa.reason',
  SITE: 'completion.site', DETAIL: 'completion.detail', ROOT_TRACE: 'completion.rootTrace', EVIDENCE: 'completion.evidence', CAPA: 'completion.capa', DISPOSITION: 'completion.disposition', QA: 'completion.qa',
  PROBLEM: 'rca.problem', SIX: 'rca.six', OTHER: 'rca.other', RECORDS: 'rca.records', ROOT: 'rca.root', WHY: 'rca.why', LIMITS: 'rca.limits',
}
const SOURCE_TYPES = ['incident', 'rca']
export function reportSourceReadOnly(actor, type) {
  return actor === ROLE.QUALITY ? SOURCE_TYPES.includes(type) : actor === ROLE.PROCESS && ['capa', 'completion'].includes(type)
}
export function fieldReviewScope(report, actor, type, context = '') {
  return report?.id ? JSON.stringify([actor, type, report.id]) : reportReviewScope(report, type, actor, context)
}
export function reportReviewVisible(actor, type, finished, show = true) {
  return show && canEditReportField(actor, type, finished, FIELD_REVIEW.NEEDED)
}
const location = (section, key) => JSON.stringify([section, key])
export const tableFieldKey = (section, table, row, column) => JSON.stringify([section, table, row, column])
function causeFields(source) {
  return capaResultGroups(source).flatMap(cause => [
    { key: `${cause.causeId} 근본원인`, field: FIELD.LINKED_CAUSE },
    ...cause.actions.flatMap(action => [
      { key: `${cause.causeId} ${action.label} 조치 계획`, field: FIELD.ACTION },
      { key: `${cause.causeId} ${action.label} 적용 범위`, field: FIELD.SCOPE },
      { key: `${cause.causeId} ${action.label} 이행 결과`, field: FIELD.ACTION },
    ]),
  ])
}
function capaFields(report, source) {
  if (report.capaPlanOnly) return new Map(report.sections.flatMap(s => s.rows.filter(row => {
    try { return !!row.planKey && !!planField(row.planKey) } catch { return false }
  }).map(row => [location(s.no, row.k), FIELD.ACTION])))
  const fields = new Map(), put = (no, key, field) => fields.set(location(no, key), field)
  for (const item of causeFields(source)) {
    if (item.field !== FIELD.ACTION || !item.key.endsWith(' 이행 결과')) put(1, item.key, item.field)
  }
  for (const section of report.sections) for (const row of section.rows) {
    if (Object.values(FIELD).includes(row.fieldId) && row.fieldId.startsWith('capa.')) put(section.no, row.k, row.fieldId)
  }
  for (const [key, field] of Object.entries({
    '연계 원인 / 위험': FIELD.LINKED_CAUSE, '조치 내용': FIELD.ACTION, '적용 범위': FIELD.SCOPE,
    '비고': FIELD.NOTE, '평가 지표 / 방법': FIELD.METHOD, '관찰 범위 / 데이터': FIELD.OBSERVATION,
    '관찰기간 / 주기': FIELD.PERIOD, '사전 합격기준': FIELD.CRITERIA, '유효성 판정': FIELD.DECISION, '판정 근거': FIELD.REASON,
  })) put(key === '비고' ? 2 : [FIELD.LINKED_CAUSE, FIELD.ACTION, FIELD.SCOPE].includes(field) ? 1 : 3, key, field)
  for (const [key, field] of Object.entries({ '정상 비교 배치': FIELD.OBSERVATION, '정상 비교 수율': FIELD.OBSERVATION,
    '수율 하한': FIELD.CRITERIA, '종합 판정': FIELD.DECISION, '평가 근거 요약': FIELD.REASON })) put(3, key, field)
  return fields
}
function rcaFields(report) {
  const fields = new Map()
  for (const section of report.sections) for (const row of section.rows) {
    // 목차 번호는 기존 저장 양식의 식별자다. 실제 존재하는 행만 분류하며 원인을 생성하지 않는다.
    const field = report.rcaFormVersion === RCA_PDF_FORM_VERSION ? ({ [RCA_FIELD.PROBLEM]: FIELD.PROBLEM, [RCA_FIELD.OTHER]: FIELD.OTHER, [RCA_FIELD.RECORDS]: FIELD.RECORDS, [RCA_FIELD.ROOT]: FIELD.ROOT, [RCA_FIELD.REASON]: FIELD.ROOT, [RCA_FIELD.WHY]: FIELD.WHY, [RCA_FIELD.LIMITS]: FIELD.LIMITS })[row.fieldId] : ({ 2: FIELD.PROBLEM, 3: FIELD.SIX, 4: FIELD.ROOT, 5: FIELD.WHY, 6: FIELD.LIMITS })[section.no]
    if (field) fields.set(location(section.no, row.k), field)
  }
  return fields
}
function completionFields(report, capa) {
  if (report.completionQaOnly) return new Map([[location(5, '최종 처분 상태'), FIELD.DISPOSITION], [location(5, 'QA 최종 검토 의견'), FIELD.QA]])
  const fields = new Map(), source = capa?.source
  const put = (no, key, field) => fields.set(location(no, key), field)
  for (const section of source?.source?.incident?.sections ?? []) for (const row of section.rows) {
    const field = ({ '현장 점검 결과': FIELD.SITE, '발생 내용 상세': FIELD.DETAIL })[row.k]
    if (field) put(2, `${section.name} / ${row.k}`, field)
  }
  for (const section of source?.source?.report?.sections ?? []) for (const row of section.rows) {
    if ([4, 5].includes(section.no)) put(3, `${section.name} / ${row.k}`, FIELD.ROOT_TRACE)
    if (row.fieldId === RCA_FIELD.RECORDS || ['재현시험 조건', '재현시험 · 개방 대기', '재현시험 · 밀폐 대기', '배치 관측값', '확인된 사실', '작업실 습도', '타정 조건', '설비·설정 기록'].includes(row.k)) put(3, `${section.name} / ${row.k}`, FIELD.EVIDENCE)
  }
  for (const item of causeFields(source)) for (const section of capa?.report?.sections ?? []) {
    if (item.field === FIELD.ACTION) put(4, `${section.name} / ${item.key}`, FIELD.CAPA)
    if (item.field === FIELD.LINKED_CAUSE) put(4, `${section.name} / ${item.key}`, FIELD.ROOT_TRACE)
  }
  put(5, 'QA 최종 검토 의견', FIELD.QA)
  for (const [key, field] of Object.entries({ '현장 점검 결과': FIELD.SITE, '발생 내용 상세': FIELD.DETAIL,
    '근본 원인 추적': FIELD.ROOT_TRACE, '데이터/기록 근거': FIELD.EVIDENCE, '시정 및 예방조치 내용': FIELD.CAPA,
    '최종 처분 상태': FIELD.DISPOSITION, 'QA 검토 의견 및 종결 승인': FIELD.QA })) {
    put(({ [FIELD.SITE]: 2, [FIELD.DETAIL]: 2, [FIELD.ROOT_TRACE]: 3, [FIELD.EVIDENCE]: 3, [FIELD.CAPA]: 4, [FIELD.DISPOSITION]: 4, [FIELD.QA]: 5 })[field], key, field)
  }
  return fields
}
export function reportFieldPolicy(report, actor, type, source) {
  if (!report || reportSourceReadOnly(actor, type)) return { rows: new Map(), cells: new Map() }
  if (report.realRcaReport) return { serverRca: true, rows: new Map(report.sections.flatMap(s => s.rows
    .filter(row => actor === ROLE.PROCESS && type === 'rca' && report.serverRcaReport.can_edit === true && report.serverRcaReport.status === RCA_REPORT_STATUS.WRITING && row.serverField?.writable === true && ['editable', 'edited'].includes(row.serverField.state))
    .map(row => [location(s.no, row.k), row.serverField.key]))), cells: new Map(), figures: new Set() }
  const rows = actor === ROLE.PROCESS && type === 'incident' ? new Map(report.sections.flatMap(s => s.rows.filter(r => isIncidentRow(s.no, r.k)).map(r => [location(s.no, r.k), INCIDENT_FIELD.KEY])))
    : actor === ROLE.PROCESS && type === 'rca' ? rcaFields(report)
    : actor === ROLE.QUALITY && type === 'capa' ? capaFields(report, source)
      : actor === ROLE.QUALITY && type === 'completion' ? completionFields(report, source) : new Map()
  const cells = new Map()
  // 비교 표의 지표 칸과 조치 전후 관찰 값만 대응한다. 증감·증빙·문서 연결은 일괄 지정하지 않는다.
  if (actor === ROLE.QUALITY && type === 'capa') for (const [ti, table] of (report.sections.find(s => s.no === 3)?.tables ?? []).entries()) {
    if (!['타정 수율 비교', ...(source?.plan?.causes ?? []).map(c => `${c.id} 관련 지표`)].includes(table.title)) continue
    for (const [ri, row] of table.rows.entries()) for (const ci of [0, 1, 2]) if (ci < row.length) cells.set(tableFieldKey(3, ti, ri, ci), ci === 0 ? FIELD.METHOD : FIELD.OBSERVATION)
  }
  return { rows, cells, figures: actor === ROLE.PROCESS && type === 'rca' ? new Set((report.sections.find(s => s.no === 3)?.figures ?? []).map(f => figureFieldKey(3, f.id))) : new Set() }
}
export function canEditReportField(actor, type, finished, state) {
  return !finished && (actor === ROLE.PROCESS && ['incident', 'rca'].includes(type) || actor === ROLE.QUALITY && ['capa', 'completion'].includes(type)) && state === FIELD_REVIEW.NEEDED
}
export const rowPolicyField = (policy, section, key) => policy.rows.get(location(section, key))
export function policyRowReview(row, section, policy, scope) {
  const specified = !!rowPolicyField(policy, section, row.k)
  if (policy.serverRca) return specified ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED
  const confirmed = !!scope && row.review?.scope === scope && row.review.value === row.v
  return specified && (rowPolicyField(policy, section, row.k) === INCIDENT_FIELD.KEY || !confirmed) ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED
}
export function policyCellReview(report, section, table, row, column, policy, scope) {
  const key = tableFieldKey(section, table, row, column), value = JSON.stringify(report.sections.find(s => s.no === section)?.tables?.[table]?.rows[row]?.[column])
  const proof = report.fieldReviews?.[key]
  return policy.cells.has(key) && !(scope && proof?.scope === scope && proof.value === value) ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED
}
export function policySectionFilled(report, section, policy, scope) {
  return (section.figures ?? []).every(figure => policyFigureReview(report, section.no, figure, policy, scope) === FIELD_REVIEW.FILLED) && section.rows.every(row => policyRowReview(row, section.no, policy, scope) === FIELD_REVIEW.FILLED) &&
    (section.tables ?? []).every((table, ti) => table.rows.every((row, ri) => row.every((_, ci) => policyCellReview(report, section.no, ti, ri, ci, policy, scope) === FIELD_REVIEW.FILLED)))
}
export function editTableField(report, { section, table, row, column, value }) {
  const cells = report.sections.find(s => s.no === section)?.tables?.[table]?.rows[row]
  if (!cells || cells[column] === value) return
  const key = tableFieldKey(section, table, row, column)
  report.fieldEdits = { ...report.fieldEdits, [key]: report.fieldEdits?.[key] ?? { originalValue: cells[column] } }
  cells[column] = value
  if (report.fieldReviews) delete report.fieldReviews[key]
}
export function confirmTableField(report, { section, table, row, column }, scope) {
  const cell = report.sections.find(s => s.no === section)?.tables?.[table]?.rows[row]?.[column]
  if (!scope || !hasReportValue(typeof cell === 'string' ? cell : String(cell ?? ''))) return false
  const key = tableFieldKey(section, table, row, column)
  report.fieldReviews = { ...report.fieldReviews, [key]: { scope, value: JSON.stringify(cell) } }
  return true
}
export const figureFieldKey = (section, id) => JSON.stringify([section, 'figure', id])
export const figureValue = figure => JSON.stringify([figure.id, figure.sourceHash, figure.alt, figure.nodes, figure.links])
export function policyFigureReview(report, section, figure, policy, scope) {
  const key = figureFieldKey(section, figure.id), proof = report.fieldReviews?.[key]
  return policy.figures?.has(key) && !(scope && proof?.scope === scope && proof.value === figureValue(figure)) ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED
}
export function confirmFigureField(report, section, id, scope) {
  const figure = report.sections.find(s => s.no === section)?.figures?.find(f => f.id === id)
  if (!figure || !scope) return false
  report.fieldReviews = { ...report.fieldReviews, [figureFieldKey(section, id)]: { scope, value: figureValue(figure) } }
  return true
}
export function applyTableFieldReviews(original, edited, next, scope = original.id) {
  for (const [key, proof] of Object.entries(edited.fieldReviews ?? {})) {
    if (JSON.stringify(proof) === JSON.stringify(original.fieldReviews?.[key])) continue
    const [section, table, row, column] = JSON.parse(key)
    if (table === 'figure') {
      if (proof?.scope !== scope || !confirmFigureField(next, section, row, scope) || next.fieldReviews[key].value !== proof.value) throw new Error('그림 확인 범위와 최신 원문을 확인해 주세요')
      continue
    }
    if (key !== tableFieldKey(section, table, row, column) || proof?.scope !== scope ||
      !confirmTableField(next, { section, table, row, column }, scope) || next.fieldReviews[key].value !== proof.value) throw new Error('항목 확인 범위와 최신 본문을 확인해 주세요')
  }
}

export function applyPolicyEdits(original, edited, { actor, type, source, scope = fieldReviewScope(original, actor, type), complete = false, finished = false, visibleFields, session }) {
  if (original.realRcaReport) { rcaReportPatch(original, edited, { ...session, actor, ready: !finished && session?.ready === true }); return JSON.parse(JSON.stringify(edited)) }
  const next = JSON.parse(JSON.stringify(original)), policy = reportFieldPolicy(original, actor, type, source)
  if (finished || !canEditReportField(actor, type, false, FIELD_REVIEW.NEEDED)) {
    if (JSON.stringify(original) !== JSON.stringify(edited)) throw new Error('잠긴 보고서는 변경할 수 없습니다')
    return next
  }
  for (const section of next.sections) {
    const input = edited.sections.find(s => s.no === section.no)
    if (!input || input.rows.length !== section.rows.length) throw new Error('보고서 항목 구성을 변경할 수 없습니다')
    for (const [index, row] of section.rows.entries()) {
      const value = input.rows[index].v
      const state = policyRowReview(row, section.no, policy, scope)
      if (typeof value !== 'string' || value !== row.v && !canEditReportField(actor, type, finished, state)) throw new Error('잠긴 보고서 항목은 변경할 수 없습니다')
      if (value !== row.v) { row.editedFrom ??= row.v; row.v = value; delete row.review }
      const proof = input.rows[index].review
      if (proof?.scope === scope && proof.value === value) row.review = { scope, value }
      if (complete && (!visibleFields || visibleFields.has(location(section.no, row.k))) && !row.v.trim() && (original.sections.find(s => s.no === section.no).rows[index].v.trim() || row.editedFrom?.trim() || row.kind !== 'record')) throw Object.assign(new Error(`${row.k}: 필수 내용을 입력해 주세요`), { section: section.no, key: row.k })
    }
    for (const [ti, table] of (section.tables ?? []).entries()) for (const [ri, cells] of table.rows.entries()) for (const [ci, value] of cells.entries()) {
      const incoming = input.tables?.[ti]?.rows?.[ri]?.[ci]
      if (JSON.stringify(value) === JSON.stringify(incoming)) continue
      if (!canEditReportField(actor, type, finished, policyCellReview(original, section.no, ti, ri, ci, policy, scope)) || typeof incoming !== 'string') throw new Error('잠긴 표 항목은 변경할 수 없습니다')
      editTableField(next, { section: section.no, table: ti, row: ri, column: ci, value: incoming })
    }
  }
  applyTableFieldReviews(original, edited, next, scope)
  return next
}
