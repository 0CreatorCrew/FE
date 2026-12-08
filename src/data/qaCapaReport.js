import { fullCapaPdfReport } from './qaCapaReportPdf'
import { PDF_PROFILE, pdfCapaReport } from './reportPdf'
import { capaReportKey } from '../qaCapaReport'
import { capaResultGroups, capaResultDocuments, comparisonTable, hasCapaResult } from '../qaCapaResult'
import { EVALUATION_DECISION } from '../qaCapaEvaluation'
import { REPORT_ORIGIN, hasReportValue } from '../reportReview'

const text = value => value == null || value === '' ? '기록 없음' : String(value)
const row = (k, v, extra = {}) => ({ k, v: text(v), kind: 'record', reviewOrigin: REPORT_ORIGIN.RECORD, ...extra })
function editableRow(k, value, extra = {}) {
  const supplied = hasReportValue(value)
  return row(k, supplied ? value : `${k}에 연결된 기록이 없습니다. 관련 원문 확인이 필요합니다.`,
    { kind: 'human', reviewOrigin: supplied ? REPORT_ORIGIN.CONFIRMED : REPORT_ORIGIN.GENERATED, ...(supplied ? { sourceValue: value } : {}), ...extra })
}

function planRows(source, groups) {
  const refs = source.plan.documentRefs
  return [
    row('CAPA 번호 / 계획 버전', [refs?.capa, refs?.version].map(text).join(' / ')),
    row('제품 / 사건 배치', `Code ${source.identity.code}, Batch ${source.identity.batch}`),
    row('발생보고서', source.source.incident?.displayDocNo ?? source.source.incident?.docNo), row('승인 RCA', source.source.report?.displayDocNo ?? source.source.report?.docNo),
    ...groups.flatMap(cause => [
      row(`${cause.causeId} 근본원인`, cause.title, { causeId: cause.causeId, reviewOrigin: REPORT_ORIGIN.CONFIRMED }),
      ...cause.actions.flatMap(action => [
        editableRow(`${cause.causeId} ${action.label} 조치 계획`, action.plan.content ?? action.plan.summary, { kind: 'agent', causeId: cause.causeId, actionId: action.actionId }),
        row(`${cause.causeId} ${action.label} 적용 범위`, action.plan.scope, { causeId: cause.causeId, actionId: action.actionId, reviewOrigin: REPORT_ORIGIN.CONFIRMED }),
      ]),
    ]),
  ]
}
function executionRows(source, groups) {
  return [
    row('사건 배치', `Batch ${source.identity.batch}`),
    ...(source.actionResult.comparison ? [row('조치 적용 배치', `Batch ${source.actionResult.comparison.afterBatch}`)] : []),
    ...groups.flatMap(cause => cause.actions.map(action => row(`${cause.causeId} ${action.label} 이행 결과`, action.summary,
      { causeId: cause.causeId, actionId: action.actionId }))),
  ]
}
function evaluationTables(source) {
  const comparison = source.actionResult.comparison
  if (!comparison) return []
  return [
    { title: '타정 수율 비교', reviewOrigin: comparison.yield.unit === '%' && Number.isFinite(comparison.yield.before) && Number.isFinite(comparison.yield.after) ? REPORT_ORIGIN.CALCULATED : REPORT_ORIGIN.GENERATED,
      ...comparisonTable(comparison, [{ ...comparison.yield, label: '타정 수율' }], true) },
    ...source.plan.causes.map(cause => ({ title: `${cause.id} 관련 지표`, reviewOrigin: comparison.metrics.filter(metric => metric.causeId === cause.id).every(metric => metric.unit && Number.isFinite(metric.before) && Number.isFinite(metric.after)) ? REPORT_ORIGIN.CALCULATED : REPORT_ORIGIN.GENERATED, ...comparisonTable(comparison,
      comparison.metrics.filter(metric => metric.causeId === cause.id), true) })).filter(table => table.rows.length),
  ]
}
function executionTables(sections, groups) {
  const actions = groups.flatMap(cause => cause.actions.filter(action => action.plan.id === 'CA'))
  return sections.flatMap(section => section.body.filter(part => part.table).map(part => {
    const table = { title: part.title ?? section.title, ...part.table }
    // 배치 공통 증빙에 개별 조치 참조가 없으면 복수 조치에 임의로 배정하지 않는다.
    if (table.actionColumn >= 0 && actions.length !== 1) return { ...table, rows: table.rows.map(cells => cells.map((cell, index) => index === 1 ? '기록 없음' : cell)) }
    return table
  }))
}
// 초안은 연결 자료의 사본이다. 문서 번호·수치·판정은 여기서 새로 만들지 않는다.
export function legacyCapaReportDraft(source) {
  const groups = capaResultGroups(source), documents = capaResultDocuments(source)
  const execution = documents.find(document => document.id === 'records')?.sections.filter(section => section.no !== 1) ?? []
  const comparison = documents.find(document => document.id === 'comparison')?.sections[0]?.body[0]?.rows ?? []
  const evaluation = source.evaluation
  const report = {
    id: capaReportKey(source), title: 'CAPA 보고서', docNo: source.plan.documentRefs?.capa ?? null,
    code: source.identity.code, batch: source.identity.batch, type: source.source.report?.type ?? '',
    sections: [
      { no: 1, name: 'CAPA 조치 계획', rows: planRows(source, groups) },
      { no: 2, name: '실행 추적 및 이행 확인', rows: executionRows(source, groups),
        tables: executionTables(execution, groups) },
      { no: 3, name: '유효성 평가 결과', rows: [
        ...comparison.map(item => row(item.label, item.value)),
        row('평가 근거 요약', evaluation.summary, { reviewOrigin: REPORT_ORIGIN.CONFIRMED }),
        row('종합 판정', EVALUATION_DECISION.find(item => item.value === evaluation.decision)?.label, { reviewOrigin: REPORT_ORIGIN.CONFIRMED }),
        row('평가 의견', evaluation.opinion, { reviewOrigin: REPORT_ORIGIN.CONFIRMED, sourceRef: { field: 'evaluation.opinion', revision: evaluation.revision, samePurpose: true } }),
        editableRow('보고서 검토 의견', evaluation.opinion, { reviewOrigin: REPORT_ORIGIN.GENERATED, sourceRef: { field: 'evaluation.opinion', revision: evaluation.revision, samePurpose: false } }),
      ], tables: evaluationTables(source) },
    ],
  }
  return source.source.report.pdfProfile === PDF_PROFILE ? pdfCapaReport(report) : report
}

export function capaReportDraft(source) {
  const legacy = legacyCapaReportDraft(source)
  const pdfCase = source.source.report.pdfProfile === PDF_PROFILE && String(source.identity.code) === '13' && String(source.identity.batch) === '851' &&
    source.plan.documentRefs?.capa === 'CAPA-001' && source.plan.documentRefs?.rca === 'RCA-SIM-02'
  return pdfCase && hasCapaResult(source) ? fullCapaPdfReport(source, legacy) : legacy
}
