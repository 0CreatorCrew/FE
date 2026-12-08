import { expect, it, vi } from 'vitest'
// 과거 사본의 저장·복원과 원래 비교값 보호는 당시 자료로 검증한다.
import { legacyR1QaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaReportDraft } from './data/qaCapaReport'
import { completionReportDraft } from './data/qaCompletionReport'
import { capaIdentity, CAPA_STATE, consumeCapaFocus, QA_FOCUS_STAGE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { capaReportKey, capaReportSource, CAPA_REPORT_STATE, createCapaReportState, capaReportTarget } from './qaCapaReport'
import { canWriteCompletionReport, completionSource, completionReportKey, completionReportTarget, COMPLETION_REPORT_STATE,
  COMPLETION_REPORT_STORAGE_KEY, createCompletionReportStore, createCompletionReportState, createCompletionReportActions,
  qaReportProgress, completionReportButton, completionReportLabel } from './qaCompletionReport'
import { QA_CASE_LABEL } from './qaReportListState'
import { qaReportGroups, qaReportSummary, filterQaReports, QA_REPORT_KIND } from './qaReports'
import { dashboardStages, QA_STAGE, completionReportBackLink, dashboardFocusTarget, rcaReportPrimary, capaEvaluationBackLink } from './qaDashboard'
import { completionReportLabels, completionRowLabel } from './qaCompletionReportView'
import { computed, reactive } from 'vue'
import { ROLE } from './role'
import { fieldReviewScope, reportFieldPolicy, policyRowReview, FIELD_REVIEW } from './reportFieldPolicy'
import { REPORT_ORIGIN, REPORT_REVIEW, reportRowReview, reportSectionFilled, confirmReportRow, editReportRow } from './reportReview'

function fixture(decision = 'insufficient') {
  const request = structuredClone(legacyR1QaSubmissions[0]); request.review = { status: QA_REVIEW.APPROVED, comment: '승인 시 기록한 검토 의견' }
  const record = { identity: capaIdentity(request), runId: 'run-851', attempt: 1, status: CAPA_STATE.ACTIVE,
    plan: structuredClone(planForRequest(request)), decision: { status: QA_REVIEW.APPROVED },
    source: { report: request.report, analysis: request.analysis, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, decision, opinion: '완료 평가 의견', revision: 2, planSignature: JSON.stringify(record.plan) }
  const source = capaReportSource(record, request.incident)
  const capa = { key: capaReportKey(source), source, report: capaReportDraft(source), revision: 3, status: CAPA_REPORT_STATE.COMPLETED, updatedAt: 1000 }
  capa.report.sections[0].rows.find(row => row.kind !== 'record').v = '사람이 수정한 최종 CA 본문'
  capa.report.sections[2].rows.find(row => row.kind !== 'record').v = '사람이 수정한 최종 CAPA 검토 의견'
  return { request, record, capa, draft: { key: completionReportKey(capa), source: structuredClone(capa), report: completionReportDraft(capa), revision: 0, status: COMPLETION_REPORT_STATE.DRAFT } }
}
function setup() {
  const values = new Map([['yield-qa-capa', '원본 계획'], ['yield-qa-capa-evaluations', '원본 평가'], ['yield-qa-capa-reports', '완료 CAPA']])
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  return { values, storage, store: createCompletionReportStore(storage, () => 2000) }
}
const form = draft => ({ report: structuredClone(draft.report), revision: draft.revision })
function fill(draft) {
  const input = form(draft)
  const policy = reportFieldPolicy(draft.report, ROLE.QUALITY, 'completion', draft.source)
  for (const section of input.report.sections) for (const row of section.rows) if (policyRowReview(row, section.no, policy, fieldReviewScope(draft.report, ROLE.QUALITY, 'completion')) === FIELD_REVIEW.NEEDED) editReportRow(row, `${section.name} 검토 결과를 기록함.`, true)
  return input
}

it('작성 완료 CAPA와 동일 사건의 발생·승인 RCA·완료 평가가 있어야 작성한다', () => {
  const { capa } = fixture()
  expect(canWriteCompletionReport(capa)).toBe(true)
  for (const modify of [c => { c.status = CAPA_REPORT_STATE.DRAFT }, c => { c.revision = 0 }, c => { c.key = 'other' },
    c => { c.report.batch = 850 }, c => { c.source.source.incident.batch = 850 }, c => { c.source.source.incident = null },
    c => { c.source.source.report.batch = 850 }, c => { c.source.evaluation.status = EVALUATION_STATE.DRAFT }, c => { c.source.source.review.status = QA_REVIEW.PENDING }]) {
    const invalid = structuredClone(capa); modify(invalid)
    expect(canWriteCompletionReport(invalid)).toBe(false)
    expect(() => completionReportDraft(invalid)).toThrow()
  }
})
it.each(['insufficient', 'observe'])('%s 판정과 완료 CAPA의 실제 수정 본문·승인 RCA·발생 내용을 그대로 보관한다', decision => {
  const { capa, draft } = fixture(decision), before = JSON.stringify(capa), report = draft.report
  expect(report.sections.map(section => section.name)).toEqual(['발생 및 보고 정보', '발생 및 수율 상세', '근본원인 조사 결과', '조치 확인 및 RCA 조사 결론', 'QA 검토 및 조사 완료'])
  expect(report.sections[3].rows.some(row => row.v === '사람이 수정한 최종 CA 본문')).toBe(true)
  expect(report.sections[4].rows.some(row => row.v === '사람이 수정한 최종 CAPA 검토 의견')).toBe(true)
  expect(report.sections[4].rows.find(row => row.k === '유효성 평가 판정').v).toBe(decision === 'insufficient' ? '미흡' : '추가 관찰')
  expect(report.sections[4].rows.find(row => row.k === '유효성 평가 의견').v).toBe('완료 평가 의견')
  const rcaRows = capa.source.source.report.sections.flatMap(section => section.rows)
  expect(report.sections[2].rows.map(row => row.v)).toEqual(rcaRows.map(row => row.v))
  expect(report.docNo).toBeNull()
  expect(report.sections[0].rows.find(row => row.k === '문서번호').v).toBe('기록 없음')
  expect(JSON.stringify(capa)).toBe(before)
  expect(completionSource({ ...capa, processing: false, error: '' })).toEqual(capa)
})
it('연결 표와 복수 원인의 동일 조치 이름을 식별자별로 보존하며 원인과 근거를 섞지 않는다', () => {
  const { capa } = fixture(), first = capa.report.sections[0].rows.find(row => row.actionId && row.kind !== 'record')
  capa.report.sections[0].rows.push({ ...first, k: 'R2 CA 조치 계획', causeId: 'R2', actionId: 'second-ca', v: '다른 원인의 수정 본문' })
  const report = completionReportDraft(capa)
  expect(report.sections[3].rows.find(row => row.actionId === 'second-ca')).toMatchObject({ causeId: 'R2', v: '다른 원인의 수정 본문', kind: 'record' })
  expect(report.sections[3].rows.find(row => row.actionId === first.actionId && row.causeId === first.causeId).v).toBe(first.v)
  expect(report.sections[3].tables).toEqual(capa.report.sections[1].tables)
  expect(report.sections[4].tables).toEqual(capa.report.sections[2].tables)
  expect(report.sections[0].tables[0].rows.map(cells => cells.at(-1))).toEqual([
    { documentId: 'incident', section: 1 }, { documentId: 'rca', section: 1 }, { documentId: 'capa', section: 1 },
  ])
})
it('조회·초안 생성은 저장하지 않으며 임시저장은 빈 검토 칸과 수정 내용을 복원하고 원본 바이트를 보존한다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), before = new Map(values)
  expect(store.get(draft.source)).toBeNull(); expect(store.list()).toEqual([])
  expect(values).toEqual(before)
  const input = form(draft); input.report.sections[4].rows.at(-1).v = '임시 작성한 QA 최종 의견'
  const saved = store.save(draft, input)
  expect(saved.status).toBe(COMPLETION_REPORT_STATE.DRAFT)
  expect(createCompletionReportStore(storage).get(draft.source)).toEqual(saved)
  for (const [key, value] of before) expect(values.get(key)).toBe(value)
  saved.report.sections[4].rows.at(-1).v = '반환 사본 변경'
  expect(store.get(draft.source).report.sections[4].rows.at(-1).v).toBe('임시 작성한 QA 최종 의견')
})
it('필수 내용·저장 실패·중복 완료·잠금 변경·오래된 버전을 거부하고 완료 당시 본문과 자료를 보호한다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), before = new Map(values)
  const missing = form(draft); missing.report.sections[4].rows.at(-1).v = ''
  expect(() => store.complete(draft, missing)).toThrow('필수')
  const input = fill(draft), write = storage.setItem
  storage.setItem = () => { throw new Error('저장 실패') }
  expect(() => store.complete(draft, input)).toThrow('저장 실패')
  expect(values).toEqual(before)
  storage.setItem = write
  const saved = store.save(draft, input), bytes = values.get(COMPLETION_REPORT_STORAGE_KEY)
  expect(() => store.save(draft, input)).toThrow('변경됐습니다')
  const altered = form(saved); altered.report.sections[4].rows.find(row => row.k === '유효성 평가 판정').v = '효과적'
  expect(() => store.save(draft, altered)).toThrow('잠긴')
  const changed = structuredClone(draft); changed.source.report.sections[0].rows[0].v = '소급 변경'
  expect(() => store.save(changed, form(saved))).toThrow('연결 자료')
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe(bytes)
  const completed = store.complete(draft, form(saved)), completedBytes = values.get(COMPLETION_REPORT_STORAGE_KEY)
  expect(() => store.save(draft, form(completed))).toThrow('이미 작성 완료')
  expect(() => store.complete(draft, form(completed))).toThrow('이미 작성 완료')
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe(completedBytes)
  expect(completed.source.source.evaluation.decision).toBe('insufficient')
  expect(completed.source.source.status).toBe(CAPA_STATE.ACTIVE)
})
it('사건·제출·실행·결과·완료 평가·완료 CAPA 버전이 다른 주소와 손상된 저장소를 구분한다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), saved = store.complete(draft, fill(draft)), source = draft.source.source
  const scope = [source.identity, source.runId, source.actionResult.id, source.evaluation.revision, draft.source.revision]
  expect(store.find(...scope)).toEqual(saved)
  for (const key of ['code', 'batch', 'docNo', 'submission']) expect(store.find({ ...scope[0], [key]: 'other' }, ...scope.slice(1))).toBeNull()
  for (const index of [1, 2, 3, 4]) { const wrong = [...scope]; wrong[index] = 'other'; expect(store.find(...wrong)).toBeNull() }
  expect(completionReportKey({ ...draft.source, revision: draft.source.revision + 1 })).not.toBe(draft.key)
  const target = completionReportTarget(draft.source)
  expect(target.path).toContain(`/report/${source.runId}/${encodeURIComponent(source.actionResult.id)}/${source.evaluation.revision}/completion/${draft.source.revision}`)
  storage.setItem(COMPLETION_REPORT_STORAGE_KEY, '{')
  expect(() => store.list()).toThrow()
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe('{')
})
it('입력·목차·보기 모드를 실패 시 보존하고 중복 요청·화면 해제와 사건 전환 후 늦은 응답을 버린다', async () => {
  const { draft } = fixture(), state = { ...draft, ...fill(draft), processing: false, error: '', section: 4, mode: 'raw' }
  const persist = vi.fn().mockRejectedValueOnce(new Error('저장 실패')).mockResolvedValueOnce({ ...draft, ...fill(draft), status: COMPLETION_REPORT_STATE.COMPLETED, revision: 1 })
  const notify = vi.fn(), actions = createCompletionReportActions(state, persist, notify)
  const saving = actions.save()
  expect(await actions.complete()).toBe(false); expect(await saving).toBe(false)
  expect(state).toMatchObject({ section: 4, mode: 'raw', status: COMPLETION_REPORT_STATE.DRAFT, error: '저장 실패', report: fill(draft).report })
  expect(await actions.complete()).toBe(true)
  expect(state).toMatchObject({ section: 4, mode: 'raw', status: COMPLETION_REPORT_STATE.COMPLETED })
  expect(await actions.complete()).toBe(false)
  for (const dispose of [true, false]) {
    let resolve, current = true
    const pending = new Promise(yes => { resolve = yes }), next = { ...draft, ...fill(draft), error: '', processing: false }
    const nextActions = createCompletionReportActions(next, () => pending, notify, () => current), savingNext = nextActions.complete()
    if (dispose) nextActions.dispose(); else current = false
    const calls = notify.mock.calls.length
    resolve({ status: COMPLETION_REPORT_STATE.COMPLETED, report: { title: '이전 사건' } })
    expect(await savingNext).toBe(false)
    expect(next.report).toEqual(fill(draft).report)
    expect(notify).toHaveBeenCalledTimes(calls)
  }
})
it('공통 상태는 늦은 초안으로 완료 상태를 되돌리지 않는다', () => {
  const { draft } = fixture(), shared = createCompletionReportState()
  shared.receive({ ...draft, ...fill(draft), status: COMPLETION_REPORT_STATE.COMPLETED, revision: 2 })
  shared.receive({ ...draft, revision: 1 })
  expect(shared.get(draft.source)).toMatchObject({ status: COMPLETION_REPORT_STATE.COMPLETED, revision: 2 })
  const other = structuredClone(draft.source); other.revision++
  expect(shared.get(other)).toBeNull()
})
it('목록·진행 상태·문서 상태·건수는 같은 완료보고서 주소를 사용하고 완료 저장본으로 일탈 완료 단계를 표시한다', () => {
  const { request, record, capa, draft } = fixture(), { store } = setup()
  const pending = qaReportGroups([request], [record], [capa])
  expect(pending[0].completionPending).toBe(true)
  expect(pending[0].status).toBe(QA_CASE_LABEL.COMPLETION)
  expect(qaReportSummary(pending).map(card => card.count)).toEqual([0, 0, 1])
  expect(filterQaReports(pending, { pending: false, type: [], code: [], progress: [QA_CASE_LABEL.DONE] })).toHaveLength(0)
  const saved = store.complete(draft, fill(draft)), groups = qaReportGroups([request], [record], [capa], [saved])
  expect(groups[0].status).toBe(QA_CASE_LABEL.DONE)
  const doc = groups[0].documents.find(doc => doc.kind === QA_REPORT_KIND.COMPLETION)
  expect(doc).toMatchObject({ completed: true, current: true, to: completionReportTarget(capa) })
  const filters = { pending: false, type: [], code: [], progress: [QA_CASE_LABEL.DONE] }
  expect(filterQaReports(groups, filters)).toHaveLength(1)
  expect(filterQaReports(groups, filters, '', 'completionPending')).toHaveLength(0)
  expect(qaReportSummary(groups).map(card => card.count)).toEqual([0, 0, 0])
  record.capaReport = capa; record.completionReport = saved
  expect(dashboardStages(request, record).at(-1).state).toBe(QA_STAGE.DONE)
  const old = structuredClone(saved); old.source.source.runId = 'old-run'
  old.source.source.actionResult.runId = 'old-run'
  old.source.key = capaReportKey(old.source.source); old.key = completionReportKey(old.source)
  const archived = qaReportGroups([request], [record], [capa], [old])
  expect(archived[0].completionPending).toBe(true)
  expect(archived[0].status).toBe(QA_CASE_LABEL.COMPLETION)
  expect(archived[0].documents.filter(doc => doc.kind === QA_REPORT_KIND.COMPLETION)).toHaveLength(2)
  expect(qaReportSummary(archived).at(-1).count).toBe(1)
})

