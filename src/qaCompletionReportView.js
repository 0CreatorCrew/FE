function sourceSections(capa, no) {
  const incident = capa?.source?.source?.incident?.sections ?? [], rca = capa?.source?.source?.report?.sections ?? []
  const sections = capa?.report?.sections ?? []
  return { 1: incident.filter(section => section.no === 1), 2: incident.filter(section => section.no !== 1), 3: rca,
    4: sections.filter(section => section.no !== 3), 5: sections.filter(section => section.no === 3) }[no] ?? []
}
export const COMPLETION_LINK_LABELS = { '승인 RCA 보고서': 'RCA 보고서', '완료 CAPA 보고서': 'CAPA 보고서' }
export function completionRowLabel(key, sections) {
  const prefixes = sections.map(section => `${section.name} / `).sort((a, b) => b.length - a.length)
  const prefix = prefixes.find(value => key.startsWith(value))
  return prefix ? key.slice(prefix.length) : key
}
// 표시 이름을 별도로 계산해 저장 키와 완료 당시 원문을 보존한다.
export function completionReportLabels(report, capa) {
  const labels = {}
  for (const section of report?.sections ?? []) {
    const originals = sourceSections(capa, section.no)
    labels[section.no] = Object.fromEntries(section.rows.map(row => [row.k, completionRowLabel(row.k, originals)]))
  }
  return labels
}
