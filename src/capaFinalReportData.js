import { requireCapaIncident, requireCapaAction } from './capaQueryData'

const fail = () => { throw new Error('CAPA 보고서 응답의 식별자·권한·본문을 확인해 주세요') }
const text = value => typeof value === 'string' && value.length ? value : fail()
const array = value => Array.isArray(value) ? value : fail()
const shown = value => value == null || value === '' ? '기록 없음' : String(value)
const person = value => shown(value?.person_name)
const rows = entries => entries.map(([k, v]) => ({ k, v: shown(v), kind: 'record' }))
const lines = (items, read) => items.map(item => `${item.action_id}: ${shown(read(item))}`).join('\n') || '기록 없음'
const section = (no, name, entries) => ({ no, name, rows: rows(entries) })
function envelope(value, id) {
  if (value?.incident_id !== requireCapaIncident(id)) fail()
  text(value.status); text(value.status_label)
  if (typeof value.can_edit !== 'boolean' || typeof value.can_approve !== 'boolean') fail()
  array(value.missing_fields); array(value.documents)
}
export function readCapaFinalReport(value, id) {
  envelope(value, id)
  requireCapaIncident(value.capa_id); text(value.capa_no)
  if (typeof value.can_approve_report !== 'boolean' || !(value.report_approved_at === null || typeof value.report_approved_at === 'string' && Number.isFinite(Date.parse(value.report_approved_at)))) fail()
  const { plan, tracking, effectiveness } = value.sections ?? {}
  if (!plan || !tracking || !effectiveness || plan.capa_no !== value.capa_no) fail()
  text(plan.product_code); text(plan.batch_no)
  array(plan.root_causes); array(plan.actions).forEach(action => requireCapaAction(action.action_id))
  array(tracking.actions).forEach(action => requireCapaAction(action.action_id))
  return { ...value, real: true, readOnly: true, report: capaDocument(value) }
}
function capaDocument(value) {
  const { plan: p, tracking: t, effectiveness: e } = value.sections
  return { id: `capa-incident:${value.incident_id}`, title: 'CAPA 보고서', docNo: value.capa_no, code: p.product_code, batch: p.batch_no,
    sections: [section(1, 'CAPA 조치 계획', [
      ['CAPA 번호', value.capa_no], ['CAPA 책임자', person(p.owner)], ['발생 보고서 번호', p.incident_no], ['RCA 번호', p.rca_no],
      ['계획 버전', p.plan_version], ['작성일', p.written_date], ['제품', `Code ${p.product_code}`], ['사건 배치', `Batch ${p.batch_no}`],
      ['조치 ID', lines(p.actions, a => a.action_id)], ['조치 유형', lines(p.actions, a => a.action_type)],
      ['연계 원인 / 위험', [p.root_causes.map(cause => `${cause.label} (${cause.category_6m}): ${cause.cause_desc}`).join('\n'), lines(p.actions, a => `${a.cause_label}: ${shown(a.risk_desc)}`)].filter(Boolean).join('\n')], ['조치 내용', lines(p.actions, a => a.action_desc)],
      ['적용 범위', lines(p.actions, a => a.scope)], ['조치 담당자', lines(p.actions, a => `${person(a.assignee)} / ${shown(a.department)}`)], ['완료기한', lines(p.actions, a => a.due_date)],
    ]), section(2, '실행 추적 및 이행 확인', [
      ['진행 상태', lines(t.actions, a => a.status)], ['상태 갱신일', lines(t.actions, a => a.status_updated_date)],
      ['실제 완료일', lines(t.actions, a => a.actual_done_date)], ['실행 증빙 참조', lines(t.actions, a => array(a.execution_evidence).join('\n'))], ['비고', lines(t.actions, a => a.remark)],
    ]), section(3, '유효성 평가 및 종결', [
      ['평가 지표 / 방법', lines(p.actions, a => a.eval_metric)], ['관찰 범위 / 데이터', lines(p.actions, a => a.eval_scope)],
      ['관찰기간 / 주기', lines(p.actions, a => a.eval_period)], ['사전 합격기준', lines(p.actions, a => a.acceptance_criteria)],
      ['유효성 판정', e.overall_judgment], ['평가일', e.approved_at == null ? null : `평가 승인: ${e.approved_at}`],
      // 이 GET에는 평가 근거 요약이 없다. 평가 의견을 판정 근거로 대신 쓰지 않는다.
      ['판정 근거', null],
    ])] }
}
export function readCapaCompletion(value, id) {
  envelope(value, id)
  text(value.completion_no)
  const { basic: b, yield_detail: y, causes: c, actions: a, qa_review: q } = value.sections ?? {}
  if (!b || !y || !c || !a || !q || b.completion_no !== value.completion_no) fail()
  text(b.product_code); text(b.batch_no); array(c.root_causes); array(a.actions)
  return { ...value, real: true, readOnly: true, report: completionDocument(value) }
}
function completionDocument(value) {
  const { basic: b, yield_detail: y, causes: c, actions: a, qa_review: q } = value.sections
  const percent = n => n == null ? '기록 없음' : `${n}%`
  return { id: `completion-incident:${value.incident_id}`, completionQaOnly: true, title: '완료보고서', docNo: value.completion_no, code: b.product_code, batch: b.batch_no,
    sections: [section(1, '발생 및 보고 정보', [
      ['발생 일시', `${shown(b.occurred_from)} ~ ${shown(b.occurred_to)}`], ['최초 발견 일시', b.discovered_at], ['보고 일시', b.reported_at], ['보고자', person(b.reporter)],
      ['대상 제품', `Code ${b.product_code}, ${shown(b.product_name)}`], ['배치 번호', b.batch_no], ['발생 공정', b.process_name], ['설비명 (번호)', b.equipment_name], ['발생 유형', b.incident_type_label], ['관할 부서', b.department],
    ]), section(2, '발생 및 수율 상세', [
      ['대상 수율', `실제 ${percent(y.actual_yield_pct)} / 기록 ${percent(y.recorded_yield_pct)} / 하한 ${percent(y.yield_lower_limit)} / 상한 ${percent(y.yield_upper_limit)} / ${shown(y.judgment)}`],
      ['비교 배치 / 평균 수율', percent(y.compare_avg_yield)], ['발생 내용 상세', y.occurrence_detail],
    ]), section(3, '근본원인 조사 결과', [
      ['근본 원인 추적', c.root_causes.map(item => `${item.label} (${item.category_6m}): ${item.cause_desc}`).join('\n')],
      ['데이터/기록 근거', [c.observed_problem, c.limitations].filter(Boolean).join('\n')],
    ]), section(4, '조치 및 효과 확인', [
      ['시정 및 예방조치 (CAPA)', a.actions.map(item => `${item.action_id}: ${item.action_desc} (${item.status}, ${shown(item.actual_done_date)})`).join('\n')],
    ]), section(5, 'QA 검토 및 종결 상태', [['최종 처분 상태', q.final_disposition], ['QA 최종 검토 의견', q.qa_review_comment]])] }
}
export function matchFinalReport(before, after) {
  if (before.incident_id !== after.incident_id || before.capa_id !== after.capa_id || before.capa_no !== after.capa_no ||
    before.report.code !== after.report.code || before.report.batch !== after.report.batch) fail()
  return after
}
export function matchFinalCompletion(capa, completion) {
  if (capa.incident_id !== completion.incident_id || capa.report.code !== completion.report.code || capa.report.batch !== completion.report.batch ||
    capa.status !== completion.status || completion.sections.actions.capa_no !== capa.capa_no) fail()
  return completion
}
