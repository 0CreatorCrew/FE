import { FIELD_REVIEW } from './reportFieldPolicy'
import { hasReportValue, REPORT_ORIGIN } from './reportReview'

const cellHasValue = cell => typeof cell === 'object' && cell !== null
  ? !!cell.documentId || hasReportValue(cell.text) : hasReportValue(String(cell ?? ''))
// 행 표시는 가장 덜 확인된 셀을 따른다. 편집 권한과 원본 셀 상태는 바꾸지 않는다.
export function reportTableRowStates(table, states) {
  return table.rows.map((cells, index) => cells.length && table.reviewOrigin !== REPORT_ORIGIN.GENERATED && cells.every(cellHasValue) &&
    !states?.[index]?.some(state => state === FIELD_REVIEW.NEEDED)
    ? FIELD_REVIEW.FILLED : FIELD_REVIEW.NEEDED)
}
