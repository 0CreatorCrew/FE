import { INCIDENT_FIELD } from './incidentReport'
import { ROLE } from './role'

export const copyIncident = value => JSON.parse(JSON.stringify(value))
const MISSING = '기록 없음'
const text = value => value == null ? MISSING : String(value)
const measure = (value, unit) => value == null ? MISSING : `${value}${unit}`
const time = value => value == null ? MISSING : value.replace('T', ' ')
const period = (from, to) => `${time(from)} ~ ${time(to)}`
const person = value => value == null ? MISSING : value.person_name ?? MISSING
const row = (k, v, field) => ({ k, v, kind: 'record', ...(field ? { serverField: field } : {}) })
const section = (no, name, source, rows) => ({ no, name, filled: source.filled, rows })
export const incidentAssessment = report => report?.sections.find(s => s.no === INCIDENT_FIELD.SECTION)?.rows.find(r => r.k === INCIDENT_FIELD.KEY)
const EDIT_STATUSES = new Set(['발생보고서 작성 중', '발생보고서 확인 중'])
export const canEditServerIncident = (report, actor) => actor === ROLE.PROCESS && report?.serverIncident?.can_edit === true &&
  report.serverIncident.approved_at == null && EDIT_STATUSES.has(report.serverIncident.status)
// 승인 후 can_approve=true는 RCA 재실행 권한일 수 있다. 이번 단위는 최초 승인만 연다.
export const canApproveServerIncident = (report, actor) => actor === ROLE.PROCESS && report?.realIncident === true &&
  report.serverIncident?.can_approve === true && report.serverIncident.approved_at == null && !report.incidentApproved

export function requireIncidentId(value) {
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw new Error('서버 사건 식별자를 확인해 주세요')
  return Number(value)
}
export function assertIncidentIdentity(body, identity) {
  const basic = body?.sections?.basic
  if (!Number.isSafeInteger(body?.incident_id) || requireIncidentId(body.incident_id) !== requireIncidentId(identity.incidentId) ||
      !basic || typeof basic.product_code !== 'string' || typeof basic.batch_no !== 'string' || !body.incident_no) throw new Error('발생보고서 응답을 확인해 주세요')
  for (const [expected, actual] of [[identity.code, basic.product_code], [identity.batch, basic.batch_no], [identity.docNo, body.incident_no]]) {
    if (expected != null && String(expected) !== String(actual)) throw new Error('선택한 사건·제품·배치·문서가 일치하지 않습니다')
  }
  const document = body.documents?.find(item => item.kind === 'incident')
  if (document?.document_no != null && document.document_no !== body.incident_no) throw new Error('발생보고서 문서번호가 일치하지 않습니다')
}
function basicSection(b) {
  return section(1, '기본 정보', b, [row('발생 일시', period(b.occurred_from, b.occurred_to)), row('최초 발견 일시', time(b.discovered_at)),
    row('보고 일시', time(b.reported_at)), row('보고자', person(b.reporter)), row('대상 제품', `Code ${b.product_code}, ${text(b.product_name)}`),
    row('배치 번호', text(b.batch_no)), row('발생 공정', text(b.process_name)), row('설비명 (번호)', text(b.equipment_name)),
    row('발생 유형', text(b.incident_type_label)), row('관할 부서', text(b.department))])
}
function occurrenceSection(o) {
  return section(2, '발생 및 수율 상세 내용', o, [row('대상 수율', measure(o.actual_yield_pct, '%')),
    row('비교 배치 / 평균 수율', `${text(o.compare_batch_count)}배치 / ${measure(o.compare_avg_yield, '%')}`),
    row('수율 차이', measure(o.yield_diff_pct, '%p')), row('현장 점검 결과', text(o.field_check_result)), row('발생 내용 상세', text(o.occurrence_detail))])
}
function basisSection(o, y) {
  const limits = `${measure(y.yield_lower_limit, '%')} ~ ${measure(y.yield_upper_limit, '%')}`
  return section(3, '수율 산정 기준 및 판정', y, [row('투입 질량', measure(o.input_mass_kg, ' kg')), row('회수 질량', measure(o.recovered_mass_kg, ' kg')),
    row('공정 경계', text(y.process_boundary)), row('적용 허용범위', limits), row('수율 허용범위 판정', text(y.judgment))])
}
function actionSection(a) {
  return section(5, '초기 조치 및 담당자, 실시 현황', a, [row('초기 조치 내용', text(a.initial_action)), row('담당자', person(a.initial_action_person)),
    row('실시 일시', period(a.initial_action_from, a.initial_action_to)), row('완료 여부', a.initial_action_done == null ? MISSING : a.initial_action_done ? '완료' : '진행 중'),
    row('제품 처분 상태', [a.disposition, a.disposition_note].filter(v => v != null && v !== '').join(', ') || MISSING)])
}
export function readIncidentReport(body, identity) {
  assertIncidentIdentity(body, identity)
  const { basic: b, occurrence: o, yield_basis: y, quality_impact: q, initial_action: a } = body.sections
  if (![b, o, y, q, a].every(s => s && typeof s.filled === 'boolean') || typeof body.can_edit !== 'boolean' || typeof body.can_approve !== 'boolean') throw new Error('발생보고서 권한과 절 응답을 확인해 주세요')
  if (q.initial_assessment != null && typeof q.initial_assessment !== 'string') throw new Error('발생보고서 편집 값의 응답을 확인해 주세요')
  return {
    realIncident: true, incidentId: body.incident_id, docNo: body.incident_no, code: b.product_code, batch: b.batch_no,
    title: '발생 보고서', type: b.incident_type_label, status: body.status_label, doneLabel: body.status_label,
    incidentApproved: body.approved_at != null, serverIncident: copyIncident(body),
    sections: [basicSection(b), occurrenceSection(o), basisSection(o, y),
      section(4, '제품 품질 영향 평가', q, [{ ...row(INCIDENT_FIELD.KEY, q.initial_assessment ?? '', 'initial_assessment'), emptyText: q.initial_assessment == null ? MISSING : '' }]), actionSection(a)],
  }
}
export function incidentReportPatch(base, edited, actor) {
  if (!base?.realIncident || !edited?.realIncident) throw new Error('실제 서버 조회 원본이 필요합니다')
  if (!canEditServerIncident(base, actor)) throw new Error('발생보고서 편집 권한이 없거나 잠긴 상태입니다')
  const expected = copyIncident(base), incoming = incidentAssessment(edited)
  if (typeof incoming?.v !== 'string') throw new Error('발생보고서 편집 항목을 확인해 주세요')
  const value = incoming.v
  const originalRow = incidentAssessment(expected)
  originalRow.v = value
  // 편집기가 붙인 표시·편집 이력만 제외하고 잠긴 값과 서버 메타데이터를 대조한다.
  const clean = report => {
    for (const s of report.sections) for (const r of s.rows) { delete r.first; delete r.displayLabel; delete r.editedFrom; delete r.review }
    return JSON.stringify(report)
  }
  if (clean(expected) !== clean(copyIncident(edited))) throw new Error('잠긴 발생보고서 항목과 구성은 변경할 수 없습니다')
  return value === incidentAssessment(base).v ? {} : { initial_assessment: value }
}
