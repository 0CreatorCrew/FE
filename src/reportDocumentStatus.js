export const REPORT_DOCUMENT_STATUS = { DRAFT: '작성 중', COMPLETED: '작성 완료' }

// 권한·QA 검토 결과는 문서 작성 완료의 근거가 아니다.
export function reportDocumentStatus({ exists = true, completed = false, submitted = false, approved = false, editing = false } = {}) {
  if (!exists) return null
  if (completed || submitted || approved) return REPORT_DOCUMENT_STATUS.COMPLETED
  return editing ? REPORT_DOCUMENT_STATUS.DRAFT : null
}

const SUBMISSION_SOURCES = new Set(['initial-mock', 'local-submission'])
const hasIdentity = doc => !!doc && /^\d+$/.test(String(doc.code)) && /^\d+$/.test(String(doc.batch)) && typeof doc.docNo === 'string' && !!doc.docNo.trim()
const sameDocument = (a, b) => hasIdentity(a) && hasIdentity(b) && String(a.code) === String(b.code) && String(a.batch) === String(b.batch) && a.docNo === b.docNo
function validSubmission(submission, identity) {
  const report = submission?.report
  return SUBMISSION_SOURCES.has(submission?.source) && typeof submission.id === 'string' && !!submission.id &&
    submission.id === identity?.submission && sameDocument(report, identity) && Array.isArray(report.sections) && !!report.sections.length &&
    report.sections.every(section => Array.isArray(section.rows))
}
// 유효한 RCA 제출본에 보관된 동일 발생보고서는 업무 순서상 작성이 종료된 선행 문서다.
export function incidentDocumentCompleted(incident, submission = null, identity = null) {
  if (!hasIdentity(incident) || !Array.isArray(incident.sections) || !incident.sections.length) return false
  if (incident.incidentApproved === true) return true
  if (incident.incidentApproved === false || !validSubmission(submission, identity)) return false
  const linked = submission.incident
  return sameDocument(incident, linked) && String(incident.code) === String(submission.report.code) && String(incident.batch) === String(submission.report.batch) &&
    JSON.stringify(incident) === JSON.stringify(linked)
}
