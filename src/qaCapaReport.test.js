import { expect, it, vi } from 'vitest'
import { reactive } from 'vue'
// 과거 사본의 저장·복원과 원래 비교값 보호는 당시 자료로 검증한다.
import { legacyR1QaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaReportDraft } from './data/qaCapaReport'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { canWriteCapaReport, capaReportSource, capaReportKey, capaReportTarget, CAPA_REPORT_STATE, CAPA_REPORT_STORAGE_KEY, createCapaReportStore, createCapaReportActions, createCapaReportState, applyCapaReportEdits, restoreCapaReport } from './qaCapaReport'
import { capaEvaluationBackLink } from './qaDashboard'
import { completionReportTarget } from './qaCompletionReport'
import { ROLE } from './role'
import { fieldReviewScope, reportFieldPolicy, policyRowReview, FIELD_REVIEW } from './reportFieldPolicy'
import { REPORT_REVIEW, reportRowReview, reportSectionFilled, editReportRow, confirmReportRow } from './reportReview'

function fixture(decision = 'insufficient') {
  const request = structuredClone(legacyR1QaSubmissions[0])
  request.review = { status: QA_REVIEW.APPROVED, comment: 'RCA 승인 의견' }
  const record = { identity: capaIdentity(request), runId: 'run-851', attempt: 1, status: CAPA_STATE.ACTIVE, plan: structuredClone(planForRequest(request)),
    decision: { status: QA_REVIEW.APPROVED, at: 1000 }, source: { report: request.report, analysis: request.analysis, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, decision, opinion: '사용자 최종 평가 의견', opinionEdited: true, revision: 2, planSignature: JSON.stringify(record.plan) }
  const source = capaReportSource(record, request.incident)
  return { request, record, draft: { key: capaReportKey(source), source, report: capaReportDraft(source), revision: 0, status: CAPA_REPORT_STATE.DRAFT } }
}
function setup() {
  const values = new Map([['yield-qa-reviews', 'RCA 저장본'], ['yield-qa-capa', '승인 계획 저장본'], ['yield-qa-capa-evaluations', '완료 평가 저장본']])
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  return { values, storage, store: createCapaReportStore(storage, () => 2000) }
}
const form = draft => ({ report: structuredClone(draft.report), revision: draft.revision })
const opinion = report => report.sections[2].rows.find(row => row.k === '평가 근거 요약')
it('승인 계획과 완료 평가 원문은 편집 가능 여부와 별개로 채움이고 근거 없는 칸·단위 불일치는 확인 필요다', () => {
  const { draft, record } = fixture()
  expect(draft.report.sections.map(section => reportSectionFilled(section, 'capa'))).toEqual([true, true, false])
  expect(policyRowReview(opinion(draft.report), 3, reportFieldPolicy(draft.report, ROLE.QUALITY, 'capa', draft.source), fieldReviewScope(draft.report, ROLE.QUALITY, 'capa'))).toBe(FIELD_REVIEW.NEEDED)
  const before = JSON.stringify(draft.report)
  reportSectionFilled(draft.report.sections[0], 'capa')
  expect(JSON.stringify(draft.report)).toBe(before)
  record.actionResult.comparison.yield.unit = '%p'
  const badUnit = capaReportDraft(capaReportSource(record))
  expect(reportSectionFilled(badUnit.sections[2], 'capa')).toBe(false)
  expect(reportRowReview({ k: '작성 칸', v: '관련 기록 확인이 필요합니다.', kind: 'human', reviewOrigin: 'generated' }, 'capa')).toBe(REPORT_REVIEW.NEEDED)
})

it('같은 실행의 결과·완료 평가·승인 RCA와 계획이 모두 있어야 보고서를 제공한다', () => {
  const { record } = fixture()
  expect(canWriteCapaReport(record)).toBe(true)
  for (const modify of [r => { r.actionResult = null }, r => { r.evaluation.status = EVALUATION_STATE.DRAFT }, r => { r.evaluation.revision = 0 },
    r => { r.evaluation.planSignature = 'different' }, r => { r.evaluation.decision = null }, r => { r.source.report.batch = 790 },
    r => { r.decision.status = 'pending' }, r => { r.source.review.status = QA_REVIEW.PENDING }]) {
    const other = structuredClone(record); modify(other)
    expect(canWriteCapaReport(other)).toBe(false)
    expect(() => capaReportSource(other)).toThrow()
  }
})

it.each(['insufficient', 'observe'])('%s 평가와 의견·수치·단위·목차·증빙 연결을 그대로 복사한다', decision => {
  const { record, draft } = fixture(decision), before = JSON.stringify(record)
  const report = draft.report, last = report.sections[2]
  expect(report.sections.map(section => section.name)).toEqual(['CAPA 조치 계획', '실행 추적 및 이행 확인', '유효성 평가 결과'])
  expect(last.rows.find(row => row.k === '종합 판정').v).toBe(decision === 'insufficient' ? '미흡' : '추가 관찰')
  expect(last.rows.find(row => row.k === '평가 의견').v).toBe(record.evaluation.opinion)
  expect(last.tables[0].rows[0]).toEqual(['타정 수율', '93.8%', '98.3%', '4.5%p 증가'])
  expect(last.tables[1].rows).toContainEqual(['치핑 폐기량', '5,200정', '700정', '4,500정 감소'])
  const evidence = report.sections[1].tables.find(table => table.actionColumn >= 0)
  expect(evidence.rows[0].at(-1)).toEqual({ documentId: 'records', section: 2 })
  expect(JSON.stringify(report.sections.map(section => section.rows.map(row => [row.k, row.v])))).not.toMatch(/ACT-|SIM-|시연|합성/)
  expect(report.docNo).toBe(record.plan.documentRefs.capa)
  expect(JSON.stringify(record)).toBe(before)
})

it('없는 비교·문서 번호·계획 버전·이행 기록을 만들어 채우지 않는다', () => {
  const { record } = fixture()
  delete record.plan.documentRefs
  delete record.actionResult.comparison
  delete record.actionResult.causes[0].actions[0].summary
  record.actionResult.planSignature = JSON.stringify(record.plan)
  record.evaluation.planSignature = JSON.stringify(record.plan)
  const report = capaReportDraft(capaReportSource(record))
  expect(report.docNo).toBeNull()
  expect(report.sections[0].rows[0].v).toBe('기록 없음 / 기록 없음')
  expect(report.sections[1].rows.find(row => row.actionId === 'ACT-001').v).toBe('기록 없음')
  expect(report.sections[1].tables).toEqual([])
  expect(report.sections[2].tables).toEqual([])
})

it('복수 원인·복수 CA·PA의 소속을 유지하며 해당 원인 지표만 연결한다', () => {
  const { record } = fixture(), cause = structuredClone(record.plan.causes[0])
  cause.id = 'R2'; cause.title = '두 번째 원인'; cause.actions = [{ ...cause.actions[0], actionId: 'second-ca', content: '두 번째 원인 조치' }]
  record.plan.causes.push(cause)
  record.actionResult.causes.push({ causeId: cause.id, actions: [{ actionId: 'second-ca', status: 'completed', summary: '두 번째 이행 기록' }] })
  record.actionResult.comparison.metrics.push({ id: 'other', label: '다른 원인 지표', causeId: 'R2', before: 10, after: 8, unit: '분' })
  record.actionResult.planSignature = JSON.stringify(record.plan); record.evaluation.planSignature = JSON.stringify(record.plan)
  const report = capaReportDraft(capaReportSource(record))
  expect(report.sections[0].rows.find(row => row.actionId === 'second-ca' && row.kind !== 'record')).toMatchObject({ causeId: 'R2', v: '두 번째 원인 조치' })
  expect(report.sections[1].rows.find(row => row.actionId === 'second-ca')).toMatchObject({ causeId: 'R2', v: '두 번째 이행 기록' })
  expect(report.sections[2].tables.find(table => table.title === 'R2 관련 지표').rows).toEqual([['다른 원인 지표', '10분', '8분', '2분 감소']])
  expect(report.sections[2].tables.find(table => table.title === 'R1 관련 지표').rows).not.toContainEqual(expect.arrayContaining(['다른 원인 지표']))
  expect(report.sections[1].tables.find(table => table.actionColumn >= 0).rows.every(cells => cells[1] === '기록 없음')).toBe(true)
})

it('조회·초안 생성은 저장하지 않고 임시저장만 보고서 사본을 보관·복원한다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), before = new Map(values), input = form(draft)
  expect(store.get(draft.source)).toBeNull()
  expect(store.list()).toEqual([])
  expect(values).toEqual(before)
  opinion(input.report).v = '수정한 보고서 의견'
  const saved = store.save(draft, input)
  expect(saved.status).toBe(CAPA_REPORT_STATE.DRAFT)
  expect(createCapaReportStore(storage).get(draft.source)).toEqual(saved)
  for (const [key, value] of before) expect(values.get(key)).toBe(value)
  expect(opinion(draft.report).v).toBe(draft.source.evaluation.summary)
  opinion(saved.report).v = '외부 반환 사본 수정'
  expect(opinion(store.get(draft.source).report).v).toBe('수정한 보고서 의견')
})

