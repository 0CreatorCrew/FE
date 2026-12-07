import { capaReportKey } from '../qaCapaReport'
import { capaResultGroups, capaResultDocuments, comparisonTable } from '../qaCapaResult'
import { EVALUATION_DECISION } from '../qaCapaEvaluation'

const text = value => value == null || value === '' ? '기록 없음' : String(value)
const row = (k, v, extra = {}) => ({ k, v: text(v), kind: 'record', ...extra })

function planRows(source, groups) {
  const refs = source.plan.documentRefs
  return [
    row('CAPA 번호 / 계획 버전', [refs?.capa, refs?.version].map(text).join(' / ')),
    row('제품 / 사건 배치', `Code ${source.identity.code}, Batch ${source.identity.batch}`),
    row('발생보고서', source.source.incident?.docNo), row('승인 RCA', source.source.report?.docNo),
    ...groups.flatMap(cause => [
      row(`${cause.causeId} 근본원인`, cause.title, { causeId: cause.causeId }),
      ...cause.actions.flatMap(action => [
        row(`${cause.causeId} ${action.label} 조치 계획`, action.plan.content ?? action.plan.summary, { kind: 'agent', causeId: cause.causeId, actionId: action.actionId }),
        row(`${cause.causeId} ${action.label} 적용 범위`, action.plan.scope, { causeId: cause.causeId, actionId: action.actionId }),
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
    { title: '타정 수율 비교', ...comparisonTable(comparison, [{ ...comparison.yield, label: '타정 수율' }], true) },
    ...source.plan.causes.map(cause => ({ title: `${cause.id} 관련 지표`, ...comparisonTable(comparison,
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
export function capaReportDraft(source) {
  const groups = capaResultGroups(source), documents = capaResultDocuments(source)
  const execution = documents.find(document => document.id === 'records')?.sections.filter(section => section.no !== 1) ?? []
  const comparison = documents.find(document => document.id === 'comparison')?.sections[0]?.body[0]?.rows ?? []
  const evaluation = source.evaluation
  return {
    id: capaReportKey(source), title: 'CAPA 보고서', docNo: source.plan.documentRefs?.capa ?? null,
    code: source.identity.code, batch: source.identity.batch, type: source.source.report?.type ?? '',
    sections: [
      { no: 1, name: 'CAPA 조치 계획', rows: planRows(source, groups) },
      { no: 2, name: '실행 추적 및 이행 확인', rows: executionRows(source, groups),
        tables: executionTables(execution, groups) },
      { no: 3, name: '유효성 평가 결과', rows: [
        ...comparison.map(item => row(item.label, item.value)),
        row('평가 근거 요약', evaluation.summary),
        row('종합 판정', EVALUATION_DECISION.find(item => item.value === evaluation.decision)?.label),
        row('평가 의견', evaluation.opinion),
        row('보고서 검토 의견', evaluation.opinion, { kind: 'human' }),
      ], tables: evaluationTables(source) },
    ],
  }
}
