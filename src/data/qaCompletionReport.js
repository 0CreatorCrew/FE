import { PDF_PROFILE, pdfCompletionReport } from './reportPdf'
import { completionReportKey, canWriteCompletionReport } from '../qaCompletionReport'
import { EVALUATION_DECISION } from '../qaCapaEvaluation'
import { REPORT_ORIGIN, hasReportValue, reportRowOrigin } from '../reportReview'

const copy = value => JSON.parse(JSON.stringify(value))
const text = value => value == null || value === '' ? '기록 없음' : String(value)
const row = (k, v, extra = {}) => ({ k, v: text(v), kind: 'record', reviewOrigin: REPORT_ORIGIN.RECORD, ...extra })
const reportRows = (sections, type) => sections.flatMap(section => section.rows.map(item => ({ ...copy(item), k: `${section.name} / ${item.k}`, v: text(item.v), kind: 'record', reviewOrigin: REPORT_ORIGIN.CONFIRMED, sourceRef: { field: item.k, section: section.no, origin: reportRowOrigin(item, type), samePurpose: true } })))
const reportTables = sections => sections.flatMap(section => copy(section.tables ?? []))

function informationRows(capa) {
  const source = capa.source, incident = source.source.incident
  return [
    row('문서번호', null), row('제품 / 배치', `Code ${source.identity.code} / Batch ${source.identity.batch}`),
    ...incident.sections.filter(section => section.no === 1).flatMap(section => section.rows
      .filter(item => !['대상 제품', '배치 번호'].includes(item.k)).map(item => row(item.k, item.v))),
    row('연계 보고서', [incident.displayDocNo ?? incident.docNo, source.source.report.displayDocNo ?? source.source.report.docNo, capa.report.docNo].map(text).join(' / ')),
    row('완료 CAPA 보고서 버전', capa.revision),
  ]
}
function linkedReports(capa) {
  const source = capa.source
  return { title: '연계 보고서', columns: ['보고서', '문서번호', '열람'], actionColumn: 2, rows: [
    ['발생보고서', text(source.source.incident.displayDocNo ?? source.source.incident.docNo), { documentId: 'incident', section: 1 }],
    ['승인 RCA 보고서', text(source.source.report.displayDocNo ?? source.source.report.docNo), { documentId: 'rca', section: 1 }],
    ['완료 CAPA 보고서', text(capa.report.docNo), { documentId: 'capa', section: 1 }],
  ] }
}
function conclusionRow(capa) {
  const original = capa.source.source.report.sections.flatMap(section => section.rows)
    .find(item => ['RCA 조사 결론', '조사 결론', '최종 조사 결론'].includes(item.k) && hasReportValue(item.v))
  if (original) return row('RCA 조사 결론', original.v, { kind: 'human', reviewOrigin: REPORT_ORIGIN.CONFIRMED, sourceValue: original.v, sourceRef: { field: original.k, document: capa.source.source.report.docNo, samePurpose: true } })
  const causes = capa.source.plan.causes.map(cause => `${cause.id} ${cause.title}`).join(', ')
  const results = capa.report.sections.find(section => section.no === 2)?.rows.filter(item => item.actionId && hasReportValue(item.v)).map(item => `${item.k}: ${item.v}`).join('\n')
  const draft = [`승인 RCA의 ${causes || '근본원인 기록'}에 연결된 조치 결과를 검토한다.`, results || '연결된 이행 기록의 추가 확인이 필요하다.', '원인과 조치 결과의 연관성을 확인하여 조사 결론을 검토한다.'].join('\n')
  return row('RCA 조사 결론', draft, { kind: 'human', reviewOrigin: REPORT_ORIGIN.GENERATED })
}
function finalOpinionRow(capa) {
  const original = capa.report.sections.find(section => section.no === 3)?.rows.find(item => item.k === '보고서 검토 의견' && hasReportValue(item.v))
  const opinion = original?.v ?? capa.source.evaluation.opinion
  return hasReportValue(opinion) ? row('QA 최종 검토 의견', opinion, { kind: 'human', reviewOrigin: REPORT_ORIGIN.GENERATED, sourceRef: { field: original ? '보고서 검토 의견' : 'evaluation.opinion', document: original ? capa.report.docNo : null, revision: original ? capa.revision : capa.source.evaluation.revision, samePurpose: false } })
    : row('QA 최종 검토 의견', '연결된 CAPA 및 완료 평가의 원문을 확인하여 QA 최종 검토 의견을 검토한다.', { kind: 'human', reviewOrigin: REPORT_ORIGIN.GENERATED })
}
// 완료 CAPA의 실제 저장 본문을 사용하며 최초 초안을 다시 만들지 않는다.
export function completionReportDraft(capa) {
  if (!canWriteCompletionReport(capa)) throw new Error('작성 완료된 CAPA 보고서가 없습니다')
  const source = capa.source, evaluation = source.evaluation
  const execution = capa.report.sections.filter(section => section.no !== 3)
  const assessed = capa.report.sections.filter(section => section.no === 3)
  const report = {
    id: completionReportKey(capa), title: '완료보고서', docNo: null,
    code: source.identity.code, batch: source.identity.batch, type: capa.report.type,
    sections: [
      { no: 1, name: '발생 및 보고 정보', rows: informationRows(capa), tables: [linkedReports(capa)] },
      { no: 2, name: '발생 및 수율 상세', rows: reportRows(source.source.incident.sections.filter(section => section.no !== 1), 'incident') },
      { no: 3, name: '근본원인 조사 결과', rows: reportRows(source.source.report.sections, 'rca'), tables: reportTables(source.source.report.sections) },
      { no: 4, name: '조치 확인 및 RCA 조사 결론', rows: [
        ...reportRows(execution, 'capa'), conclusionRow(capa),
      ], tables: reportTables(execution) },
      { no: 5, name: 'QA 검토 및 조사 완료', rows: [
        row('RCA 승인 검토 의견', source.source.review.comment, { reviewOrigin: REPORT_ORIGIN.CONFIRMED }),
        row('완료 평가 버전', evaluation.revision),
        row('유효성 평가 판정', EVALUATION_DECISION.find(item => item.value === evaluation.decision)?.label, { reviewOrigin: REPORT_ORIGIN.CONFIRMED }),
        row('유효성 평가 의견', evaluation.opinion, { reviewOrigin: REPORT_ORIGIN.CONFIRMED }),
        ...reportRows(assessed, 'capa'), finalOpinionRow(capa),
      ], tables: reportTables(assessed) },
    ],
  }
  return capa.source.source.report.pdfProfile === PDF_PROFILE ? pdfCompletionReport(report) : report
}