it('필수 내용 검증·저장 실패는 입력과 저장본을 보존하고 성공 후에만 읽기 전용 완료 상태가 된다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), input = form(draft), before = new Map(values)
  opinion(input.report).v = ' '
  expect(() => store.complete(draft, input)).toThrow('필수')
  expect(values).toEqual(before)
  opinion(input.report).v = '작성한 검토 의견'
  const write = storage.setItem; storage.setItem = () => { throw new Error('저장 실패') }
  expect(() => store.complete(draft, input)).toThrow('저장 실패')
  expect(values).toEqual(before)
  expect(opinion(input.report).v).toBe('작성한 검토 의견')
  storage.setItem = write
  const saved = store.complete(draft, input), bytes = values.get(CAPA_REPORT_STORAGE_KEY)
  expect(saved.status).toBe(CAPA_REPORT_STATE.COMPLETED)
  expect(() => store.save(draft, form(saved))).toThrow('이미 작성 완료')
  expect(() => store.complete(draft, form(saved))).toThrow('이미 작성 완료')
  expect(values.get(CAPA_REPORT_STORAGE_KEY)).toBe(bytes)
  expect(saved.source.evaluation.decision).toBe('insufficient')
  expect(saved.source.status).toBe(CAPA_STATE.ACTIVE)
})

