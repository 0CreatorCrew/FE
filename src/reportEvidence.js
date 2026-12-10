const LABELS = { value: '값', unit: '단위', note: '기록', label: '자료명', title: '제목', summary: '요약', location: '위치',
  ref: '참조', kind: '유형', tool: '조회 도구', batches: '대상 배치', variables: '조회 항목', quote: '인용', page: '쪽', version: '버전', doc_id: '문서번호' }
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
function structured(value) {
  if (typeof value !== 'string' || !['[', '{'].includes(value.trim()[0])) return value
  try { const parsed = JSON.parse(value); return parsed !== null && typeof parsed === 'object' ? parsed : value }
  catch { return value }
}
export function reportValueText(value) {
  const parsed = structured(value)
  if (parsed == null) return '기록 없음'
  if (Array.isArray(parsed)) return parsed.length ? parsed.map(reportValueText).join('\n') : '기록 없음'
  if (object(parsed)) return Object.entries(parsed).map(([key, item]) => `${LABELS[key] ?? key}: ${reportValueText(item)}`).join('\n') || '기록 없음'
  return String(parsed)
}
const meaningful = value => value !== undefined && value !== null && value !== '' && (!Array.isArray(value) || value.length > 0)
const metadata = new Set(['ref', 'kind', 'tool', 'batches', 'variables', 'label', 'title', 'summary', 'location', 'quote', 'page', 'version', 'doc_id'])
function evidenceItem(value) {
  const item = structured(value)
  if (!object(item)) return reportValueText(item)
  const ref = structured(item.ref), source = object(ref) ? ref : {}
  const label = source.label ?? item.label ?? source.title ?? item.title ?? (typeof ref === 'string' ? ref : source.ref)
  const lines = []
  if (meaningful(label)) lines.push(`출처: ${reportValueText(label)}`)
  if (meaningful(item.batches)) lines.push(`대상 배치: ${Array.isArray(item.batches) ? item.batches.map(batch => `Batch ${reportValueText(batch)}`).join(', ') : reportValueText(item.batches)}`)
  if (meaningful(item.summary)) lines.push(reportValueText(item.summary))
  for (const key of ['doc_id', 'version', 'page', 'location', 'quote']) {
    const value = item[key] ?? source[key]
    if (meaningful(value)) lines.push(`${LABELS[key]}: ${reportValueText(value)}`)
  }
  for (const [key, value] of Object.entries(item)) if (!metadata.has(key)) lines.push(`${LABELS[key] ?? key}: ${reportValueText(value)}`)
  return lines.join('\n') || reportValueText(item)
}
export function reportEvidenceText(value) {
  const parsed = structured(value)
  if (!Array.isArray(parsed)) return evidenceItem(parsed)
  if (!parsed.length) return '기록 없음'
  return parsed.map((item, index) => `${parsed.length > 1 ? `${index + 1}. ` : ''}${evidenceItem(item)}`).join('\n\n')
}

export const reportValueParagraphs = value => reportValueText(value).split(/\r?\n/).filter(line => line.trim())
