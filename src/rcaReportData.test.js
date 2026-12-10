import { reportRowDisplayValue } from './reportDatePresentation'
import { describe, expect, it } from 'vitest'
import { readRcaReport, rcaReportFields, rcaReportMissing, rcaReportPatch, canEditRcaReport, canSubmitRcaReport, rcaReportRowEditable } from './rcaReportData'
import { reportFieldPolicy, policyRowReview, canEditReportField, applyPolicyEdits, FIELD_REVIEW } from './reportFieldPolicy'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
const session = { ready: true, actor: 'process', personId: 7 }
const read = body => readRcaReport(body, { incidentId: body.incident_id })
const copy = value => JSON.parse(JSON.stringify(value))
const change = (report, key, value) => { rcaReportFields(report).find(row => row.serverField.key === key).v = value; return report }
it('6개 절·순서·문서번호·서버 원문과 모든 가설 판정·5 Why 행을 보존한다', () => {
  const body = rcaReportFixture(), before = copy(body), report = read(body)
  expect(report).toMatchObject({ incidentId: 2, rcaId: 22, code: '013', batch: '00851', docNo: 'RCA-fixture-2' })
  expect(report.sections.map(s => s.no)).toEqual([1, 2, 3, 4, 5, 6])
  expect(report.sections[2].tables.map(t => t.rows[0][3])).toEqual(['채택', '보류', '기각', '미확인'])
  expect(report.sections[4].tables).toHaveLength(4)
  expect(report.sections[4].tables[1].rows[0]).toEqual(['1', '왜?', '확인된 답\n원문', '추정', '값: 기록 없음\n기록: 근거 원문'])
  expect(report.serverRcaReport).toEqual(before); expect(body).toEqual(before)
  expect(report.sections[2].rows[0].v).toBe('기록 없음')
  expect(report).not.toHaveProperty('flow'); expect(report).not.toHaveProperty('revision')
})
it('없는 가설·근본원인·5Why·이미지를 만들어 채우지 않는다', () => {
  const body = rcaReportFixture(); body.sections.fishbone.categories = []; body.sections.five_why.chains = []; body.sections.root_causes.items = []
  const report = read(body)
  expect(report.sections[2].tables).toEqual([]); expect(report.sections[4].tables).toEqual([]); expect(report.sections[3].rows).toEqual([])
  expect(report.sections[2]).not.toHaveProperty('figures')
})
it.each(['incidentId', 'rcaId', 'incidentNo', 'docNo', 'code', 'batch'])('진입 %s 불일치는 서버 식별자로 덮지 않고 차단한다', key => {
  expect(() => readRcaReport(rcaReportFixture(), { incidentId: 2, [key]: '9999' })).toThrow('식별자')
})
it('서버 원인번호 7을 R1이나 배열 index로 바꾸지 않고 변경한 키만 PATCH한다', () => {
  const report = read(rcaReportFixture()), edited = change(copy(report), 'root_cause:7:cause_desc', '새 원인')
  change(edited, 'observed_problem', '새 문제')
  expect(rcaReportPatch(report, edited, session)).toEqual({ fields: { observed_problem: '새 문제', 'root_cause:7:cause_desc': '새 원인' } })
  expect(rcaReportPatch(report, copy(report), session)).toEqual({ fields: {} })
})
it('서버 null과 빈 표시값을 보존하고 무변경 null을 전송하지 않는다', () => {
  const report = read(rcaReportFixture()); expect(rcaReportFields(report).find(row => row.serverField.key === 'investigation_scope').serverField.value).toBeNull()
  expect(rcaReportPatch(report, change(copy(report), 'observed_problem', ''), session)).toEqual({ fields: { observed_problem: '' } })
})
it.each(['edited', 'editable'])('%s는 검토 확인 여부와 관계없이 현재 권한이면 다시 편집할 수 있다', state => {
  const body = rcaReportFixture(); body.sections.observed_problem.observed_problem.state = state
  const report = read(body), row = report.sections[1].rows[0]
  row.review = { scope: 'proof', value: row.v }
  const policy = reportFieldPolicy(report, 'process', 'rca')
  expect(rcaReportRowEditable(report, row, session)).toBe(true)
  expect(canEditReportField('process', 'rca', false, policyRowReview(row, 2, policy, 'proof'))).toBe(true)
})
it.each(['locked', undefined, 'future-state'])('%s 필드는 화면·이벤트 정책과 payload에서 잠긴다', state => {
  const body = rcaReportFixture(); body.sections.observed_problem.observed_problem.state = state
  const report = read(body), policy = reportFieldPolicy(report, 'process', 'rca')
  expect(policyRowReview(report.sections[1].rows[0], 2, policy, '')).toBe(FIELD_REVIEW.FILLED)
  expect(() => rcaReportPatch(report, change(copy(report), 'observed_problem', '침입'), session)).toThrow('잠긴')
})
it.each([{ ...session, actor: 'quality' }, { ...session, personId: null }, { ...session, ready: false }])('QA·인증 미확정은 can_approve=true여도 쓰기 불가 %j', user => {
  const body = rcaReportFixture(); body.can_approve = true; const report = read(body)
  expect(canEditRcaReport(report, user)).toBe(false); expect(canSubmitRcaReport(report, user)).toBe(false)
  expect(() => rcaReportPatch(report, change(copy(report), 'observed_problem', '변경'), user)).toThrow('권한')
})
it('비담당자 can_edit=false와 쓰기 불가능 상태·제출 권한을 독립적으로 적용한다', () => {
  const body = rcaReportFixture(); body.can_edit = false
  expect(canEditRcaReport(read(body), session)).toBe(false)
  body.can_edit = true; body.status = 'RCA 보고서 검토 중'
  expect(canEditRcaReport(read(body), session)).toBe(false)
  body.status = 'RCA 보고서 작성 중'; body.can_submit = false
  expect(canEditRcaReport(read(body), session)).toBe(true); expect(canSubmitRcaReport(read(body), session)).toBe(false)
})
describe('Raw·미리보기 사본·위조 이벤트에서 잠긴 자료를 전송하지 않는다', () => {
  const attacks = [r => { r.docNo = '다른 문서' }, r => { r.sections[2].tables[0].rows[0][2] = '침입' }, r => { r.sections[4].tables[0].rows[0][2] = '침입' },
    r => { r.serverRcaReport.sections.fishbone.categories = [] }, r => { r.sections[1].rows[0].serverField.key = 'department' }, r => change(r, 'root_cause:7:adoption_evidence', '침입')]
  it.each(attacks)('잠긴 메타데이터·원문·표·채택 근거 변경 거부 %#', attack => {
    const report = read(rcaReportFixture()), edited = copy(report); attack(edited)
    expect(() => rcaReportPatch(report, edited, session)).toThrow()
    expect(() => applyPolicyEdits(report, edited, { actor: 'process', type: 'rca', session })).toThrow()
  })
})
it('부서 50자 제한·빈 근본원인·비문자열 값을 전송 전에 거부한다', () => {
  const report = read(rcaReportFixture())
  for (const [key, value] of [['department', '부'.repeat(51)], ['root_cause:7:cause_desc', '  '], ['observed_problem', 3]]) expect(() => rcaReportPatch(report, change(copy(report), key, value), session)).toThrow()
  expect(rcaReportPatch(report, change(copy(report), 'department', '부'.repeat(50)), session).fields.department).toHaveLength(50)
})
it('필수 입력 위치와 QA 담당자·근본원인 부족을 구분하고 내부 키를 표시하지 않는다', () => {
  const missing = rcaReportMissing(read(rcaReportFixture()), ['department', 'investigation_scope', 'observed_problem', 'qa_id', 'root_causes', 'unexpected:key'])
  expect(missing[0]).toEqual({ label: '조사 부서', section: 1, key: '조사 부서' })
  expect(missing[3].section).toBeUndefined(); expect(missing[4].section).toBeUndefined()
  expect(JSON.stringify(missing)).not.toContain('unexpected:key')
})