it('목차 1~5의 반복된 원본 목차명만 표시에서 숨기고 의미 있는 슬래시·원인·조치·배치는 유지한다', () => {
  const { capa, draft } = fixture(), before = JSON.stringify({ capa, draft })
  const labels = completionReportLabels(draft.report, capa)
  for (const section of draft.report.sections) {
    for (const row of section.rows) {
      const label = labels[section.no][row.k]
      const candidates = [...capa.source.source.incident.sections, ...capa.source.source.report.sections, ...capa.report.sections]
      const prefix = candidates.map(section => `${section.name} / `).find(prefix => row.k.startsWith(prefix))
      expect(label).toBe(prefix ? row.k.slice(prefix.length) : row.k)
      if (row.causeId) expect(label).toContain(row.causeId)
    }
  }
  expect(labels[2]['발생 및 수율 상세 내용 / 비교 배치 / 평균 수율']).toBe('비교 배치 / 평균 수율')
  expect(labels[2]['수율 산정 기준 및 판정 / 투입 질량']).toBe('투입 질량')
  expect(labels[1]['제품 / 배치']).toBe('제품 / 배치')
  expect(completionRowLabel('기본 정보 / 발생 일시', capa.source.source.incident.sections)).toBe('발생 일시')
  expect(completionRowLabel('R2 CA / Batch 851', capa.report.sections)).toBe('R2 CA / Batch 851')
  expect(completionRowLabel('알 수 없는 그룹 / 개별 항목', capa.report.sections)).toBe('알 수 없는 그룹 / 개별 항목')
  expect(JSON.stringify({ capa, draft })).toBe(before)
})

