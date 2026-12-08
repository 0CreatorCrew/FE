export const REPORT_ORIGIN = { RECORD: 'record', CALCULATED: 'calculated', CONFIRMED: 'confirmed', GENERATED: 'generated' }
export const REPORT_REVIEW = { FILLED: '채움', NEEDED: '확인 필요' }
export const REPORT_REVIEW_STORAGE_KEY = 'yield-report-field-reviews'
export const REPORT_REVIEW_VERSION_KEY = 'yield-report-field-versions'
export const processReportReviewKey = report => JSON.stringify(['process', 'rca', report.code, report.batch, report.docNo])
const missing = /^(기록 없음|값 없음|자료 없음|미입력|확인 못 함|관련 기록 확인이 필요합니다[.]?$)|연결된 기록이 없습니다[.] 관련 원문 확인이 필요합니다[.]$/
export const hasReportValue = value => typeof value === 'string' && !!value.trim() && !missing.test(value.trim()) && !/^연결된 CAPA 및 완료 평가의 원문을 확인하여 QA 최종 검토 의견을 검토한다[.]?$/.test(value.trim()) && !/^(기록 없음|값 없음|자료 없음|확인 못 함)(?:[.。]|$)/.test(value.trim())

// 출처가 없는 옛 편집 항목과 검토 목적이 다른 의견은 보수적으로 해석한다.
export function reportRowOrigin(row, type) {
  if (type === 'incident' && !row.reviewOrigin) {
    if (['현장 점검 결과', '초기 원인 추정 및 공정 영향'].includes(row.k)) return REPORT_ORIGIN.GENERATED
    if (['수율 차이', '공정 경계', '수율 허용범위 판정'].includes(row.k)) return REPORT_ORIGIN.CALCULATED
    if (['발생 일시', '최초 발견 일시', '보고 일시', '보고자', '대상 제품', '배치 번호', '발생 공정', '설비명 (번호)', '발생 유형', '관할 부서', '대상 수율', '비교 배치 / 평균 수율', '발생 내용 상세', '투입 질량', '회수 질량', '적용 허용범위', '초기 조치 내용', '담당자', '실시 일시', '완료 여부', '제품 처분 상태'].includes(row.k)) return REPORT_ORIGIN.RECORD
    return row.kind === 'record' ? REPORT_ORIGIN.RECORD : REPORT_ORIGIN.GENERATED
  }
  if (type === 'rca' && !row.reviewOrigin) {
    if (['관찰된 문제'].includes(row.k)) return REPORT_ORIGIN.CALCULATED
    if (['담당부서', '담당자', '조사 일시', '종료 일시', '조사범위', '조사 데이터 대상 기간', '재현시험 조건', '배치 관측값', '작업실 습도', '확인된 사실'].includes(row.k) || row.k.startsWith('재현시험')) return REPORT_ORIGIN.RECORD
    return REPORT_ORIGIN.GENERATED
  }
  if ((type === 'capa' && row.k === '보고서 검토 의견' || type === 'completion' && row.k === 'QA 최종 검토 의견') && !row.sourceRef?.samePurpose) return REPORT_ORIGIN.GENERATED
  if (Object.values(REPORT_ORIGIN).includes(row.reviewOrigin)) return row.reviewOrigin
  if (type === 'completion' && row.k === 'RCA 조사 결론') return REPORT_ORIGIN.GENERATED
  return row.kind === 'record' ? REPORT_ORIGIN.RECORD : REPORT_ORIGIN.GENERATED
}
export function reportReviewScope(report, type, role, context = '') {
  return JSON.stringify([role, type, report?.id, report?.code, report?.batch, report?.docNo, report?.fieldReviewVersion, context,
    report?.sections.map(s => [s.no, s.rows.map(r => [r.k, r.v]), s.figures, s.diagrams]), report?.analysis, report?.figures, report?.diagram])
}
export function reportRowReview(row, type, scope) {
  if (!hasReportValue(row.v)) return REPORT_REVIEW.NEEDED
  const origin = reportRowOrigin(row, type)
  const cited = row.kind === 'record' && origin === REPORT_ORIGIN.CONFIRMED && row.sourceRef?.samePurpose === true
  const changed = !cited && (typeof row.editedFrom === 'string' && row.editedFrom !== row.v || typeof row.sourceValue === 'string' && row.sourceValue !== row.v)
  const unverifiedQuote = origin === REPORT_ORIGIN.CONFIRMED && row.kind !== 'record' && typeof row.sourceValue !== 'string'
  const needsReview = changed || unverifiedQuote || origin === REPORT_ORIGIN.GENERATED
  const confirmed = !!scope && row.review?.scope === scope && row.review.value === row.v
  return needsReview && !confirmed ? REPORT_REVIEW.NEEDED : REPORT_REVIEW.FILLED
}
export function reportTableRowReview(table, cells) {
  const validCell = cell => typeof cell === 'object' && cell !== null
    ? typeof cell.documentId === 'string' && !!cell.documentId || hasReportValue(cell.text)
    : hasReportValue(String(cell ?? ''))
  return table.reviewOrigin !== REPORT_ORIGIN.GENERATED && cells.length > 0 && cells.every(validCell) ? REPORT_REVIEW.FILLED : REPORT_REVIEW.NEEDED
}
export function reportSectionFilled(section, type, scope) {
  return section.rows.length > 0 && section.rows.every(row => reportRowReview(row, type, scope) === REPORT_REVIEW.FILLED) &&
    (section.tables ?? []).every(table => table.rows.length > 0 && table.rows.every(cells => reportTableRowReview(table, cells) === REPORT_REVIEW.FILLED))
}
export function editReportRow(row, value, editable = false) {
  if ((!editable && row.kind === 'record') || row.v === value) return
  row.editedFrom ??= row.v
  row.v = value
  delete row.review
}
export function confirmReportRow(row, scope) {
  if (!scope || !hasReportValue(row.v)) return false
  row.review = { scope, value: row.v }
  return true
}
// 저장 시에는 같은 보고서·최신 본문에 대한 명시적 확인만 허용한다. 옛 reviewed는 근거로 쓰지 않는다.
export function applyReportRowReview(row, input, type, scope) {
  if (scope && input.review?.scope === scope && input.review?.value === row.v) confirmReportRow(row, scope)
}
export function reportEditsMatch(next, input) {
  const normalized = JSON.parse(JSON.stringify(input))
  for (const section of next.sections) for (const [index, row] of section.rows.entries()) {
    const item = normalized.sections.find(s => s.no === section.no).rows[index]
    if (item.editedFrom === undefined && row.editedFrom !== undefined) item.editedFrom = row.editedFrom
  }
  return JSON.stringify(next) === JSON.stringify(normalized)
}
export function reportFieldLabel(key) {
  return ({ '투입 질량': '투입 수량', '회수 질량': '회수 수량' })[key] ?? key
}
export function reportFieldError(section, row) {
  return Object.assign(new Error(`${row.k}: 필수 내용을 입력해 주세요`), { section: section.no, key: row.k })
}
export function createReportFieldReviewStore(storage) {
  function read() {
    const items = JSON.parse(storage.getItem(REPORT_REVIEW_STORAGE_KEY) || '{}')
    if (!items || Array.isArray(items) || typeof items !== 'object' || !Object.values(items).every(fields =>
      fields && !Array.isArray(fields) && typeof fields === 'object' && Object.values(fields).every(item =>
        item && (item.value === null || typeof item.value === 'string')))) throw new Error('항목 확인 상태를 읽지 못했습니다')
    return items
  }
  function versions() {
    const items = JSON.parse(storage.getItem(REPORT_REVIEW_VERSION_KEY) || '{}')
    if (!items || Array.isArray(items) || typeof items !== 'object' || !Object.values(items).every(value => typeof value === 'string')) throw new Error('검토 범위 버전을 읽지 못했습니다')
    return items
  }
  return {
    version: key => versions()[key] ?? null,
    beginVersion(key, value) {
      if (!key || !value) throw new Error('검토 범위 버전을 확인해 주세요')
      storage.setItem(REPORT_REVIEW_VERSION_KEY, JSON.stringify({ ...versions(), [key]: value }))
      return value
    },
    get: scope => structuredClone(read()[scope] ?? {}),
    invalidate(scope, key) {
      const items = read()
      if (!items[scope]?.[key]) return
      storage.setItem(REPORT_REVIEW_STORAGE_KEY, JSON.stringify({ ...items, [scope]: { ...items[scope], [key]: { value: null } } }))
    },
    confirm(scope, key, value) {
      if (!scope || !key || !hasReportValue(value)) throw new Error('확인할 본문을 확인해 주세요')
      const items = read(), fields = { ...items[scope], [key]: { value } }
      storage.setItem(REPORT_REVIEW_STORAGE_KEY, JSON.stringify({ ...items, [scope]: fields }))
      return structuredClone(fields)
    },
  }
}
