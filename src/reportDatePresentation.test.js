import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { reportDateTime } from './reportDateTime'
import { reportRowDisplayValue, reportCellDisplayValue, reportTableDisplayRows } from './reportDatePresentation'
import { readIncidentReport, incidentReportPatch, incidentAssessment, canApproveServerIncident } from './incidentReportData'
import { incidentResponse, incidentTarget } from '../tools/fixtures/incidentReport'
import { readCapaFinalReport, readCapaCompletion } from './capaFinalReportData'
import { capaReportRaw } from './capaReportLayout'
import { completionReportPresentation, completionReportRaw } from './completionReportPresentation'
import { pdfRcaReport } from './data/reportPdf'
import { evaluationWriteState, acceptEvaluation, evaluationSnapshot, evaluationPatch } from './capaEvaluationWriteData'
import { effectiveness } from '../tools/fixtures/capaEffectivenessWrite'
import { canApproveFinalReport } from './capaFinalReportActions'
import { ROLE } from './role'

const stamp = '2020-08-26T08:12:59.999Z', expected = '2020-08-26 17:12'
const envelope = { incident_id: 29, capa_id: 84, capa_no: 'CAPA-fixture', status: '완료보고서 작성 중', status_label: '작성 중', can_edit: false, can_approve: false, missing_fields: [], documents: [] }
const rawCapa = () => ({ ...envelope, can_approve_report: true, report_approved_at: null, sections: {
  plan: { capa_no: 'CAPA-fixture', product_code: '17', batch_no: '717', root_causes: [], actions: [], written_date: '2020-08-26' },
  tracking: { actions: [] }, effectiveness: { approved_at: stamp } } })
const rawCompletion = () => ({ ...envelope, completion_no: 'CR-fixture', sections: {
  basic: { completion_no: 'CR-fixture', product_code: '17', batch_no: '717', occurred_from: '2020-08-26T10:08:00+09:00', occurred_to: stamp, discovered_at: stamp, reported_at: stamp },
  yield_detail: {}, causes: { root_causes: [] }, actions: { actions: [] }, qa_review: { written_at: stamp, qa_approved_at: null } } })
const row = (report, key) => report.sections.flatMap(section => section.rows).find(item => item.k === key)

