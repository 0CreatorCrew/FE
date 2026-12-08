export const REPORT_ORIGIN = { RECORD: 'record', CALCULATED: 'calculated', CONFIRMED: 'confirmed', GENERATED: 'generated' }
export const REPORT_REVIEW = { FILLED: '채움', NEEDED: '확인 필요' }
export const hasReportValue = value => typeof value === 'string' && !!value.trim() && !['기록 없음', '값 없음'].includes(value.trim())

// 저장된 옛 초안에도 표시만 투영하고 본문이나 저장 메타데이터는 바꾸지 않는다.
export function reportRowOrigin(row, type) {
  if (Object.values(REPORT_ORIGIN).includes(row.reviewOrigin)) return row.reviewOrigin
  if (type === 'completion' && ['RCA 조사 결론', 'QA 최종 검토 의견'].includes(row.k)) return REPORT_ORIGIN.GENERATED
  return row.kind === 'record' ? REPORT_ORIGIN.RECORD : REPORT_ORIGIN.CONFIRMED
}
export function reportRowReview(row, type) {
  if (!hasReportValue(row.v)) return REPORT_REVIEW.NEEDED
  return reportRowOrigin(row, type) === REPORT_ORIGIN.GENERATED && row.reviewed !== true ? REPORT_REVIEW.NEEDED : REPORT_REVIEW.FILLED
}
export function reportSectionFilled(section, type) {
  return section.rows.length > 0 && section.rows.every(row => reportRowReview(row, type) === REPORT_REVIEW.FILLED) &&
    (section.tables ?? []).every(table => table.reviewOrigin !== REPORT_ORIGIN.GENERATED && table.rows.every(cells =>
      cells.every(cell => cell?.documentId || hasReportValue(String(cell?.text ?? cell ?? '')))))
}
export function applyReportRowReview(row, input, type) {
  if (row.kind !== 'record' && reportRowOrigin(row, type) === REPORT_ORIGIN.GENERATED && input.reviewed === true) row.reviewed = true
}
export function reportFieldError(section, row) {
  return Object.assign(new Error(`${row.k}: 필수 내용을 입력해 주세요`), { section: section.no, key: row.k })
}
