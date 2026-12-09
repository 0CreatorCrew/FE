import { readCapaEffectiveness } from '../../src/capaQueryData'

// 공유 서버 자료가 아닌 격리된 가상 사건이다.
export const EVALUATION_FIXTURE_ID = 29
export const APPROVED_AT = '2026-12-09T12:00:00+09:00'
export function rawEffectiveness(overrides = {}) {
  return { incident_id: EVALUATION_FIXTURE_ID, capa_id: 84, capa_no: 'CAPA-fixture', product_code: '0013', batch_no: '851',
    status: 'CAPA 진행 중', status_label: '품질 담당자 작성 중', updated_at: APPROVED_AT,
    can_edit: true, can_approve: true, actions_done: true, pending_actions: [], capa_running: false, missing_fields: [], documents: [],
    yield_chart: [], applied_actions: [], metrics: [], evidence: [],
    review: { evidence_summary: '서버 요약', review_opinion: '서버 의견', overall_judgment: '추가 관찰', approved_at: null, reviewer: null, updated_at: null }, ...overrides }
}
export const effectiveness = overrides => readCapaEffectiveness(rawEffectiveness(overrides), EVALUATION_FIXTURE_ID)
export function approvedEffectiveness() {
  const input = rawEffectiveness({ status: '완료보고서 작성 중', status_label: '평가 완료', can_edit: false, can_approve: false })
  input.review.approved_at = APPROVED_AT
  return readCapaEffectiveness(input, EVALUATION_FIXTURE_ID)
}
export function nextCapaReport() {
  return { incident_id: EVALUATION_FIXTURE_ID, capa_id: 84, capa_no: 'CAPA-fixture', status: '완료보고서 작성 중',
    report: { code: '0013', batch: '851' }, can_approve_report: true, report_approved_at: null }
}
