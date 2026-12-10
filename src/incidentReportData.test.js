import { expect, it } from 'vitest'
import { incidentReport } from './data/reports'
import { ROLE } from './role'
import { readIncidentReport, incidentReportPatch, incidentAssessment, canEditServerIncident } from './incidentReportData'
import { incidentResponse, incidentTarget } from '../tools/fixtures/incidentReport'

const read = body => readIncidentReport(body ?? incidentResponse(), incidentTarget)
it('서버 값을 기존 다섯 절·행 순서에 넣고 원본 식별자·권한·상태를 보존한다', () => {
  const raw = incidentResponse(), report = read(raw)
  expect(report.sections.map(s => [s.no, s.name, s.rows.map(r => r.k)])).toEqual(incidentReport[851].sections.map(s => [s.no, s.name, s.rows.map(r => r.k)]))
  expect(report).toMatchObject({ realIncident: true, incidentId: 27, code: '0017', batch: 'LOT-0007', docNo: raw.incident_no, incidentApproved: false })
  expect(report.serverIncident).toEqual(raw)
  expect(report.serverIncident).not.toBe(raw)
  expect(report.sections.map(s => s.filled)).toEqual([false, true, true, false, false])
  expect(report).not.toHaveProperty('incidentRevision')
})
it('null·0·빈 문자열·미제공·서버 시각을 추정이나 mock 값 없이 표시한다', () => {
  const raw = incidentResponse(); delete raw.sections.basic.equipment_name
  const report = read(raw), rows = Object.fromEntries(report.sections.flatMap(s => s.rows.map(r => [r.k, r.v])))
  expect(rows).toMatchObject({ '대상 수율': '0.000%', '비교 배치 / 평균 수율': '0배치 / 0.000%', '관할 부서': '', '투입 질량': '0.00 kg', '회수 질량': '기록 없음', '완료 여부': '진행 중' })
  expect(rows['발생 일시']).toBe('2026-12-08 12:00:00+09:00 ~ 기록 없음')
  expect(report.serverIncident.sections.basic).not.toHaveProperty('equipment_name')
  expect(incidentAssessment(report).v).toBe('')
  expect(incidentReportPatch(report, structuredClone(report), ROLE.PROCESS)).toEqual({})
})
it('허용된 한 항목의 실제 변경만 보내고 losses·버전·잠긴 값은 보내지 않는다', () => {
  const base = read(), edited = structuredClone(base)
  incidentAssessment(edited).v = '입력'; incidentAssessment(edited).first = ''; incidentAssessment(edited).editedFrom = ''
  expect(incidentReportPatch(base, edited, ROLE.PROCESS)).toEqual({ initial_assessment: '입력' })
  const next = read(incidentResponse({ sections: { ...incidentResponse().sections, quality_impact: { filled: true, initial_assessment: '입력' } } }))
  const blank = structuredClone(next); incidentAssessment(blank).v = ''
  expect(incidentReportPatch(next, blank, ROLE.PROCESS)).toEqual({ initial_assessment: '' })
})
it.each(['qa', 'locked', 'approved', 'status'])('%s 권한·승인 시각·업무 상태는 각각 편집을 차단한다', kind => {
  const raw = incidentResponse()
  if (kind === 'locked') raw.can_edit = false
  if (kind === 'approved') raw.approved_at = '2026-12-08T15:00:00+09:00'
  if (kind === 'status') raw.status = 'RCA 진행 중'
  const report = read(raw), actor = kind === 'qa' ? ROLE.QUALITY : ROLE.PROCESS
  expect(canEditServerIncident(report, actor)).toBe(false)
  expect(() => incidentReportPatch(report, report, actor)).toThrow()
  expect(report.incidentApproved).toBe(kind === 'approved')
})
it.each(['locked', 'metadata', 'layout', 'mock'])('변조한 %s 항목을 저장하지 않는다', kind => {
  const base = read(), input = structuredClone(base)
  if (kind === 'locked') input.sections[0].rows[0].v = '변조'
  if (kind === 'metadata') input.serverIncident.can_edit = false
  if (kind === 'layout') input.sections[4].rows.pop()
  if (kind === 'mock') delete input.realIncident
  expect(() => incidentReportPatch(base, input, ROLE.PROCESS)).toThrow()
})
it.each([{ incidentId: 2 }, { batch: 'OTHER' }, { code: '17' }, { docNo: 'OTHER' }])('사건·제품·배치·문서 불일치를 거부한다: %j', change => {
  expect(() => readIncidentReport(incidentResponse(), { ...incidentTarget, ...change })).toThrow()
})
