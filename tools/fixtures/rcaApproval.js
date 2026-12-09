import { rcaReportFixture } from './rcaReport'
export function rcaApprovalFixture(id = 2, status = 'RCA 보고서 검토 중') {
  const body = rcaReportFixture(id)
  return { ...body, status, status_label: status === 'RCA 보고서 검토 중' ? '품질 담당자 검토 중' : '승인 완료', can_edit: false, can_submit: false,
    can_approve: status === 'RCA 보고서 검토 중', documents: [...body.documents, { kind: 'capa', document_no: null, title: 'CAPA 보고서', status_label: '초안 생성 대기', available: false }] }
}
export function rcaApprovalCapaFixture(id = 2) {
  return { incident_id: id, capa_id: 80 + id, capa_no: `CAPA-fixture-${id}`, status: 'CAPA 보고서 작성 중', status_label: '품질 담당자 작성 중',
    can_edit: true, can_approve: false, can_approve_report: false, report_approved_at: null, missing_fields: [], documents: [], updated_at: '2026-12-09T13:00:00+09:00',
    sections: { plan: { capa_no: `CAPA-fixture-${id}`, incident_no: `INC-fixture-${id}`, rca_no: `RCA-fixture-${id}`, product_code: '013', batch_no: '00851',
      plan_version: null, written_date: null, owner: null, root_causes: [], actions: [] }, tracking: { actions: [] }, effectiveness: { overall_judgment: null, approved_at: null } } }
}
