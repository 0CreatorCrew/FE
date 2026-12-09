export const reportField = (key, value = key + ' 내용', state = 'editable') => ({ key, value, state, edited_by: null, edited_at: null })
export function rcaReportFixture(incidentId = 2) {
  return { incident_id: incidentId, incident_no: `INC-fixture-${incidentId}`, rca_id: incidentId + 20, rca_no: `RCA-fixture-${incidentId}`, product_code: '013', batch_no: '00851', process_name: '타정',
    status: 'RCA 보고서 작성 중', status_label: '공정 엔지니어 작성 중', updated_at: '2026-12-09T13:00:00+09:00', can_edit: true, can_submit: true, can_approve: false,
    missing_fields: [], unconfirmed_count: 1, documents: [{ kind: 'rca', document_no: `RCA-fixture-${incidentId}`, title: 'RCA 보고서', status_label: '공정 엔지니어 작성 중', available: true }],
    sections: {
      basic: { filled: true, rca_no: `RCA-fixture-${incidentId}`, department: reportField('department'), investigator: { person_id: 77, person_name: '조사자' },
        started_at: '2026-12-09T12:00:00+09:00', ended_at: null, investigation_scope: reportField('investigation_scope', null) },
      observed_problem: { filled: true, observed_problem: reportField('observed_problem', '원래 문제', 'edited') },
      fishbone: { fishbone_image_url: null, categories: ['채택', '보류', '기각', '미확인'].map((status, i) => ({ category_6m: 'Method', hypotheses: [{ code: `H${i + 1}`, title: null, statement: '긴 문장\n둘째 줄', review_status: status, key_value: null, priority: i, score: '0.42', rationale: '판정 원문' }] })) },
      root_causes: { filled: true, items: [{ cause_no: 7, label: 'R1', category_6m: 'Method', hypothesis_code: 'H1', cause_desc: reportField('root_cause:7:cause_desc'), adoption_evidence: reportField('root_cause:7:adoption_evidence', '원문 근거', 'locked') }] },
      five_why: { summary: reportField('five_why'), chains: ['채택', '보류', '기각', '미확인'].map((status, i) => ({ hypothesis_code: `H${i + 1}`, title: null, category_6m: null, review_status: status,
        whys: [{ seq: 1, question: '왜?', answer: '확인된 답\n원문', confirmation: '추정', evidence: [{ value: null, note: '근거 원문' }] }] })) },
      undetermined: { limitations: reportField('limitations'), other_hypotheses: reportField('other_hypotheses'), evidence_ref: reportField('evidence_ref') },
    } }
}
