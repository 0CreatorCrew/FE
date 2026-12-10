import { http } from './http'
import { rcaIncidentId, rcaCategory, RCA_CATEGORIES, RCA_REVIEW, RCA_CONFIRMATION, RCA_RUN_STATUS, RCA_SOURCE_SYSTEMS, RCA_CELL_STATUS, causeLabels } from './rcaReadContract'

const invalid = () => new Error('RCA 조회 응답의 식별자와 필드를 확인하지 못했습니다. 다시 불러와 주세요.')
const list = value => { if (!Array.isArray(value)) throw invalid(); return value }
const text = value => { if (typeof value !== 'string') throw invalid(); return value }
const optionalText = value => value == null ? null : text(value)
const number = value => {
  if (value == null) return null
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '' || !Number.isFinite(Number(value))) throw invalid()
  return Number(value)
}
const review = value => { if (!RCA_REVIEW.includes(value)) throw invalid(); return value }
const category = value => { if (!RCA_CATEGORIES.some(item => item.name === value)) throw invalid(); return value }
function runValid(run) {
  return Object.values(RCA_RUN_STATUS).includes(run.status) && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(run.run_id)
    && Number.isInteger(run.run_no) && run.run_no > 0
}
function cellValid(row) {
  if (!RCA_CELL_STATUS.includes(row.status)) throw invalid()
  if (row.review_status != null) review(row.review_status)
  optionalText(row.cause_label)
  return row
}
function identity(body, id) {
  if (body?.incident_id !== rcaIncidentId(id)) throw invalid()
}
function series(points, batch) {
  const seen = new Set()
  return list(points).map(point => {
    const no = text(point.batch_no)
    if (!no || seen.has(no) || typeof point.is_focus !== 'boolean' || typeof point.is_outlier !== 'boolean' || point.is_focus && no !== batch) throw invalid()
    seen.add(no)
    return { ...point, value: number(point.value) }
  })
}
function candidate(row, index) {
  const codes = list(row.hypothesis_codes).map(text)
  return { ...row, key: `${codes.join(':')}:${index}`, id: text(row.label), name: text(row.title), stage: text(row.process_tag),
    sub: [text(row.subtitle), review(row.review_status)].join(' / '),
    value: number(row.value_number) ?? optionalText(row.value), unit: row.value_number == null ? null : optionalText(row.value_unit),
    open: row.review_status !== '채택' }
}
function factor(row, batch) {
  const points = series(row.series, batch), labels = list(row.related_causes).map(text)
  category(row.category_6m)
  return { raw: row, real: true, key: `${row.order}:${row.variable ?? row.label}`, name: text(row.label), unit: optionalText(row.unit),
    current: optionalText(row.current_value) ?? '기록 없음', tags: labels, used: causeLabels(labels),
    batches: points.map(point => point.batch_no), values: points.map(point => point.value), focuses: points.map(point => point.is_focus) }
}
function why(row) {
  review(row.review_status)
  return { ...row, key: text(row.hypothesis_code), id: row.cause_label ?? '?', short: text(row.title), stopReason: optionalText(row.stop_reason),
    reviewStatus: row.review_status, whys: list(row.steps).map(step => {
      if (!RCA_CONFIRMATION.includes(step.confirmation) || !Number.isInteger(step.seq) || step.seq < 1) throw invalid()
      const evidence = list(step.evidence).map(item => ({ ...item, summary: text(item.summary) }))
      return { ...step, q: text(step.question), a: text(step.answer), confirmed: step.confirmation === '확인',
        evidence, evidenceText: evidence.map(item => item.summary).join(' / ') }
    }) }
}
function comparisonRow(row, index) {
  const focus = number(row.focus_value), previous = number(row.case_value), diff = number(row.diff)
  const max = Math.max(focus ?? 0, previous ?? 0)
  const measured = focus != null && previous != null && Math.min(focus, previous) >= 0 && max > 0
  const show = (value, label) => optionalText(label) ?? (value == null ? '기록 없음' : value.toLocaleString('ko-KR', { maximumFractionDigits: 20 }))
  return { ...row, key: `${row.variable ?? row.label}:${index}`, name: text(row.label), unit: optionalText(row.unit),
    current: show(focus, row.focus_text), previous: show(previous, row.case_text),
    difference: diff == null ? '기록 없음' : (diff > 0 ? '+' : '') + diff.toLocaleString('ko-KR', { maximumFractionDigits: 20 }),
    widths: measured ? [focus / max * 100 + '%', previous / max * 100 + '%'] : null, bad: false }
}
function similarCase(row) {
  return { ...row, no: text(row.batch_no), why: text(row.reason),
    when: optionalText(row.work_start)?.slice(0, 10).replaceAll('-', '.') ?? '기록 없음',
    rows: list(row.rows).map(comparisonRow) }
}
export function readRcaResult(body, id) {
  identity(body, id)
  if (!Number.isSafeInteger(body.rca_id) || body.rca_id <= 0 || !Object.hasOwn(body, 'run')) throw invalid()
  const batch = text(body.focus?.batch_no)
  if (!batch) throw invalid()
  if (body.run != null && !runValid(body.run)) throw invalid()
  const six = list(body.six_m).map(row => ({ ...cellValid(row), m: category(row.category_6m), tab: RCA_CATEGORIES.find(item => item.name === row.category_6m).id,
    result: row.cause_label ?? row.review_status ?? row.status, v: optionalText(row.title) ?? '기록 없음', sub: optionalText(row.detail) }))
  if (new Set(six.map(row => row.m)).size !== six.length) throw invalid()
  return { raw: body, incident_id: body.incident_id, rca_id: body.rca_id, rca_no: text(body.rca_no), run: body.run, steps: list(body.steps),
    real: true, batch, rcaNo: body.rca_no, six, whys: list(body.five_whys).map(why),
    cards: list(body.cause_candidates).map(candidate), charts: list(body.factors).map(row => factor(row, batch)),
    focus: { ...body.focus, yield_pct: number(body.focus.yield_pct), yield_lower_limit: number(body.focus.yield_lower_limit), shortfall_pct: number(body.focus.shortfall_pct) },
    hypotheses: list(body.hypotheses), similar_cases: list(body.similar_cases), limitations: optionalText(body.limitations),
    similar: { real: true, now: { no: batch }, cases: list(body.similar_cases).map(similarCase) } }
}
export function readRcaEvidence(body, id, tab, result) {
  identity(body, id)
  const selected = rcaCategory(tab)
  if (body.category_6m !== selected.name || result.incident_id !== rcaIncidentId(id)) throw invalid()
  const rows = list(body.rows).map(row => {
    if (!RCA_SOURCE_SYSTEMS.includes(row.source_system)) throw invalid()
    return { ...row, used: causeLabels(list(row.related_causes).map(text)),
    statuses: row.related_causes.filter(value => !causeLabels([value]).length),
    cells: [text(row.data_item), optionalText(row.current_value) ?? '기록 없음', optionalText(row.usual_value) ?? '기록 없음'] }
  })
  const charts = list(body.series).map(row => {
    const points = series(row.points, result.batch)
    const used = [...new Set(rows.filter(item => item.variable === row.variable).flatMap(item => item.used))]
    return { real: true, key: text(row.variable), name: text(row.label), unit: optionalText(row.unit), used,
      batches: points.map(point => point.batch_no), values: points.map(point => point.value), focuses: points.map(point => point.is_focus) }
  })
  const judgement = result.six.find(row => row.m === selected.name)?.review_status
  return { ...body, id: selected.id, name: selected.name, charts, usedBy: [...new Set(rows.flatMap(row => row.used))],
    extra: { title: `${selected.name} 기록`, rows: [
      ...(body.summary ? [{ k: `가설${judgement ? ` (${judgement})` : ''}`, v: text(body.summary) }] : []),
      ...rows.map(row => ({ k: `${row.data_item} (${text(row.source_system)})`, v: optionalText(row.data_detail) ?? '기록 없음' })),
    ] }, table: { head: ['항목', text(body.current_label), text(body.usual_label)], rows } }
}
export function createRcaReadApi(transport = http) {
  return {
    result: async (id, options) => readRcaResult(await transport.get(`/rca/${rcaIncidentId(id)}`, undefined, { ...options, expectedStatus: 200 }), id),
    evidence: async (id, tab, result, options) => readRcaEvidence(await transport.get(`/rca/${rcaIncidentId(id)}/evidence`, { category_6m: rcaCategory(tab).name }, { ...options, expectedStatus: 200 }), id, tab, result),
  }
}

export async function restartRcaAnalysis(id, options = {}) {
  const incidentId = rcaIncidentId(id)
  const result = await http.post(`/rca/${incidentId}`, undefined, { ...options, expectedStatus: 202 })
  if (result?.incident_id !== incidentId || !result.run || !runValid(result.run)) throw invalid()
  return result
}