it('제품·배치·제출·문서·실행·결과·완료 평가 버전별로 분리하고 이전 완료본은 정확한 주소로만 찾는다', () => {
  const { draft } = fixture(), { store } = setup(), saved = store.complete(draft, form(draft))
  const changes = ['code', 'batch', 'docNo', 'submission'].map(key => source => {
    source.identity[key] = 'other'; source.actionResult.identity[key] = 'other'
    if (key !== 'submission') source.source.report[key] = 'other'
  })
  changes.push(source => { source.runId = 'next'; source.actionResult.runId = 'next' }, source => { source.attempt++; source.actionResult.attempt++ },
    source => { source.actionResult.id = 'other' }, source => { source.evaluation.revision++ })
  for (const change of changes) {
    const source = structuredClone(draft.source); change(source)
    expect(store.get(source)).toBeNull()
  }
  expect(store.find(draft.source.identity, 'old', draft.source.actionResult.id, 2)).toBeNull()
  expect(store.find(draft.source.identity, draft.source.runId, draft.source.actionResult.id, 2)).toEqual(saved)
})

it('연결 원문·판정·수치와 보고서 구조 변경, 오래된 작성 버전, 손상된 저장소를 덮어쓰지 않는다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), input = form(draft)
  const locked = input.report.sections[2].rows.find(row => row.k === '평가 의견'); locked.v = '효과적'
  expect(() => store.save(draft, input)).toThrow('잠긴')
  input.report = structuredClone(draft.report)
  const saved = store.save(draft, input), before = values.get(CAPA_REPORT_STORAGE_KEY)
  expect(() => store.save(draft, input)).toThrow('변경됐습니다')
  const changed = structuredClone(draft); changed.source.evaluation.opinion = '소급 변경'
  expect(() => store.save(changed, form(saved))).toThrow('연결 자료가 변경')
  expect(values.get(CAPA_REPORT_STORAGE_KEY)).toBe(before)
  storage.setItem(CAPA_REPORT_STORAGE_KEY, '{')
  expect(() => store.list()).toThrow()
  expect(values.get(CAPA_REPORT_STORAGE_KEY)).toBe('{')
  expect(() => applyCapaReportEdits(draft.report, { ...draft.report, docNo: 'made-up' })).toThrow('연결 자료')
})