it('기존 초안과 완료본의 저장 키·수정 본문·수치·단위·원본 바이트를 바꾸지 않고 같은 표시 이름을 사용한다', () => {
  const { draft } = fixture(), { store, storage, values } = setup(), input = fill(draft)
  draft.report.sections[3].rows.at(-1).v = '기존 사용자가 작성한 조사 결론'
  input.report.sections[3].rows.at(-1).v = draft.report.sections[3].rows.at(-1).v
  const saved = store.save(draft, input), bytes = values.get(COMPLETION_REPORT_STORAGE_KEY)
  const reopened = createCompletionReportStore(storage).get(draft.source)
  const labels = completionReportLabels(reopened.report, reopened.source)
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe(bytes)
  expect(reopened.report).toEqual(saved.report)
  const row = reopened.report.sections[3].rows.at(-1)
  expect(row).toMatchObject({ k: 'RCA 조사 결론', v: '기존 사용자가 작성한 조사 결론' })
  const forbidden = form(reopened); forbidden.report.sections[3].rows.at(-1).v = '잠긴 결론 변경'
  expect(() => store.save(draft, forbidden)).toThrow('잠긴')
  const completed = store.complete(draft, form(reopened)), completedBytes = values.get(COMPLETION_REPORT_STORAGE_KEY)
  expect(completed.report.sections[3].rows.at(-1).v).toBe(row.v)
  expect(completionReportLabels(store.get(draft.source).report, draft.source)).toEqual(labels)
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe(completedBytes)
  expect(completed.source).toEqual(draft.source)
})

