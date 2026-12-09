import { reportEvidenceText } from './reportEvidence'
import { reportDateField } from './reportDateTime'

const DATE_FIELDS = new Set(['발생 일시', '최초 발견 일시', '보고 일시', '실시 일시', '조사 일시', '조사 시작일시', '조사 종료일시', '종료 일시',
  '작성일', '작성 일시', '수정일', '수정 일시', '최종 수정 일시', '최근 갱신', '최근 변경일', '검토일', '검토 일시', '승인일', '승인 일시',
  '종결일', '종결 일시', '평가 진행일시', '평가일', '완료기한', '기한', '상태 갱신일', '상태 변경일', '실제 완료일', '조치 완료일', '조치 확인일', '측정 시각'])
const DATE_IDS = new Set(['rca.start', 'rca.end'])
export const isReportDateField = name => typeof name === 'string' && DATE_FIELDS.has(name.split(' / ').at(-1))
export function reportRowDisplayValue(row) {
  if (row.evidenceValue) return reportEvidenceText(row.v)
  const date = isReportDateField(row.sourceRef?.field ?? row.k) || DATE_IDS.has(row.fieldId)
  return date ? reportDateField(row.v) : row.v === '' ? row.emptyText ?? '' : row.v
}
export function reportCellDisplayValue(cell, row, column, columns) {
  const date = isReportDateField(columns[column]) || column === 1 && columns[0] === '항목' && isReportDateField(row[0])
  return date && (cell === null || typeof cell !== 'object') ? reportDateField(cell) : cell
}
export const reportTableDisplayRows = table => table.rows.map(row => row.map((cell, column) => reportCellDisplayValue(cell, row, column, table.columns)))