it('저장 중 중복 요청을 차단하고 실패 후 재시도하며 화면 전환 뒤의 늦은 응답·오류를 버린다', async () => {
  const { draft } = fixture(), state = { ...structuredClone(draft), processing: false, error: '' }
  let resolve
  const pending = new Promise(yes => { resolve = yes }), persist = vi.fn(() => pending), notify = vi.fn()
  const actions = createCapaReportActions(state, persist, notify), saving = actions.save()
  expect(await actions.save()).toBe(false)
  expect(await actions.complete()).toBe(false)
  expect(persist).toHaveBeenCalledTimes(1)
  actions.dispose(); resolve({ status: CAPA_REPORT_STATE.COMPLETED, report: { title: '이전 실행 결과' } })
  expect(await saving).toBe(false)
  expect(state.status).toBe(CAPA_REPORT_STATE.DRAFT)
  expect(notify).not.toHaveBeenCalled()
  const retry = vi.fn().mockRejectedValueOnce(new Error('실패')).mockResolvedValueOnce({ ...draft, status: CAPA_REPORT_STATE.COMPLETED, revision: 1 })
  const current = { ...structuredClone(draft), processing: false, error: '' }, next = createCapaReportActions(current, retry)
  expect(await next.complete()).toBe(false)
  expect(current).toMatchObject({ status: CAPA_REPORT_STATE.DRAFT, report: draft.report, error: '실패' })
  expect(await next.complete()).toBe(true)
  expect(await next.complete()).toBe(false)
})

it('공통 상태는 늦은 초안으로 완료를 되돌리지 않고 복귀 경로는 복제 가능한 같은 사건의 포커스를 유지한다', () => {
  const { draft } = fixture(), shared = createCapaReportState(), completed = { ...draft, status: CAPA_REPORT_STATE.COMPLETED, revision: 2 }
  shared.receive(completed); shared.receive({ ...draft, revision: 1 })
  expect(shared.get(draft.source).status).toBe(CAPA_REPORT_STATE.COMPLETED)
  expect(restoreCapaReport(draft, shared)).toMatchObject({ status: CAPA_REPORT_STATE.COMPLETED, revision: 2 })
  const target = capaReportTarget(reactive(draft.source))
  expect(target.path).toContain(encodeURIComponent(draft.source.actionResult.id))
  const back = capaEvaluationBackLink(reactive(draft.source.identity))
  expect(structuredClone(back.to.state).qaCapaFocus).toEqual(draft.source.identity)
})

it('다른 화면으로 이동한 뒤의 늦은 저장 오류도 현재 입력이나 오류 상태에 반영하지 않는다', async () => {
  const { draft } = fixture(), state = { ...draft, error: '', processing: false }
  let reject
  const pending = new Promise((_resolve, no) => { reject = no })
  const actions = createCapaReportActions(state, () => pending), saving = actions.save()
  actions.dispose(); reject(new Error('이전 사건의 오류'))
  expect(await saving).toBe(false)
  expect(state.error).toBe('')
  expect(state.report).toEqual(draft.report)
})

it('CAPA 완료 저장에 성공한 한 번만 저장된 버전의 완료보고서로 이동하며 임시저장과 완료본 재열람은 이동하지 않는다', async () => {
  const { draft } = fixture(), state = { ...structuredClone(draft), processing: false, error: '' }
  const navigate = vi.fn(), saved = { ...draft, status: CAPA_REPORT_STATE.COMPLETED, revision: 4, updatedAt: 2000 }
  let resolve
  const persist = vi.fn(() => new Promise(yes => { resolve = yes }))
  const actions = createCapaReportActions(state, persist, undefined, { onCompleted: result => navigate(completionReportTarget(result)) })
  expect(navigate).not.toHaveBeenCalled()
  const completing = actions.complete()
  expect(await actions.complete()).toBe(false)
  expect(await actions.save()).toBe(false)
  expect(navigate).not.toHaveBeenCalled()
  resolve(saved)
  expect(await completing).toBe(true)
  expect(persist).toHaveBeenCalledTimes(1)
  expect(navigate).toHaveBeenCalledExactlyOnceWith(completionReportTarget(saved))
  expect(navigate.mock.calls[0][0].path).toMatch(/\/completion\/4$/)
  const reopened = createCapaReportActions({ ...saved }, persist, undefined, { onCompleted: navigate })
  expect(await reopened.complete()).toBe(false)
  expect(navigate).toHaveBeenCalledTimes(1)
  const saving = createCapaReportActions({ ...draft }, async () => ({ ...draft, revision: 1 }), undefined, { onCompleted: navigate })
  expect(await saving.save()).toBe(true)
  expect(navigate).toHaveBeenCalledTimes(1)
})

