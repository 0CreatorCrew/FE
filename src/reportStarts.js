export const REPORT_START_KIND = { CAPA: 'capa', COMPLETION: 'completion' }
export const REPORT_START_STORAGE_KEY = 'yield-qa-report-starts'
const kinds = Object.values(REPORT_START_KIND)
const entryKey = (kind, key) => JSON.stringify([kind, key])
// 본문은 보관하지 않고 같은 버전의 출처가 바뀌었는지만 식별한다.
export function reportSourceStamp(source) {
  const text = JSON.stringify(source, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value) ?? 'null'
  let hash = 0xcbf29ce484222325n
  for (const character of text) hash = BigInt.asUintN(64, (hash ^ BigInt(character.codePointAt(0))) * 0x100000001b3n)
  return hash.toString(16).padStart(16, '0')
}
export function reportStartFor(kind, key, source, entries = []) {
  const found = entries.find(item => item.kind === kind && item.key === key)
  return found?.sourceStamp === reportSourceStamp(source) ? found : null
}
export function createReportStartStore(storage, now = Date.now) {
  function read() {
    const entries = JSON.parse(storage.getItem(REPORT_START_STORAGE_KEY) || '{}')
    if (!entries || Array.isArray(entries) || typeof entries !== 'object' || !Object.entries(entries).every(([key, item]) =>
      kinds.includes(item?.kind) && typeof item.key === 'string' && item.key && key === entryKey(item.kind, item.key) &&
      typeof item.documentId === 'string' && item.documentId && (item.docNo === null || typeof item.docNo === 'string') &&
      /^[0-9a-f]{16}$/.test(item.sourceStamp) && Number.isFinite(item.startedAt))) throw new Error('보고서 작성 시작 기록을 읽지 못했습니다')
    return entries
  }
  function begin(kind, draft) {
    if (!kinds.includes(kind) || draft?.readOnly || draft?.revision !== 0) return null
    if (!draft.key || !draft.source || draft.report?.id !== draft.key) throw new Error('작성할 보고서 식별자를 확인해 주세요')
    const entries = read(), key = entryKey(kind, draft.key), sourceStamp = reportSourceStamp(draft.source), current = entries[key]
    if (current && current.sourceStamp !== sourceStamp) throw new Error('보고서 출처가 변경됐습니다. 최신 내용을 확인해 주세요')
    if (current) return { ...current, created: false }
    const started = { kind, key: draft.key, documentId: draft.report.id, docNo: draft.report.docNo ?? null, sourceStamp, startedAt: now() }
    storage.setItem(REPORT_START_STORAGE_KEY, JSON.stringify({ ...entries, [key]: started }))
    return { ...started, created: true }
  }
  return { begin, list: () => Object.values(read()), reset: () => storage.removeItem(REPORT_START_STORAGE_KEY) }
}
export async function beginReportVisit(draft, begin, isCurrent = () => true) {
  if (!draft || draft.readOnly || draft.revision !== 0 || !isCurrent()) return null
  const started = await begin()
  return isCurrent() ? started : null
}
