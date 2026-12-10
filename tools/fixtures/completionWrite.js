import { readCapaCompletion } from '../../src/capaFinalReportData'

export const COMPLETION_STAMP = '2026-12-09T15:00:00+09:00'
const person = { person_id: 8, person_name: '품질 담당 fixture' }
// 실제 851의 존재·상태·쓰기 결과와 무관한 격리 자료다.
export function rawCompletion(overrides = {}) {
  return { incident_id: 29, completion_no: 'CR-fixture', status: '완료보고서 작성 중', status_label: '품질 담당자 작성 중',
    updated_at: COMPLETION_STAMP, can_edit: true, can_approve: true, missing_fields: [], documents: [], sections: {
      basic: { completion_no: 'CR-fixture', product_code: '0013', product_name: '제품 fixture', batch_no: '851', process_name: '타정',
        reporter: person, linked_documents: [{ kind: 'incident', document_no: 'INC-fixture' }, { kind: 'rca', document_no: 'RCA-fixture' }, { kind: 'capa', document_no: 'CAPA-fixture' }] },
      yield_detail: { actual_yield_pct: null, recorded_yield_pct: '0', yield_lower_limit: '95', yield_upper_limit: null, losses: [], occurrence_detail: '서버 발생 내용' },
      causes: { rca_no: 'RCA-fixture', observed_problem: '서버 관측', root_causes: [] },
      actions: { capa_no: 'CAPA-fixture', actions: [], overall_judgment: '효과적', review_opinion: '평가 의견' },
      qa_review: { final_disposition: '재가공', qa_review_comment: '서버 QA 의견', filled: true, writer: person, written_at: COMPLETION_STAMP, qa_approver: null, qa_approved_at: null },
    }, ...overrides }
}
export function closedRaw() {
  const data = rawCompletion({ status: '완료', status_label: '종결', can_edit: false, can_approve: false })
  Object.assign(data.sections.qa_review, { qa_approver: person, qa_approved_at: COMPLETION_STAMP })
  return data
}
export const completion = raw => readCapaCompletion(raw ?? rawCompletion(), 29)
export const closedCompletion = () => completion(closedRaw())
