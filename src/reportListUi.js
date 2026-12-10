import { reportDateTime } from './reportDateTime'

// 요약 카드의 그림 이름(AssetIcon.vue)
export const REPORT_LIST_ICON = { DOCUMENT: 'document', SEARCH: 'search' }
export const REPORT_LIST_MARKER = { DANGER: 'danger', WARN: 'warn' }
export function reportListColumns(timeKey) {
  return [{ key: 'type', label: '사건 유형' }, { key: 'code', label: '제품' }, { key: 'batch', label: '배치', numeric: true, bold: true },
    { key: 'status', label: '진행 상태', badge: true }, { key: 'owner', label: '담당자' }, { key: timeKey, label: '최근 갱신', numeric: true }]
}
export function reportListDocumentColumns() {
  return [{ key: 'number', label: '문서번호', numeric: true }, { key: 'kindLabel', label: '보고서 종류' },
    { key: 'status', label: '문서 상태' }, { key: 'changed', label: '최근 변경일', numeric: true }]
}
export const reportListDate = reportDateTime
export const reportFilterDraft = (values, key) => [...(values[key] ?? [])]
export const reportFilterSelection = (key, values) => ({ key, values: [...values] })
