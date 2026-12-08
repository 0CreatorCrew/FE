import { pdfCapa, pdfSources } from './reportPdf'
import { CAPA_PDF_FORM_VERSION } from '../reportFields'
import { REPORT_ORIGIN } from '../reportReview'
import { capaResultGroups } from '../qaCapaResult'

const copy = value => JSON.parse(JSON.stringify(value))
const record = (k, value, page, extra = {}) => ({ k, v: value == null ? '' : String(value), kind: 'record', reviewOrigin: REPORT_ORIGIN.RECORD,
  sourceRef: { document: 'CAPA-001', page, field: extra.fieldId ?? k, sourceHash: pdfSources.capa.sha256 }, ...extra })
const oldRow = (report, no, key) => {
  const row = report.sections.find(section => section.no === no).rows.find(item => item.k === key)
  return row ? copy(row) : undefined
}
const paperCause = cause => cause.reference?.document === 'RCA-SIM-02' && cause.reference?.id === 'R1'

function information(source) {
  const refs = source.plan.documentRefs, fields = source.plan.reportFields ?? {}
  return [record('CAPA 번호', refs?.capa, 1), record('계획 버전', refs?.version, 1),
    record('제품', `Code ${source.identity.code}`, 1), record('사건 배치', `Batch ${source.identity.batch}`, 1),
    record('CAPA 책임자', fields.owner ?? pdfCapa.owner, 1), record('작성일', fields.writtenAt ?? pdfCapa.writtenAt, 1)]
}
function causeRows(source, report) {
  return capaResultGroups(source).flatMap(group => {
    const cause = source.plan.causes.find(item => item.id === group.causeId), supplied = paperCause(cause)
    const original = oldRow(report, 1, `${group.causeId} 근본원인`)
    const root = supplied ? { ...original, ...record(original.k, pdfCapa.linkedCause, 1, { causeId: group.causeId }) } : original
    root.label = `${group.causeId} 연계 원인 / 위험`; root.fieldId = 'capa.linkedCause'
    const immediate = supplied ? [record(`${group.causeId} 즉시조치`, pdfCapa.immediate, 1, { causeId: group.causeId, fieldId: 'capa.action' })] : []
    return [root, ...immediate, ...group.actions.flatMap(action => [
      record(`${group.causeId} ${action.label} 조치 ID`, action.actionId, 1, { causeId: group.causeId, actionId: action.actionId }),
      record(`${group.causeId} ${action.label} 조치 유형`, action.plan.id === 'CA' ? '시정조치(CA)' : action.plan.id === 'PA' ? '예방조치(PA)' : action.plan.id,
        1, { causeId: group.causeId, actionId: action.actionId }),
      oldRow(report, 1, `${group.causeId} ${action.label} 조치 계획`), oldRow(report, 1, `${group.causeId} ${action.label} 적용 범위`),
    ])]
  })
}
function planRows(source, report) {
  const fields = source.plan.reportFields ?? {}, incident = oldRow(report, 1, '발생보고서'), rca = oldRow(report, 1, '승인 RCA')
  incident.label = '발생보고서 번호'; rca.label = 'RCA 번호'
  return [...information(source), incident, rca, ...causeRows(source, report),
    record('조치 담당자', fields.actionOwner ?? pdfCapa.actionOwner, 1), record('완료기한', fields.deadline ?? pdfCapa.deadline, 1)]
}
function executionRows(source, report) {
  const fields = source.actionResult.reportFields ?? {}
  return [record('진행 상태', fields.status ?? pdfCapa.status, 2, { label: '진행 상태 (원본 사례)' }),
    record('상태 갱신일', fields.updatedAt ?? pdfCapa.updatedAt, 2), record('실제 완료일', fields.completedAt ?? pdfCapa.completedAt, 2),
    record('실행 증빙 참조', fields.evidence ?? pdfCapa.evidence, 2), record('비고', fields.note ?? pdfCapa.note, 2, { fieldId: 'capa.note' }),
    ...copy(report.sections[1].rows)]
}
function evaluationRows(source, report) {
  const fields = source.evaluation.reportFields ?? {}, old = report.sections[2].rows
  const criterion = oldRow(report, 3, '수율 하한') ?? record('수율 하한', pdfCapa.criteria, 3), reason = oldRow(report, 3, '평가 근거 요약'), decision = oldRow(report, 3, '종합 판정')
  criterion.label = '사전 합격기준'; criterion.fieldId = 'capa.criteria'; criterion.sourceRef = record(criterion.k, criterion.v, 3).sourceRef
  reason.label = '판정 근거 (원본 사례)'; reason.fieldId = 'capa.reason'; reason.sourceRef = record(reason.k, reason.v, 3).sourceRef
  decision.label = '현재 평가 판정'
  return [record('평가 진행일시', fields.startedAt ?? pdfCapa.evaluationStartedAt, 2),
    record('평가 지표 / 방법', fields.method ?? pdfCapa.method, 2, { fieldId: 'capa.method' }),
    record('관찰 범위 / 데이터', fields.observation ?? pdfCapa.observation, 2, { fieldId: 'capa.observation' }),
    record('관찰기간 / 주기', fields.period ?? pdfCapa.period, 2, { fieldId: 'capa.period' }), criterion,
    record('평가 결과 / 증빙', fields.results ?? pdfCapa.results, 3),
    record('유효성 판정', fields.decision ?? pdfCapa.decision, 3, { label: '유효성 판정 (원본 사례)', fieldId: 'capa.decision' }),
    record('평가일', fields.evaluatedAt ?? pdfCapa.evaluatedAt, 3), reason,
    ...copy(old.filter(row => !['수율 하한', '평가 근거 요약', '종합 판정'].includes(row.k))), decision]
}
// PDF 문장은 원본 사례의 본문이다. 저장·평가·종결 상태는 source의 현재 업무 상태만 따른다.
export function fullCapaPdfReport(source, legacy) {
  const report = copy(legacy)
  report.capaFormVersion = CAPA_PDF_FORM_VERSION
  report.sections[0].rows = planRows(source, legacy)
  report.sections[1].rows = executionRows(source, legacy)
  report.sections[2].name = '유효성 평가 및 종결'
  report.sections[2].rows = evaluationRows(source, legacy)
  return report
}