it('본문 입력으로 표시 이름 계산을 다시 만들지 않아 편집 중인 칸과 목차를 유지한다', () => {
  const { draft } = fixture(), state = reactive(draft)
  const labels = computed(() => completionReportLabels(state.report, state.source)), initial = labels.value
  state.report.sections[3].rows.at(-1).v = '작성 중인 본문'
  expect(labels.value).toBe(initial)
  expect(state.report.sections[3].rows.at(-1).k).toBe('RCA 조사 결론')
})

it('저장된 CAPA·완료 보고서 상태로 단계, 작성·열람 버튼과 평가 열람을 함께 계산한다', () => {
  const { request, record, capa, draft } = fixture(), { store } = setup()
  expect(rcaReportPrimary({ ...request, review: { status: QA_REVIEW.PENDING } }, null)).toBe(true)
  expect(rcaReportPrimary(request, record)).toBe(false)
  expect(dashboardStages(request, record).map(stage => stage.state)).toEqual([QA_STAGE.DONE, QA_STAGE.DONE, QA_STAGE.CURRENT, QA_STAGE.WAIT])
  record.capaReport = { ...capa, status: CAPA_REPORT_STATE.DRAFT }
  expect(completionReportButton(qaReportProgress(record))).toMatchObject({ disabled: true, primary: false })
  expect(qaReportProgress(record)).toMatchObject({ capaCompleted: false, completed: false, showEvaluation: false })
  record.capaReport = capa
  expect(dashboardStages(request, record).slice(2).map(stage => stage.state)).toEqual([QA_STAGE.DONE, QA_STAGE.CURRENT])
  expect(completionReportButton(qaReportProgress(record))).toEqual({ label: '완료 보고서 작성', primary: true, disabled: false })
  record.completionReport = store.save(draft, form(draft))
  expect(completionReportLabel(record.completionReport)).toBe('완료 보고서 작성 중')
  expect(completionReportButton(qaReportProgress(record))).toEqual({ label: '완료 보고서 작성', primary: true, disabled: false })
  expect(qaReportProgress(record).showEvaluation).toBe(false)
  record.completionReport = store.complete(draft, fill(record.completionReport))
  expect(completionReportLabel(record.completionReport)).toBe('완료 보고서 작성 완료')
  expect(qaReportProgress(record)).toMatchObject({ capaCompleted: true, completed: true, showEvaluation: false })
  expect(completionReportButton(qaReportProgress(record))).toEqual({ label: '완료 보고서 보기', primary: false, disabled: false })
  expect(dashboardStages(request, record).every(stage => stage.state === QA_STAGE.DONE)).toBe(true)
  const before = JSON.stringify(record)
  expect(capaReportTarget(capa.source).path).toContain('/report/')
  expect(completionReportTarget(capa).path).toContain('/completion/')
  expect(rcaReportPrimary(request, record)).toBe(false)
  expect(JSON.stringify(record)).toBe(before)
})