describe('네 보고서의 표시 경로와 원본/쓰기 상태 분리', () => {
  it('발생보고서 실제 매핑의 기간·발견·보고 일시를 표시하되 원본·baseline·PATCH를 바꾸지 않는다', () => {
    const raw = incidentResponse(), before = structuredClone(raw)
    Object.assign(raw.sections.basic, { occurred_from: '2020-08-26T10:08:00+09:00', occurred_to: stamp, discovered_at: stamp, reported_at: stamp })
    const mapped = readIncidentReport(raw, incidentTarget), baseline = structuredClone(mapped)
    expect(reportRowDisplayValue(row(mapped,'발생 일시'))).toBe('2020-08-26 10:08 ~ '+expected)
    for (const key of ['최초 발견 일시','보고 일시']) expect(reportRowDisplayValue(row(mapped,key))).toBe(expected)
    expect(mapped).toEqual(baseline); expect(incidentReportPatch(baseline,mapped,ROLE.PROCESS)).toEqual({})
    expect(canApproveServerIncident(mapped,ROLE.PROCESS)).toBe(true)
    incidentAssessment(mapped).v = '사용자 입력'
    expect(incidentReportPatch(baseline,mapped,ROLE.PROCESS)).toEqual({initial_assessment:'사용자 입력'})
    expect(raw.sections.basic.reported_at).toBe(stamp); expect(before.sections.basic.reported_at).toBeNull()
  })
  it('RCA 보고서의 공정/QA 공통 양식·fieldId와 원문용 행이 같은 날짜 표시를 사용한다', () => {
    const mapped = pdfRcaReport({ title:'RCA 보고서', code:13, batch:851, sections:[{no:4,rows:[{cause:{id:'R1'}}]},{no:5,rows:[]}] }), before=structuredClone(mapped)
    const starts = mapped.sections.flatMap(section=>section.rows).filter(item=>['rca.start','rca.end'].includes(item.fieldId))
    expect(starts.map(reportRowDisplayValue)).toEqual(['2026-11-22 15:00','2026-11-25 11:00'])
    expect(reportRowDisplayValue({k:'다른 표시명',fieldId:'rca.start',v:stamp})).toBe(expected)
    expect(mapped).toEqual(before)
  })
  it('CAPA 실제 매핑의 승인 시각을 전용 본문/원문에서 변환하고 날짜만인 작성일과 권한을 보존한다', () => {
    const raw=rawCapa(), before=structuredClone(raw), mapped=readCapaFinalReport(raw,29), snapshot=structuredClone(mapped)
    expect(reportRowDisplayValue(row(mapped.report,'평가일'))).toBe('평가 승인: '+expected)
    expect(capaReportRaw(mapped.report).join('\n')).toContain('평가 승인: '+expected)
    expect(capaReportRaw(mapped.report).join('\n')).not.toContain(stamp)
    expect(reportRowDisplayValue(row(mapped.report,'작성일'))).toBe('2020-08-26')
    expect(canApproveFinalReport(mapped)).toBe(true);expect(mapped).toEqual(snapshot);expect(raw).toEqual(before)
  })
  it('완료보고서 실제 매핑·읽기 전용 표·원문은 같은 표시를 사용하고 parts는 원래 행을 참조한다', () => {
    const raw=rawCompletion(), before=structuredClone(raw), mapped=readCapaCompletion(raw,29), original=structuredClone(mapped)
    const sections=completionReportPresentation(mapped.report)
    expect(sections[0].rows.slice(0,3).map(item=>item.v)).toEqual(['2020-08-26 10:08 ~ '+expected,expected,expected])
    expect(sections[0].rows[0].parts[0].row).toBe(mapped.report.sections[0].rows[0])
    expect(completionReportRaw(sections,'완료 보고서').join('\n')).not.toContain(stamp)
    expect(mapped.readOnly).toBe(true);expect(mapped).toEqual(original);expect(raw).toEqual(before)
    const invalid=rawCompletion(); invalid.sections.basic.occurred_to='미확인'
    expect(completionReportPresentation(readCapaCompletion(invalid,29).report)[0].rows[0].v).toBe('2020-08-26 10:08 ~ 기록 없음')
  })
  it('관련 기록 표는 날짜 열/날짜 항목만 변환하고 임의 본문·링크·원본 셀은 그대로 둔다', () => {
    const table={columns:['항목','측정 시각','근거'],rows:[['시각 기록',stamp,'의견 '+stamp],[{documentId:'source'},null,'기록 없음']]},before=structuredClone(table)
    expect(reportTableDisplayRows(table)).toEqual([['시각 기록',expected,'의견 '+stamp],[{documentId:'source'},'기록 없음','기록 없음']])
    expect(reportCellDisplayValue(stamp,['보고 일시',stamp],1,['항목','내용'])).toBe(expected)
    expect(reportRowDisplayValue({k:'검토 의견',v:stamp})).toBe(stamp)
    expect(reportRowDisplayValue({k:'인용 / 보고 일시',sourceRef:{field:'보고 일시'},v:stamp})).toBe(expected)
    expect(reportCellDisplayValue(stamp,[{text:'본문'},stamp],1,['항목','내용'])).toBe(stamp)
    expect(table).toEqual(before)
  })
  it('표시 호출만으로 평가 dirty·저장 body·승인 기록이 달라지지 않는다', () => {
    const state=evaluationWriteState(), server=effectiveness();acceptEvaluation(state,server,evaluationSnapshot(state))
    const before=structuredClone(state)
    reportDateTime(server.review.approved_at);reportDateTime(server.updated_at)
    expect(evaluationPatch(state)).toEqual({});expect(state).toEqual(before)
    state.values.review_opinion='추가 입력'
    expect(evaluationPatch(state)).toEqual({review_opinion:'추가 입력'})
  })
  it('UTC/미국/한국 OS 시간대 모두 동일한 한국시간으로 표시한다', () => {
    const url=new URL('./reportDateTime.js',import.meta.url).href
    for (const TZ of ['UTC','America/Los_Angeles','Asia/Seoul']) {
      const output=execFileSync(process.execPath,['--input-type=module','-e',`import { reportDateTime } from ${JSON.stringify(url)};process.stdout.write(reportDateTime('2020-12-31T15:00:59Z'))`],{env:{...process.env,TZ},encoding:'utf8'})
      expect(output).toBe('2021-01-01 00:00')
    }
  })
  it('공통 편집기·CAPA 전용·표·원문 경로는 표시 함수를 쓰고 입력 textarea 값은 원본을 쓴다', () => {
    const source=name=>readFileSync(new URL('./components/'+name+'.vue',import.meta.url),'utf8')
    expect(source('ReportEditor')).toContain('const displayRowValue = reportRowDisplayValue')
    expect(source('ReportEditor')).toContain('reportTableDisplayRows(table)')
    expect(source('ReportEditor')).toContain(':value="item.row.v"')
    expect(source('CapaReportBody')).toContain('reportRowDisplayValue(entry.row)')
    expect(source('CapaReportBody')).toContain(':value="entry.row.v"')
    expect(source('ReportReadOnlyTable')).toContain('reportCellDisplayValue(cell, row, column, props.columns)')
    expect(source('ReportReadOnlyTable')).toContain(':value="cell"')
  })
})
