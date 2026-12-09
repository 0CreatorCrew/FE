import { RCA_FIELD } from './reportFields'

const causeId = value => /^R[1-9]\d*$/.test(value ?? '') ? value : null
const rowCause = row => causeId(row.causeId) ?? causeId(row.cause?.id) ?? row.k.match(/(?:^| \/ )(R[1-9]\d*)(?=[,\s])/u)?.[1]
function reportCauses(report) {
  return [...new Set([
    ...(report.analysis?.causes ?? []).map(cause => causeId(cause.id)),
    ...report.sections.flatMap(section => section.rows.map(rowCause)),
  ].filter(Boolean))]
}
function causeLabel(label, id) {
  if (!id || !label.startsWith(id)) return label
  const rest = label.slice(id.length), separator = /^(?:\s*[,·/]\s*|\s+)/
  return separator.test(rest) ? rest.replace(separator, '') : label
}
// 표시에만 원인 묶음을 더하고 행 순서·저장 키·본문은 그대로 둔다.
export function reportRowPresentation(report, section, type) {
  const causes = reportCauses(report)
  let previous = null
  const rows = section.rows.map((row, index) => {
    const why = type === 'rca' && section.no === 5 && !report.realRcaReport || type === 'completion' && section.no === 3 && row.sourceRef?.section === 5
    const rootSection = type === 'rca' && section.no === 4 || type === 'completion' && section.no === 3 && row.sourceRef?.section === 4
    const context = report.realRcaReport && row.causeId && row.k === `${row.causeId} 범주 및 가설`
    const root = !!rootSection && (context || [RCA_FIELD.ROOT, RCA_FIELD.REASON].includes(row.fieldId) || /(?:^| \/ )R[1-9]\d* (?:근본원인|채택 이유 및 검증 근거)$/.test(row.k))
    const grouped = why || root
    const id = grouped ? rowCause(row) ?? (why && causes.length === 1 ? causes[0] : null) : null
    const label = row.displayLabel ?? row.label ?? row.k
    const group = id ? `${root ? 'root' : 'why'}:${id}` : null
    const groupLabel = group && group !== previous ? id : null
    previous = group
    return { key: row.k, index, hidden: !!row.displayHidden, why, root, grouped, causeId: id, label: causeLabel(label, id), groupLabel, rowSpan: 0 }
  }).filter(row => !row.hidden)
  for (const [index, row] of rows.entries()) {
    if (!row.groupLabel) continue
    let end = index + 1
    while (end < rows.length && rows[end].causeId === row.causeId && rows[end].root === row.root && rows[end].why === row.why) end++
    row.rowSpan = end - index
  }
  return rows
}

export const WHY_TABLE_COLUMNS = ['원인', '분석 단계', '분석 내용']
export const ROOT_TABLE_COLUMNS = ['원인', '항목', '내용']
export const REPORT_TABLE_COLUMNS = ['항목', '내용']
// 완료보고서에 섞인 일반 항목도 기존 두 열을 유지한다.
export function reportRowTables(rows) {
  const tables = []
  for (const row of rows) {
    let table = tables.at(-1)
    if (!table || table.why !== row.why || table.root !== row.root) {
      table = { why: row.why, root: row.root, grouped: row.grouped, start: row.index, rows: [], columns: row.why ? WHY_TABLE_COLUMNS : row.root ? ROOT_TABLE_COLUMNS : REPORT_TABLE_COLUMNS }
      tables.push(table)
    }
    table.rows.push(row)
  }
  return tables
}

export const reportDisplayType = (report, fallback) => report?.flow === 'confirmed' ? 'incident' : report?.flow === 'sent' ? 'rca' : fallback

export function reportDisplayTitle(report, type, finished = false) {
  return type === 'incident' ? '발생 보고서' : type === 'rca' ? 'RCA 보고서' : finished ? report?.title?.replace(/ 초안$/, '') : report?.title
}

export const reportDisplayNotice = (report, notice) => notice ?? report?.notice ?? ''

export const reportDisplayMode = (selectedMode = 'edit', previewOnly = false, editingLocked = false) => previewOnly || editingLocked ? 'preview' : selectedMode

export function reportTableReviewMarks(rows, rowStates, cellStates, rowReviewOnly = false, showReview = true) {
  if (!showReview) return rows.map(row => row.map(() => undefined))
  return rows.map((row, ri) => row.map((_, ci) => rowReviewOnly ? ci === 0 ? rowStates?.[ri] : undefined
    : cellStates?.[ri]?.[ci] ?? (ci === 0 ? rowStates?.[ri] : undefined)))
}