it('다른 사건·제출·실행·완료 평가·CAPA 버전과 본문은 현재 단계를 완료시키거나 평가 열람을 숨기지 않는다', () => {
  const { request, record, capa, draft } = fixture(), { store } = setup()
  record.capaReport = capa; record.completionReport = store.complete(draft, fill(draft))
  const changes = ['code', 'batch', 'docNo', 'submission'].map(key => next => { next.identity[key] = 'other' })
  changes.push(next => { next.runId = 'other' }, next => { next.attempt++ }, next => { next.actionResult.id = 'other' },
    next => { next.evaluation.revision++ }, next => { next.capaReport.revision++ },
    next => { next.capaReport.report.sections[0].rows[0].v = '다른 완료 CAPA 본문' })
  for (const change of changes) {
    const other = structuredClone(record); change(other)
    expect(qaReportProgress(other).completed).toBe(false)
    expect(dashboardStages(request, other).at(-1).state).not.toBe(QA_STAGE.DONE)
  }
  const foreign = { ...request, id: 'another-submission' }
  expect(dashboardStages(foreign, record).at(-1).state).toBe(QA_STAGE.WAIT)
  const anotherVersion = structuredClone(record); anotherVersion.capaReport.revision++
  expect(qaReportProgress(anotherVersion).showEvaluation).toBe(false)
})

