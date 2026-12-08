import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { readFileSync } from 'node:fs'
import { incidentReport } from './data/reports'
import { pdfIncidentReport } from './data/reportPdf'
import { ROLE } from './role'
import { editReportRow, confirmReportRow } from './reportReview'
import { reportDisplayTitle } from './reportRowPresentation'
import { FIELD_REVIEW, reportFieldPolicy, policyRowReview, policySectionFilled, canEditReportField, reportReviewVisible } from './reportFieldPolicy'
import { createIncidentActions, createIncidentReportStore, INCIDENT_FIELD, INCIDENT_STORAGE_KEY, applyIncidentEdits, receiveIncidentStatus, incidentIsApproved } from './incidentReport'

const fixture = () => ({ ...pdfIncidentReport(incidentReport[851]), incidentRevision: 0, incidentApproved: false })
const target = report => report.sections.find(s => s.no === INCIDENT_FIELD.SECTION).rows.find(r => r.k === INCIDENT_FIELD.KEY)
const edit = (report, value = '공정 엔지니어가 검토한 제품 품질 영향') => editReportRow(target(report), value, true)
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
let values, storage
beforeEach(() => {
  values = new Map()
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
})

it('승인 전에는 현재 양식의 목차 4 대상만 검토 필요이며 수정·가짜 확인 후에도 잠기지 않는다', () => {
  const report = fixture(), policy = reportFieldPolicy(report, ROLE.PROCESS, 'incident')
  for (const section of report.sections) for (const row of section.rows) {
    const needed = section.no === 4 && row.k === INCIDENT_FIELD.KEY
    expect(policyRowReview(row, section.no, policy, 'scope')).toBe(needed ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED)
    expect(canEditReportField(ROLE.PROCESS, 'incident', false, policyRowReview(row, section.no, policy, 'scope'))).toBe(needed)
  }
  edit(report); confirmReportRow(target(report), 'scope')
  expect(policyRowReview(target(report), 4, policy, 'scope')).toBe(FIELD_REVIEW.NEEDED)
  expect(report.sections.map(s => policySectionFilled(report, s, policy, 'scope'))).toEqual([true, true, true, false, true])
})
it('품질 담당자·승인본과 공정 CAPA·완료보고서는 편집과 작성용 표시를 허용하지 않는다', () => {
  for (const [actor, type, approved] of [[ROLE.QUALITY, 'incident', false], [ROLE.QUALITY, 'incident', true], [ROLE.PROCESS, 'incident', true], [ROLE.PROCESS, 'capa', false], [ROLE.PROCESS, 'completion', false]]) {
    expect(canEditReportField(actor, type, approved, FIELD_REVIEW.NEEDED)).toBe(false)
    expect(reportReviewVisible(actor, type, approved)).toBe(false)
  }
})
it('목차 1·2·3·5의 모든 값·항목명·순서·표·문서 식별자 변조를 거부한다', () => {
  const base = fixture()
  for (const section of base.sections.filter(s => s.no !== 4)) for (const [index] of section.rows.entries()) {
    const input = structuredClone(base); input.sections.find(s => s.no === section.no).rows[index].v += ' 변경'
    expect(() => applyIncidentEdits(base, input, ROLE.PROCESS, false)).toThrow('잠긴')
  }
  const mutations = [r => { r.docNo = 'other' }, r => { r.code = 17 }, r => { r.batch = 850 }, r => r.sections.reverse(), r => { r.sections[0].rows[0].k = '다른 이름' }, r => r.sections[3].rows.push({ k: '추가 항목', v: '값' }), r => { r.sections[0].tables = [{ columns: ['항목'], rows: [['변조']] }] }, r => { target(r).review = { scope: 'forged', value: target(r).v } }]
  for (const mutate of mutations) { const input = structuredClone(base); mutate(input); expect(() => applyIncidentEdits(base, input, ROLE.PROCESS, false)).toThrow() }
})
it('수정 사본과 승인 상태를 한 저장에 보존하고 재생성·재조회에서도 승인 원문을 우선한다', () => {
  const base = fixture(), input = structuredClone(base), store = createIncidentReportStore(storage)
  edit(input)
  const saved = store.save(base, input, ROLE.PROCESS)
  expect(saved.incidentApproved).toBe(false)
  expect(target(saved).v).toBe(target(input).v)
  const approved = store.save(saved, saved, ROLE.PROCESS, true), bytes = new Map(values)
  expect(approved.incidentApproved).toBe(true)
  expect(createIncidentReportStore(storage).get(base).report.sections).toEqual(approved.sections)
  expect(values).toEqual(bytes)
  expect(() => store.save(approved, approved, ROLE.PROCESS)).toThrow('읽기 전용')
  expect(() => applyIncidentEdits(approved, input, ROLE.PROCESS, true)).not.toThrow()
  edit(input, '승인 후 변경')
  expect(() => applyIncidentEdits(approved, input, ROLE.PROCESS, true)).toThrow('잠긴')
})
it('다른 사건·오래된 버전·중복 승인·QA 저장은 실패하며 기존 저장값을 보존한다', () => {
  const base = fixture(), store = createIncidentReportStore(storage)
  const saved = store.save(base, base, ROLE.PROCESS)
  const bytes = new Map(values)
  expect(() => store.save(base, base, ROLE.PROCESS, true)).toThrow('버전')
  expect(() => store.save(saved, saved, ROLE.QUALITY)).toThrow('권한')
  const forged = structuredClone(saved); forged.code = 17
  expect(() => store.save(saved, forged, ROLE.PROCESS, true)).toThrow('잠긴')
  expect(values).toEqual(bytes)
  expect(store.get({ ...base, code: 17 })).toBeNull()
})
it('저장 실패는 승인 상태·기존 저장본을 바꾸지 않는다', () => {
  const base = fixture(), store = createIncidentReportStore(storage), saved = store.save(base, base, ROLE.PROCESS)
  const bytes = new Map(values); storage.setItem = () => { throw new Error('저장 차단') }
  const input = structuredClone(saved); edit(input)
  expect(() => store.save(saved, input, ROLE.PROCESS, true)).toThrow('저장 차단')
  expect(values).toEqual(bytes)
  expect(store.get(base).approved).toBe(false)
})
function actionsFixture(overrides = {}) {
  const state = reactive({ report: fixture(), processing: false, dirty: false, editVersion: 0, error: '' })
  let active = true
  const api = { saveIncidentReport: vi.fn(async r => ({ ...r, incidentRevision: r.incidentRevision + 1 })), approveIncidentReport: vi.fn(async r => ({ ...r, incidentApproved: true })), ...overrides }
  const approved = vi.fn(), actions = createIncidentActions(state, api, () => active, approved)
  return { state, api, actions, approved, deactivate: () => { active = false } }
}
const event = value => ({ section: 4, key: INCIDENT_FIELD.KEY, value })
it('직접 편집 이벤트도 잠긴 목차와 키를 무시하며 승인 전 입력을 계속 허용한다', () => {
  const { state, actions } = actionsFixture(), before = JSON.stringify(state.report)
  actions.edit({ section: 2, key: state.report.sections[1].rows[0].k, value: '무단 변경' })
  actions.edit({ section: 4, key: '추가 항목', value: '무단 변경' })
  expect(JSON.stringify(state.report)).toBe(before)
  actions.edit(event('첫 수정')); actions.edit(event('두 번째 수정'))
  expect(target(state.report).v).toBe('두 번째 수정')
})
it('진행 중 저장을 기다린 뒤 최신 입력을 저장하고 같은 내용을 승인 사본으로 전달한다', async () => {
  const pending = deferred(), f = actionsFixture({ saveIncidentReport: vi.fn().mockImplementationOnce(() => pending.promise).mockImplementation(async r => ({ ...r, incidentRevision: 2 })) })
  f.actions.edit(event('첫 입력')); const saving = f.actions.save()
  f.actions.edit(event('최신 입력')); const approving = f.actions.approve()
  expect(f.api.approveIncidentReport).not.toHaveBeenCalled()
  pending.resolve({ ...fixture(), incidentRevision: 1 }); await saving; expect(await approving).toBe(true)
  expect(target(f.api.approveIncidentReport.mock.calls[0][0]).v).toBe('최신 입력')
  expect(f.api.approveIncidentReport.mock.calls[0][0].incidentRevision).toBe(2)
  expect(f.state.report.incidentApproved).toBe(true)
  expect(f.approved).toHaveBeenCalledTimes(1)
  const before = target(f.state.report).v; f.actions.edit(event('승인 후 변조')); expect(target(f.state.report).v).toBe(before)
})
it.each(['saveIncidentReport', 'approveIncidentReport'])('%s 실패 시 입력·편집 가능 상태를 유지하고 다시 승인할 수 있다', async method => {
  const f = actionsFixture({ [method]: vi.fn().mockRejectedValueOnce(new Error('저장 실패')).mockImplementation(async r => ({ ...r, incidentRevision: 1, incidentApproved: method === 'approveIncidentReport' })) })
  f.actions.edit(event('보존할 입력'))
  expect(await f.actions.approve()).toBe(false)
  expect(target(f.state.report).v).toBe('보존할 입력')
  expect(f.state.report.incidentApproved).toBe(false)
  expect(f.state.processing).toBe(false)
  expect(f.approved).not.toHaveBeenCalled()
  f.actions.edit(event('다시 수정')); expect(await f.actions.approve()).toBe(true)
})
it('중복 클릭·화면 해제·사건 전환 이후 늦은 승인 응답은 후속 이동이나 상태 변경을 실행하지 않는다', async () => {
  const pending = deferred(), f = actionsFixture({ approveIncidentReport: vi.fn(() => pending.promise) })
  const first = f.actions.approve(); await Promise.resolve()
  expect(await f.actions.approve()).toBe(false)
  expect(f.api.approveIncidentReport).toHaveBeenCalledTimes(1)
  f.deactivate(); pending.resolve({ ...fixture(), incidentApproved: true })
  expect(await first).toBe(false); expect(f.approved).not.toHaveBeenCalled(); expect(f.state.report.incidentApproved).toBe(false)
})
it('사건 전환 후 늦은 저장 응답은 새 화면에 버전·입력·승인 결과를 섞지 않는다', async () => {
  const pending = deferred(), f = actionsFixture({ saveIncidentReport: vi.fn(() => pending.promise) })
  f.actions.edit(event('이전 사건 입력')); const saving = f.actions.save(); f.deactivate()
  f.state.report = { ...fixture(), batch: 850 }
  pending.resolve({ ...fixture(), incidentRevision: 9 }); await saving
  expect(f.state.report.batch).toBe(850); expect(f.state.report.incidentRevision).toBe(0)
  expect(f.api.approveIncidentReport).not.toHaveBeenCalled()
})
it('진입 문구·표시 제목·복귀와 편집기 연결을 바꾸고 승인 후 작성용 UI를 숨긴다', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const view = read('./views/IncidentReport.vue'), dashboard = read('./views/Monitoring.vue'), editor = read('./components/ReportEditor.vue')
  expect(dashboard).toContain(':to="incidentReportTarget">발생 보고서 보기</RouterLink>')
  expect(dashboard).not.toContain("flow.confirmed ? '' : '초안 '")
  expect(view).toContain('v-if="state.report && !fromDashboard"')
  expect(view).toContain("{ label: '발생 보고서' }")
  expect(view).toContain('processReportBackLink')
  expect(view).toContain(':read-only="readOnly"')
  expect(view).toContain("realMode ? !canEditServerIncident(state.report, role.value) : !!state.report?.incidentApproved || role.value !== ROLE.PROCESS")
  expect(view).toContain('onBeforeRouteLeave(leaveReport)')
  expect(view).toContain('onBeforeRouteUpdate(leaveReport)')
  expect(view).toContain('state.report = null; reload()')
  expect(editor).toContain('reportDisplayMode(selectedMode.value, props.previewOnly, editingLocked.value)')
  expect(editor).toContain('v-else-if="!previewOnly && !editingLocked"')
  expect(editor).toContain('v-if="doc && reviewVisible"')
  expect(editor).toContain("if (mode.value !== 'edit' || !canEditRow(row, no)")
  expect(editor).not.toContain('>확인</button>')
  expect(reportDisplayTitle(fixture(), 'incident', false)).toBe('발생 보고서')
  expect(reportDisplayTitle(fixture(), 'incident', true)).toBe('발생 보고서')
  expect(INCIDENT_STORAGE_KEY).toBe('yield-incident-reports')
})

afterEach(() => vi.restoreAllMocks())

it('대시보드의 사건별 승인 표시는 늦게 도착한 옛 조회와 다른 사건으로 되돌릴 수 없다', () => {
  const report = { ...fixture(), docNo: 'INC-status-test' }
  receiveIncidentStatus({ ...report, incidentRevision: 2, incidentApproved: true })
  receiveIncidentStatus({ ...report, incidentRevision: 1, incidentApproved: false })
  expect(incidentIsApproved(report)).toBe(true)
  expect(incidentIsApproved({ ...report, code: 17 })).toBe(false)
  expect(incidentIsApproved({ ...report, batch: 850 })).toBe(false)
  expect(incidentIsApproved({ ...report, docNo: 'other' })).toBe(false)
})
