export function incidentResponse(changes = {}) {
  return {
    incident_id: 27, incident_no: 'INC-SERVER-27', status: '발생보고서 확인 중', status_label: '공정 엔지니어 확인 중',
    updated_at: '2026-12-08T15:00:00+09:00', can_edit: true, can_approve: true, missing_fields: ['reported_at'],
    approved_at: null, approver: null, documents: [{ kind: 'incident', document_no: 'INC-SERVER-27', available: true }],
    sections: {
      basic: { filled: false, occurred_from: '2026-12-08T12:00:00+09:00', occurred_to: null, discovered_at: '2026-12-08T13:00:00+09:00',
        reported_at: null, reporter: { person_id: 10, person_name: null }, product_code: '0017', product_name: '서버 제품', batch_no: 'LOT-0007',
        process_name: '타정', equipment_name: null, incident_type: '수율 일탈', incident_type_label: '수율 일탈', department: '' },
      occurrence: { filled: true, occurrence_detail: '서버 발생 내용', field_check_result: null, input_mass_kg: '0.00', recovered_mass_kg: null,
        losses: [{ loss_type: '손실', loss_mass_kg: '1.50' }], compare_batch_count: 0, compare_avg_yield: '0.000', actual_yield_pct: '0.000', yield_diff_pct: null },
      yield_basis: { filled: true, process_boundary: '서버 공정 경계', yield_calc_basis: 'COUNT', yield_lower_limit: '95.000', yield_upper_limit: null,
        actual_yield_pct: '0.000', recorded_yield_pct: '0.000', judgment: '하한 미달' },
      quality_impact: { filled: false, initial_assessment: null },
      initial_action: { filled: false, initial_action: null, initial_action_from: null, initial_action_to: null, initial_action_done: false,
        initial_action_person: null, disposition: null, disposition_note: null },
    }, ...changes,
  }
}
export const incidentTarget = { incidentId: 27, code: '0017', batch: 'LOT-0007', docNo: 'INC-SERVER-27' }
export function approvalResponse(changes = {}) {
  return { incident_id: 27, status: 'RCA 진행 중', updated_at: '2026-12-09T10:00:00+09:00', approved_at: '2026-12-09T10:00:00+09:00',
    approver: { person_id: 10, person_name: '공정 담당' }, rca_error: null,
    rca: { incident_id: 27, run: { run_id: '9d7e25e3-8cdf-4449-8246-978a3be8820d', run_no: 1, status: 'running', started_at: '2026-12-09T10:00:00+09:00' } }, ...changes }
}