it('저장소 복원과 공통 상태가 같은 완료 버전을 유지하고 늦은 초안 응답으로 단계가 되돌아가지 않는다', () => {
  const { record, capa, draft } = fixture(), { store, storage, values } = setup()
  const saved = store.complete(draft, fill(draft)), bytes = values.get(COMPLETION_REPORT_STORAGE_KEY)
  const reports = createCapaReportState(), completions = createCompletionReportState()
  reports.receive(capa); completions.receive(createCompletionReportStore(storage).get(capa))
  expect(qaReportProgress(record, reports, completions)).toMatchObject({ completed: true, showEvaluation: false })
  completions.receive({ ...draft, revision: 0 })
  reports.receive({ ...capa, revision: capa.revision - 1, status: CAPA_REPORT_STATE.DRAFT })
  expect(qaReportProgress(record, reports, completions).completionReport).toEqual(saved)
  expect(values.get(COMPLETION_REPORT_STORAGE_KEY)).toBe(bytes)
})

it('완료 저장 성공 후 같은 사건 대시보드의 일탈 완료 포커스를 한 번 전달하며 완료본 재열람은 이동하지 않는다', async () => {
  const { draft } = fixture(), { store } = setup(), state = { ...draft, ...fill(draft), processing: false, error: '' }
  const navigate = vi.fn(), persist = vi.fn((form, complete) => complete ? store.complete(draft, form) : store.save(draft, form))
  const actions = createCompletionReportActions(state, persist, undefined, undefined,
    saved => navigate(completionReportBackLink(reactive(saved), { cause: 'R1', analysis: '1' }).to))
  expect(navigate).not.toHaveBeenCalled()
  const completing = actions.complete()
  expect(await actions.complete()).toBe(false)
  expect(await completing).toBe(true)
  expect(completionReportLabel(state)).toBe('완료 보고서 작성 완료')
  expect(navigate).toHaveBeenCalledTimes(1)
  const target = navigate.mock.calls[0][0], history = structuredClone(target.state)
  expect(target).toMatchObject({ path: '/qa/monitoring', query: { code: '13', batch: '851', submission: draft.source.source.identity.submission, cause: 'R1', analysis: '1' } })
  expect(history).toEqual({ qaCapaFocus: draft.source.source.identity, qaCapaFocusStage: QA_FOCUS_STAGE.COMPLETE, qaCapaFocusReport: { key: state.key, revision: state.revision } })
  const reopened = createCompletionReportActions({ ...state }, persist, undefined, undefined, navigate)
  expect(await reopened.complete()).toBe(false)
  expect(navigate).toHaveBeenCalledTimes(1)
})

it('검증·저장 실패와 임시저장은 대시보드 이동이나 일탈 완료를 실행하지 않는다', async () => {
  const { record, capa, draft } = fixture(), { store } = setup(), navigate = vi.fn()
  const state = { ...draft, report: structuredClone(draft.report), processing: false, error: '', section: 5, mode: 'raw' }
  state.report.sections[4].rows.find(row => row.k === 'QA 최종 검토 의견').v = ''
  const persist = vi.fn((input, complete) => complete ? Promise.reject(new Error('저장 실패')) : store.save(draft, input))
  const actions = createCompletionReportActions(state, persist, undefined, undefined, navigate)
  expect(await actions.complete()).toBe(false)
  expect(persist).not.toHaveBeenCalled()
  Object.assign(state, fill(draft))
  const before = structuredClone(state.report)
  expect(await actions.save()).toBe(true)
  record.capaReport = capa; record.completionReport = { ...state }
  expect(dashboardStages({ report: record.identity, id: record.identity.submission, review: record.source.review }, record).at(-1).state).toBe(QA_STAGE.CURRENT)
  expect(await actions.complete()).toBe(false)
  expect(state).toMatchObject({ report: before, section: 5, mode: 'raw', status: COMPLETION_REPORT_STATE.DRAFT, error: '저장 실패' })
  expect(navigate).not.toHaveBeenCalled()
})

