export const REPORT_LIST_ICON = {
  DOCUMENT: 'M7 3h7l4 4v14H7zM14 3v4h4M10 14h5M12.5 11.5v5',
  SEARCH: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21',
}
export const REPORT_LIST_MARKER = { DANGER: 'danger', WARN: 'warn' }
export function reportListColumns(timeKey) {
  return [{ key: 'type', label: '사건 유형' }, { key: 'code', label: '제품' }, { key: 'batch', label: '배치', numeric: true, bold: true },
    { key: 'status', label: '진행 상태', badge: true }, { key: 'owner', label: '담당자' }, { key: timeKey, label: '최근 갱신', numeric: true }]
}
export function reportListDocumentColumns() {
  return [{ key: 'number', label: '문서번호', numeric: true }, { key: 'kindLabel', label: '보고서 종류' },
    { key: 'status', label: '문서 상태' }, { key: 'changed', label: '최근 변경일', numeric: true }]
}
export function reportListDate(value) {
  if (typeof value === 'string') return value.trim() || '기록 없음'
  if (typeof value !== 'number' || !Number.isFinite(value)) return '기록 없음'
  const date = new Date(value), pad = number => String(number).padStart(2, '0')
  if (!Number.isFinite(date.getTime())) return '기록 없음'
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
export const reportFilterDraft = (values, key) => [...(values[key] ?? [])]
export const reportFilterSelection = (key, values) => ({ key, values: [...values] })