it('실제 RCA 조사 시각은 기존 날짜 표시를 재사용하고 원본·잠긴값·PATCH를 보존한다', () => {
  const body = rcaReportFixture(), before = copy(body)
  body.sections.basic.started_at = '2020-08-26T08:12:59.999Z'
  body.sections.basic.ended_at = '2020-08-26T18:30:00+09:00'
  const raw = copy(body), report = read(body), baseline = copy(report)
  const dates = report.sections[0].rows.filter(row => ['rca.start', 'rca.end'].includes(row.fieldId))
  expect(dates.map(reportRowDisplayValue)).toEqual(['2020-08-26 17:12', '2020-08-26 18:30'])
  expect(report).toEqual(baseline); expect(body).toEqual(raw); expect(report.serverRcaReport).toEqual(raw)
  expect(rcaReportPatch(report, copy(report), session)).toEqual({ fields: {} })
  expect(rcaReportPatch(report, change(copy(report), 'observed_problem', '새 관찰'), session)).toEqual({ fields: { observed_problem: '새 관찰' } })
  const attack = copy(report); attack.sections[0].rows.find(row => row.fieldId === 'rca.start').v = '2020-08-26 17:12'
  expect(() => rcaReportPatch(report, attack, session)).toThrow('잠긴')
  expect(before.sections.basic.started_at).not.toBe(body.sections.basic.started_at)
})

it('구조화 근거 표시는 출처·배치·요약을 풀고 모든 조사 가설·원본·PATCH 경계를 유지한다', () => {
  const body = rcaReportFixture(), evidence = [{ ref: { ref: 'batch:851', kind: 'db', label: '배치 기록', location: null }, kind: 'record',
    batches: ['851'], summary: '851 수율 94.002%, 하한 95.000%. 인과는 미확정.', variables: ['yield_pct'] }]
  body.sections.five_why.chains[0].whys[0].evidence = evidence
  body.sections.root_causes.items[0].adoption_evidence.value = JSON.stringify(evidence)
  body.sections.undetermined.evidence_ref.value = JSON.stringify(evidence)
  const raw = copy(body), report = read(body), baseline = copy(report)
  const table = report.sections[4].tables[0], expected = '출처: 배치 기록\n대상 배치: Batch 851\n851 수율 94.002%, 하한 95.000%. 인과는 미확정.'
  expect(table.rows[0][4]).toBe(expected); expect(table.rcaWhyTable).toBe(true)
  expect(reportRowDisplayValue(report.sections[3].rows[2])).toBe(expected)
  expect(reportRowDisplayValue(report.sections[5].rows[2])).toBe(expected)
  expect(report.sections[4].tables).toHaveLength(4); expect(report.sections[2].tables).toHaveLength(4)
  expect(report).toEqual(baseline); expect(body).toEqual(raw); expect(report.serverRcaReport).toEqual(raw)
  expect(rcaReportPatch(report, copy(report), session)).toEqual({ fields: {} })
  expect(rcaReportPatch(report, change(copy(report), 'observed_problem', '새 관찰'), session)).toEqual({ fields: { observed_problem: '새 관찰' } })
})