it('일탈 완료 포커스는 같은 사건·보고서 버전의 준비된 단계에서만 한 번 소비하고 CAPA 복귀를 보존한다', () => {
  const { request, record, capa, draft } = fixture(), { store } = setup()
  const saved = store.complete(draft, fill(draft))
  record.capaReport = capa; record.completionReport = saved
  const target = completionReportBackLink(reactive(saved)).to
  const history = { state: { ...structuredClone(target.state), position: 7 }, replaceState: vi.fn(function (state) { this.state = state }) }
  const focus = dashboardFocusTarget(history.state, request, record)
  expect(focus.selector).toBe('#qa-deviation-complete')
  expect(consumeCapaFocus(history, capaIdentity(request))).toBe(false)
  expect(consumeCapaFocus(history, capaIdentity(request), focus.stage, { ...focus.scope, revision: 99 })).toBe(false)
  expect(dashboardFocusTarget(history.state, { ...request, id: 'other' }, record)).toBeNull()
  expect(dashboardFocusTarget(history.state, request, { ...record, completionReport: null })).toBeNull()
  const oldVersion = structuredClone(record); oldVersion.capaReport.revision++
  expect(dashboardFocusTarget(history.state, request, oldVersion)).toBeNull()
  expect(consumeCapaFocus(history, capaIdentity(request), focus.stage, focus.scope)).toBe(true)
  expect(history.state).toEqual({ position: 7, qaCapaFocus: null })
  expect(consumeCapaFocus(history, capaIdentity(request), focus.stage, focus.scope)).toBe(false)
  history.state = capaEvaluationBackLink(record.identity).to.state
  expect(dashboardFocusTarget(history.state, request, record).selector).toBe('#qa-capa-analysis')
  expect(consumeCapaFocus(history, record.identity)).toBe(true)
})

it.each(['dispose', 'switch'])('%s 후 늦은 완료 응답은 일탈 완료 단계로 이동하지 않는다', async change => {
  for (const fails of [false, true]) {
    const { draft } = fixture(), state = { ...draft, ...fill(draft), error: '', processing: false }, navigate = vi.fn()
    let resolve, reject, current = true
    const pending = new Promise((yes, no) => { resolve = yes; reject = no })
    const actions = createCompletionReportActions(state, () => pending, undefined, () => current, navigate), completing = actions.complete()
    if (change === 'dispose') actions.dispose(); else current = false
    if (fails) reject(new Error('지난 사건 저장 오류'))
    else resolve({ ...draft, ...fill(draft), status: COMPLETION_REPORT_STATE.COMPLETED, revision: 1 })
    expect(await completing).toBe(false)
    expect(state.status).toBe(COMPLETION_REPORT_STATE.DRAFT)
    expect(state.error).toBe('')
    expect(navigate).not.toHaveBeenCalled()
  }
})

it('필수 입력 오류는 첫 누락 목차와 저장 키를 전달하고 정상 입력 전에는 저장·이동하지 않는다', async () => {
  const { draft } = fixture(), state = { ...draft, processing: false, error: '' }, persist = vi.fn(), navigate = vi.fn(), invalid = vi.fn()
  const action = state.report.sections[3].rows.find(row => row.actionId && row.k.endsWith(' 조치 계획'))
  editReportRow(action, '', true); editReportRow(state.report.sections[4].rows.at(-1), '', true)
  const actions = createCompletionReportActions(state, persist, undefined, undefined, navigate, invalid)
  expect(await actions.complete()).toBe(false)
  expect(invalid.mock.calls.at(-1)[0]).toMatchObject({ section: 4, key: action.k })
  editReportRow(action, '사용자가 입력한 조치 내용', true)
  expect(await actions.complete()).toBe(false)
  expect(invalid.mock.calls.at(-1)[0]).toMatchObject({ section: 5, key: 'QA 최종 검토 의견' })
  expect(persist).not.toHaveBeenCalled()
  expect(navigate).not.toHaveBeenCalled()
})

it('완료 보고서 버튼은 현재 완료 CAPA가 있을 때만 연결되고 평가는 완료 저장 직후부터 숨긴다', () => {
  const { record, capa } = fixture()
  expect(qaReportProgress(record).writable).toBe(false)
  record.capaReport = capa
  expect(qaReportProgress(record)).toMatchObject({ writable: true, showEvaluation: false })
  const draft = structuredClone(record); draft.evaluation.status = EVALUATION_STATE.DRAFT
  expect(qaReportProgress(draft)).toMatchObject({ writable: false, showEvaluation: true })
  draft.evaluation.revision++
  expect(qaReportProgress(draft).showEvaluation).toBe(true)
})