it('검증과 저장 실패는 입력·목차·보기 모드를 보존하고 완료 후 이동을 실행하지 않는다', async () => {
  const { draft } = fixture(), state = { ...structuredClone(draft), processing: false, error: '', section: 3, mode: 'raw' }
  editReportRow(opinion(state.report), ' ', true)
  const navigate = vi.fn(), persist = vi.fn().mockRejectedValue(new Error('완료 저장 실패'))
  const actions = createCapaReportActions(state, persist, undefined, { onCompleted: navigate })
  expect(await actions.complete()).toBe(false)
  expect(persist).not.toHaveBeenCalled()
  opinion(state.report).v = '사용자 작성 내용'
  const before = structuredClone(state.report)
  expect(await actions.complete()).toBe(false)
  expect(state).toMatchObject({ report: before, section: 3, mode: 'raw', error: '완료 저장 실패', status: CAPA_REPORT_STATE.DRAFT })
  expect(navigate).not.toHaveBeenCalled()
})

it.each(['dispose', 'switch'])('%s 후 CAPA 완료의 늦은 성공과 실패는 현재 화면과 이동에 반영하지 않는다', async change => {
  for (const fails of [false, true]) {
    const { draft } = fixture(), state = { ...structuredClone(draft), processing: false, error: '' }
    const before = structuredClone(state), navigate = vi.fn()
    let resolve, reject, current = true
    const pending = new Promise((yes, no) => { resolve = yes; reject = no })
    const actions = createCapaReportActions(state, () => pending, undefined, { isCurrent: () => current, onCompleted: navigate })
    const completing = actions.complete()
    if (change === 'dispose') actions.dispose(); else current = false
    if (fails) reject(new Error('이전 사건 오류'))
    else resolve({ ...draft, status: CAPA_REPORT_STATE.COMPLETED, revision: 1 })
    expect(await completing).toBe(false)
    expect(state.report).toEqual(before.report)
    expect(state.status).toBe(before.status)
    expect(state.error).toBe('')
    expect(navigate).not.toHaveBeenCalled()
  }
})

it('수정과 명시적 확인을 별도 저장·복원하고 확인 후 잠금과 완료본 보호를 유지한다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), input = form(draft)
  const row = opinion(input.report), scope = fieldReviewScope(draft.report, ROLE.QUALITY, 'capa')
  const policy = reportFieldPolicy(draft.report, ROLE.QUALITY, 'capa', draft.source), origin = row.reviewOrigin
  editReportRow(row, '새로 작성한 판정 근거', true)
  expect(policyRowReview(row, 3, policy, scope)).toBe(FIELD_REVIEW.NEEDED)
  confirmReportRow(row, scope)
  const saved = store.save(draft, input), restored = createCapaReportStore(storage).get(draft.source)
  expect(policyRowReview(opinion(restored.report), 3, policy, scope)).toBe(FIELD_REVIEW.FILLED)
  expect(opinion(restored.report).reviewOrigin).toBe(origin)
  const foreign = form(saved); confirmReportRow(opinion(foreign.report), 'other-run')
  const bytes = new Map(values)
  expect(() => store.save(draft, foreign)).toThrow('연결 자료')
  expect(values).toEqual(bytes)
  const changed = form(saved); editReportRow(opinion(changed.report), '잠긴 근거 무단 변경', true)
  expect(() => store.save(draft, changed)).toThrow('잠긴')
  const completed = store.complete(draft, form(saved))
  expect(() => store.save(draft, form(completed))).toThrow('이미 작성 완료')
})
