import { hasReportValue } from './reportReview'
import { FIELD_REVIEW } from './reportFieldPolicy'

export const capaRowCause = row => typeof row.causeId === 'string' && row.causeId.trim() ? row.causeId : null

function hasCellValue(cell) {
  if (cell && typeof cell === 'object') return hasReportValue(cell.documentId) || hasReportValue(cell.text)
  return hasReportValue(String(cell ?? ''))
}
// 행 표시는 셀별 권한을 바꾸지 않는다. 빈 기록과 미검토 셀이 하나라도 있으면 검토 필요다.
export function capaTableRowStates(table, states) {
  return table.rows.map((cells, ri) => cells.length && states?.[ri]?.length === cells.length && cells.every((cell, ci) =>
    hasCellValue(cell) && states[ri][ci] === FIELD_REVIEW.FILLED) ? FIELD_REVIEW.FILLED : FIELD_REVIEW.NEEDED)
}
// 저장된 원인 행의 식별자와 연결된 지표 표만 묶는다. 배치 공통 증빙에는 원인을 추정하지 않는다.
export function capaLinkedTablePresentation(report, table) {
  const causes = [...new Set(report.sections.flatMap(section => section.rows.map(capaRowCause)).filter(Boolean))]
  const cause = causes.find(id => table.title === `${id} 관련 지표`)
  return { causeTable: !!cause, rowGroups: cause ? table.rows.map((_, index) => ({ causeId: cause,
    groupLabel: index === 0 ? cause : null, rowSpan: index === 0 ? table.rows.length : 0 })) : undefined }
}

// 저장된 조치·배치 열은 유지하고 CAPA 본문의 증빙 표에서만 세 열을 선택한다.
export function capaEvidenceTable(table) {
  const columns = ['자료명', '확인 가능한 기록 내용', '열람'].map(label => table.columns.indexOf(label))
  const evidence = columns.every(index => index >= 0) && table.actionColumn === columns[2]
  if (!evidence) return { table, sourceColumns: table.columns.map((_, index) => index) }
  const project = rows => rows?.map(row => columns.map(index => row[index]))
  return { sourceColumns: columns, table: { ...table, evidenceTable: true, columns: columns.map(index => table.columns[index]),
    rows: project(table.rows), cellEditable: project(table.cellEditable), cellStates: project(table.cellStates),
    actionColumn: 2, highlightColumn: columns.indexOf(table.highlightColumn) } }
}
