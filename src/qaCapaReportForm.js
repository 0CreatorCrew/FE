import { CAPA_PDF_FORM_VERSION } from './reportFields'

const copy = value => JSON.parse(JSON.stringify(value))
const sameReport = (a, b) => a?.id === b?.id && a?.docNo === b?.docNo && String(a?.code) === String(b?.code) && String(a?.batch) === String(b?.batch)
const COMBINED_KEYS = new Set(['CAPA 번호 / 계획 버전', '제품 / 사건 배치'])
function mergeRow(previous, fresh, baseline) {
  if (!previous) return copy(fresh)
  const changed = previous.editedFrom !== undefined || previous.review || !baseline || previous.v !== baseline.v
  return changed ? { ...copy(fresh), ...copy(previous), ...(fresh.label ? { label: fresh.label } : {}), ...(fresh.fieldId ? { fieldId: fresh.fieldId } : {}) } : copy(fresh)
}
// 조회에서는 사본만 보완한다. 저장된 원문은 명시적 임시저장·완료가 성공할 때까지 쓰지 않는다.
export function extendCapaReportDraft(original, fresh, baseline) {
  if (fresh?.capaFormVersion !== CAPA_PDF_FORM_VERSION) return copy(original)
  if (!sameReport(original, fresh) || baseline && !sameReport(original, baseline)) throw new Error('보고서 사건과 버전을 확인해 주세요')
  if (original.capaFormVersion === CAPA_PDF_FORM_VERSION) return copy(original)
  const next = { ...copy(original), capaFormVersion: CAPA_PDF_FORM_VERSION }
  next.sections = original.sections.map(section => {
    const target = fresh.sections.find(item => item.no === section.no), before = baseline?.sections.find(item => item.no === section.no)
    const rows = target.rows.map(row => mergeRow(section.rows.find(item => item.k === row.k), row, before?.rows.find(item => item.k === row.k)))
    for (const row of section.rows.filter(item => !target.rows.some(targetRow => targetRow.k === item.k))) {
      const unchanged = row.editedFrom === undefined && !row.review && row.v === before?.rows.find(item => item.k === row.k)?.v
      rows.push({ ...copy(row), ...(COMBINED_KEYS.has(row.k) && unchanged ? { displayHidden: true } : {}) })
    }
    return { ...copy(section), name: section.name === before?.name ? target.name : section.name, rows }
  })
  return next
}
