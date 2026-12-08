const KEY = 'yield-report-draft-sources'
const keyOf = report => JSON.stringify([report.code, report.batch, report.docNo])
const copy = value => JSON.parse(JSON.stringify(value))
export function createReportDraftSourceStore(storage) {
  function read() {
    const items = JSON.parse(storage.getItem(KEY) || '{}')
    if (!items || Array.isArray(items) || typeof items !== 'object' || !Object.entries(items).every(([key, report]) => report?.docNo && key === keyOf(report) && report.sections?.every(s => Array.isArray(s.rows)))) throw new Error('보고서 원문 스냅샷을 읽지 못했습니다')
    return items
  }
  return {
    get: identity => copy(read()[keyOf(identity)] ?? null),
    remember(report) {
      const items = read(), key = keyOf(report)
      if (!items[key]) storage.setItem(KEY, JSON.stringify({ ...items, [key]: copy(report) }))
      return copy(items[key] ?? report)
    },
  }
}
export function editorReportBody(report) {
  const body = copy(report)
  for (const s of body.sections) for (const row of s.rows) { delete row.first; delete row.displayLabel }
  return body
}