it('모든 작성 칸에 초안을 제공하며 인용 의견과 다른 목적의 QA 최종 의견은 별도 확인이 필요하다', () => {
  const { draft, capa } = fixture(), report = draft.report
  expect(report.sections.flatMap(section => section.rows).filter(row => row.kind !== 'record').every(row => row.v.trim())).toBe(true)
  const conclusion = report.sections[3].rows.at(-1), opinion = report.sections[4].rows.at(-1)
  expect(conclusion.reviewOrigin).toBe(REPORT_ORIGIN.GENERATED)
  expect(reportRowReview(conclusion, 'completion')).toBe(REPORT_REVIEW.NEEDED)
  expect(reportSectionFilled(report.sections[3], 'completion')).toBe(false)
  expect(opinion.v).toBe(capa.report.sections[2].rows.find(row => row.k === '보고서 검토 의견').v)
  expect(reportRowReview(opinion, 'completion')).toBe(REPORT_REVIEW.NEEDED)
  expect(reportSectionFilled(report.sections[4], 'completion')).toBe(false)
  expect(reportRowReview(report.sections[0].rows[0], 'completion')).toBe(REPORT_REVIEW.NEEDED)
})
it('같은 조사 결론도 승인 원문 인용이면 채움이고 조회·자동 생성만으로 새 해석을 검토 완료하지 않는다', () => {
  const { capa, draft } = fixture(), before = JSON.stringify(draft)
  reportSectionFilled(draft.report.sections[3], 'completion')
  expect(JSON.stringify(draft)).toBe(before)
  capa.source.source.report.sections[3].rows.push({ k: '조사 결론', v: '승인 당시 확정한 결론' })
  const quoted = completionReportDraft(capa).sections[3].rows.at(-1)
  expect(quoted.v).toBe('승인 당시 확정한 결론')
  expect(reportRowReview(quoted, 'completion')).toBe(REPORT_REVIEW.FILLED)
})
it('사람이 검토한 초안과 옛 빈 저장본·완료본은 재생성하지 않고 그대로 복원한다', () => {
  const { draft } = fixture(), { store, storage } = setup(), input = form(draft)
  const row = input.report.sections[4].rows.at(-1)
  editReportRow(row, '직접 고친 결론'); confirmReportRow(row, fieldReviewScope(draft.report, ROLE.QUALITY, 'completion'))
  const saved = store.save(draft, input)
  expect(policyRowReview(saved.report.sections[4].rows.at(-1), 5, reportFieldPolicy(draft.report, ROLE.QUALITY, 'completion', draft.source), fieldReviewScope(draft.report, ROLE.QUALITY, 'completion'))).toBe(REPORT_REVIEW.FILLED)
  const old = structuredClone(saved); delete old.report.sections[4].rows.at(-1).reviewOrigin; delete old.report.sections[4].rows.at(-1).reviewed
  old.report.sections[4].rows.at(-1).v = ''
  storage.setItem(COMPLETION_REPORT_STORAGE_KEY, JSON.stringify({ [old.key]: old }))
  expect(store.get(draft.source).report).toEqual(old.report)
  const oldInput = form(old); editReportRow(oldInput.report.sections[4].rows.at(-1), '이전 초안에서 직접 고친 결론')
  confirmReportRow(oldInput.report.sections[4].rows.at(-1), fieldReviewScope(old.report, ROLE.QUALITY, 'completion'))
  const completed = store.complete(draft, oldInput), bytes = storage.getItem(COMPLETION_REPORT_STORAGE_KEY)
  expect(store.get(draft.source)).toEqual(completed)
  expect(storage.getItem(COMPLETION_REPORT_STORAGE_KEY)).toBe(bytes)
})

it('완료 CAPA에서 수정·확인된 본문을 인용해도 출처 이력을 보존하고 새 QA 판단의 확인은 복사하지 않는다', () => {
  const { capa } = fixture(), sourceRow = capa.report.sections[0].rows.find(row => row.kind !== 'record')
  editReportRow(sourceRow, '승인 계획을 검토해 완료한 조치 본문'); confirmReportRow(sourceRow, capa.report.id)
  const before = JSON.stringify(capa), report = completionReportDraft(capa)
  const quote = report.sections[3].rows.find(row => row.actionId === sourceRow.actionId && row.k.endsWith(sourceRow.k))
  expect(quote.v).toBe(sourceRow.v)
  expect(quote.sourceRef.origin).toBe(sourceRow.reviewOrigin)
  expect(reportRowReview(quote, 'completion', report.id)).toBe(REPORT_REVIEW.FILLED)
  expect(reportRowReview(report.sections[4].rows.at(-1), 'completion', report.id)).toBe(REPORT_REVIEW.NEEDED)
  expect(JSON.stringify(capa)).toBe(before)
  const section5 = report.sections[4]
  expect(section5.rows.find(row => row.k.endsWith('/ 보고서 검토 의견')).v).toBe(capa.report.sections[2].rows.find(row => row.k === '보고서 검토 의견').v)
  expect(section5.tables).toEqual(capa.report.sections[2].tables)
})
