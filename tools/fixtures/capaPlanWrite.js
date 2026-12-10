import { readCapaFinalReport } from '../../src/capaFinalReportData'

export const PLAN_DATE = '2026-12-09'
export const PLAN_STAMP = '2026-12-09T15:00:00+09:00'
const person = { person_id: 8, person_name: 'fixture 담당 QA' }
const action = (id, cause, type) => ({ action_id: id, cause_label: cause, action_type: type, risk_desc: `${id} 위험`, action_desc: `${id} 조치`, scope: `${id} 범위`,
  department: '품질팀', due_date: '2026-12-15', assignee: person, eval_metric: `${id} 지표`, eval_scope: `${id} 관찰`, eval_period: '후속 3배치', acceptance_criteria: '서버 기준' })
// 실제 851의 존재·업무 상태와 무관한 격리된 자료다.
export function rawPlan(overrides = {}) {
  const actions = [action('CA-R4-01', 'R4', '시정조치'), action('PA-R4-01', 'R4', '예방조치'), action('CA-R7-01', 'R7', '시정조치')]
  return { incident_id: 29, capa_id: 84, capa_no: 'CAPA-plan-fixture', status: 'CAPA 보고서 작성 중', status_label: '품질 담당자 작성 중', updated_at: PLAN_STAMP,
    can_edit: true, can_approve: true, can_approve_report: false, report_approved_at: null, missing_fields: [], documents: [], sections: {
      plan: { capa_no: 'CAPA-plan-fixture', plan_version: 'revA', written_date: PLAN_DATE, owner: person, approver: null, approved_date: null,
        product_code: '0013', product_name: '제품 fixture', batch_no: '851', incident_no: 'INC-plan-fixture', rca_no: 'RCA-plan-fixture',
        root_causes: [{ cause_no: 4, label: 'R4', category_6m: '방법', cause_desc: '원인 4' }, { cause_no: 7, label: 'R7', category_6m: '설비', cause_desc: '원인 7' }], actions },
      tracking: { done_count: 0, total: actions.length, actions: actions.map(a => ({ action_id: a.action_id, status: '미착수', status_updated_date: null, actual_done_date: null, execution_evidence: [], remark: null })) },
      effectiveness: { status_label: '작성 전', overall_judgment: null, review_opinion: null, reviewer: null, approved_at: null },
    }, ...overrides }
}
export function approvedRaw() {
  const data = rawPlan({ status: 'CAPA 진행 중', status_label: '승인 완료', can_edit: false, can_approve: false })
  Object.assign(data.sections.plan, { approved_date: PLAN_DATE, approver: person })
  return data
}
export const planData = raw => readCapaFinalReport(raw ?? rawPlan(), 29)
export const approvedPlan = () => planData(approvedRaw())
