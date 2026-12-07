import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { requestForBatch, linkedAnalysis, monitoringAnalysis, dashboardStages, rcaTrends, monitoringTarget, reviewAndReturn, capaDetailTarget, capaBackLink, QA_STAGE } from './qaDashboard'
import { qaSubmissions, legacyQaSubmissions } from './data/qaSubmissions'
import { QA_REVIEW, createReviewActions, createReviewStore } from './reviews'
import { createSubmissionStore, mergeSubmissions, submissionPath } from './submissions'
import { qaNoticeItems } from './qaNotices'
import { capaIdentity, consumeCapaFocus } from './qaCapa'

describe('QA 대시보드 연결', () => {
  it.each(['/qa/monitoring', '/qa/monitoring/history'])('%s에서 CAPA 상세로 들어가면 같은 사건과 선택을 보존하고 CAPA 복귀 의도를 전달한다', (path) => {
    const request = qaSubmissions[0], identity = { ...request.report, submission: request.id }
    const route = { path, query: { code: String(identity.code), batch: String(identity.batch), submission: identity.submission, cause: 'R1', analysis: '1', month: '2021-01', capaRoot: 'R1', next: 'https://outside.test' } }
    const before = JSON.stringify(route), target = capaDetailTarget(request, route)
    expect(target.path).toContain('/qa/capa/')
    const savedState = JSON.parse(JSON.stringify(target.state)) // 새로고침 후 history state 복원
    const back = capaBackLink(request, { ...target.query, capaCause: 'R1', capaDoc: 'kgmp' }, savedState)
    expect(back.label).toBe('수율 대시보드')
    expect(back.to).toEqual({
      path, query: { code: String(identity.code), batch: String(identity.batch), submission: identity.submission, cause: 'R1', analysis: '1', month: '2021-01', capaRoot: 'R1', capaCause: 'R1', capaDoc: 'kgmp', capaRcaDoc: identity.docNo },
      state: { qaCapaFocus: { code: identity.code, batch: identity.batch, docNo: identity.docNo, submission: identity.submission } },
    })
    expect(back.to.query).not.toHaveProperty('next')
    expect(JSON.stringify(route)).toBe(before)
  })
  it('상세에서 원인을 바꾸며 지운 문서·비교 문맥을 복귀 시 예전 값으로 되살리지 않는다', () => {
    const request = qaSubmissions[0], route = { path: '/qa/monitoring', query: { capaCause: 'R1', capaDoc: 'old-doc', capaPreview: 'old-doc', capaSimilar: '720' } }
    const target = capaDetailTarget(request, route)
    const back = capaBackLink(request, { capaCause: 'R2' }, target.state)
    expect(back.to.query.capaCause).toBe('R2')
    for (const key of ['capaDoc', 'capaPreview', 'capaSimilar']) expect(back.to.query).not.toHaveProperty(key)
  })
  it('CAPA 메뉴·직접 주소·문맥 없는 새로고침은 기존 기본 복귀를 유지하고 자동 스크롤 의도를 만들지 않는다', () => {
    const request = qaSubmissions[0], query = { capaCause: 'R1' }
    expect(capaDetailTarget(request, { path: '/qa/capa', query })).not.toHaveProperty('state')
    for (const state of [undefined, null, {}]) {
      const back = capaBackLink(request, query, state)
      expect(back).toEqual({ label: 'CAPA 관리', to: monitoringTarget(request.report, { ...query, submission: request.id }) })
      expect(back.to).not.toHaveProperty('state')
    }
    expect(capaBackLink(null)).toEqual({ label: 'CAPA 관리', to: '/qa/monitoring' })
  })
  it('외부·다른 역할 경로와 다른 사건의 복귀 문맥을 거부한다', () => {
    const request = qaSubmissions[0], state = capaDetailTarget(request, { path: '/qa/monitoring', query: {} }).state
    for (const path of ['https://outside.test', '//outside.test', '/monitoring', '/qa/reports'])
      expect(capaBackLink(request, {}, { qaCapaReturn: { ...state.qaCapaReturn, path } }).label).toBe('CAPA 관리')
    for (const field of ['code', 'batch', 'docNo', 'submission']) {
      const identity = { ...state.qaCapaReturn.identity, [field]: 'another' }
      expect(capaBackLink(request, {}, { qaCapaReturn: { ...state.qaCapaReturn, identity } }).label).toBe('CAPA 관리')
    }
  })
  it('현재 원인 목록을 ID로 연결하고 제출 당시 스냅샷·차트 수치는 변경하지 않는다', () => {
    const original = qaSubmissions[0]
    const current = {
      ...original,
      referencePlan: {
        causes: [
          { id: 'cause-b', title: '실제 원인 B' },
          { id: 'cause-a', title: '실제 원인 A' },
          { id: 'cause-c', title: '조치 없는 실제 원인 C', actions: [] },
          { id: 'blank', placeholder: true },
        ],
        monitoring: {
          code: original.report.code,
          batch: original.report.batch,
          result: { cards: [{ id: 'cause-a', name: '이전 표시 A', value: 25 }], trend: original.analysis.result.trend },
        },
      },
    }
    const before = JSON.stringify(current),
      display = monitoringAnalysis(current)
    expect(display.result.cards.map((c) => [c.id, c.name])).toEqual([
      ['cause-b', '실제 원인 B'],
      ['cause-a', '실제 원인 A'],
      ['cause-c', '조치 없는 실제 원인 C'],
    ])
    expect(display.result.cards.find((c) => c.id === 'cause-a').value).toBe(25)
    expect(display.result.trend).toEqual(original.analysis.result.trend)
    expect(linkedAnalysis(current)).toBe(original.analysis)
    expect(JSON.stringify(current)).toBe(before)
    expect(monitoringAnalysis({ ...current, referencePlan: { ...current.referencePlan, causes: [] } }).result.cards).toEqual([])
  })
  it('5 Whys는 표시용 빈 배열 대신 같은 제출본의 원인 ID로 연결하고 다른 원인의 본문을 섞지 않는다', () => {
    const original = qaSubmissions[0]
    const causes = [
      { id: 'root-b', short: '원인 B', whys: [{ q: '제출 당시 B의 분석', confirmed: true }] },
      { id: 'root-a', short: '원인 A', whys: [{ q: '제출 당시 A의 분석', confirmed: true }] },
      { id: 'unrelated', short: '다른 원인', whys: [{ q: '다른 원인의 본문', confirmed: true }] },
    ]
    const request = { ...original, analysis: { ...original.analysis, causes }, referencePlan: {
      causes: [{ id: 'root-a', title: '원인 A' }, { id: 'root-b', title: '원인 B' }],
      monitoring: { code: original.report.code, batch: original.report.batch, causes: [], result: { cards: [] } },
    } }
    const before = JSON.stringify(request), display = monitoringAnalysis(request)
    expect(display.causes).toEqual(causes.filter(cause => cause.id !== 'unrelated'))
    expect(display.causes.find(cause => cause.id === 'root-a').whys[0].q).toBe('제출 당시 A의 분석')
    expect(display.causes.find(cause => cause.id === 'root-b').whys[0].q).toBe('제출 당시 B의 분석')
    expect(monitoringAnalysis({ ...request, analysis: null }).causes).toEqual([])
    expect(monitoringAnalysis({ ...request, analysis: { ...request.analysis, batch: 850 } }).causes).toEqual([])
    expect(monitoringAnalysis({ ...request, referencePlan: { ...request.referencePlan, causes: [] } }).causes).toEqual([])
    expect(JSON.stringify(request)).toBe(before)
  })
  it('다른 사건의 CAPA 표시 자료나 배치가 다른 참고 분석은 현재 사건에 붙이지 않는다', () => {
    const request = qaSubmissions[0],
      before = request.analysis
    const wrong = {
      identity: { ...request.report, submission: 'another' },
      plan: { root: { id: 'other' }, monitoring: { code: request.report.code, batch: request.report.batch, result: { cards: [] } } },
    }
    expect(monitoringAnalysis(request, wrong)).toBe(before)
    expect(monitoringAnalysis({ ...request, referencePlan: { monitoring: { code: 23, batch: 851 } } })).toBe(before)
    expect(monitoringAnalysis(null, wrong)).toBeNull()
  })
  it('초기 분석 완료를 QA 승인이나 CAPA 완료로 바꾸지 않는다', () => {
    const request = qaSubmissions[0]
    expect(linkedAnalysis(request)).toBe(request.analysis)
    expect(dashboardStages(request).map((s) => s.state)).toEqual([QA_STAGE.DONE, QA_STAGE.CURRENT, QA_STAGE.WAIT, QA_STAGE.WAIT])
    expect(dashboardStages(null).every((s) => s.state === QA_STAGE.WAIT)).toBe(true)
    expect(
      dashboardStages({ ...request, incident: null })
        .filter((s) => s.state === QA_STAGE.CURRENT)
        .map((s) => s.id),
    ).toEqual(['rca'])
    expect(dashboardStages({ ...request, review: { status: QA_REVIEW.APPROVED } }).map((s) => s.state)).toEqual([
      QA_STAGE.DONE,
      QA_STAGE.DONE,
      QA_STAGE.WAIT,
      QA_STAGE.WAIT,
    ])
  })
  it('제품·배치가 다르거나 저장본의 분석이 미연결이면 다른 분석을 대신 쓰지 않는다', () => {
    expect(requestForBatch(qaSubmissions, 23, 851)).toBeNull()
    expect(requestForBatch(qaSubmissions, 13, 850)).toBeNull()
    const duplicate = { ...qaSubmissions[0], id: 'another-submission' }
    expect(requestForBatch([...qaSubmissions, duplicate], 13, 851)).toBeNull()
    expect(requestForBatch([...qaSubmissions, duplicate], 13, 851, duplicate.id)).toBe(duplicate)
    expect(linkedAnalysis({ ...qaSubmissions[0], analysis: undefined })).toBeNull()
    expect(linkedAnalysis({ ...qaSubmissions[0], analysis: { ...qaSubmissions[0].analysis, batch: 850 } })).toBeNull()
  })
  it('기존 공정의 저장본을 기본 선택하고 알림·보고서 복귀에 다른 분석을 붙이지 않는다', () => {
    const values = new Map(),
      initial = qaSubmissions[0]
    const store = createSubmissionStore({ getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) })
    expect(requestForBatch(qaSubmissions, initial.report.code, initial.report.batch).id).toBe(initial.id)
    const before = requestForBatch(mergeSubmissions(qaSubmissions, []), initial.report.code, initial.report.batch, initial.id)
    expect(linkedAnalysis(before)).toEqual(initial.analysis)
    const saved = store.save(initial.report, initial.incident, 'test-local-submission')
    const requests = mergeSubmissions(qaSubmissions, store.list()).map((s) => ({ ...s, review: { status: QA_REVIEW.PENDING } }))
    const selected = requestForBatch(requests, initial.report.code, initial.report.batch, saved.id)
    expect(selected.id).toBe(saved.id)
    expect(linkedAnalysis(selected)).toBeNull()
    expect(requestForBatch(requests, initial.report.code, initial.report.batch, initial.id)).toBeNull()
    expect(qaNoticeItems(requests, {}).find((n) => n.identity.submission === saved.id).to).toBe(submissionPath(saved))
    const target = monitoringTarget(selected.report, { submission: selected.id, cause: 'R2', analysis: '1' })
    expect(requestForBatch(requests, target.query.code, target.query.batch, target.query.submission).id).toBe(saved.id)
    expect(linkedAnalysis(selected)).toBeNull()
    expect(store.list()[0].report).toEqual(initial.report)
  })
  it('선택 후보에 연결된 지표만 표시하고 해제하면 전체 지표를 복원한다', () => {
    const result = legacyQaSubmissions.find((s) => s.id === 'mock-rca-851').analysis.result
    expect(rcaTrends(result, 'R1').every((t) => t.tags.includes('R1'))).toBe(true)
    expect(rcaTrends(result, 'R1').length).toBeGreaterThan(0)
    expect(rcaTrends(result, '')).toHaveLength(result.trend.length)
  })
  it('보고서에서 돌아오는 경로는 QA 제품·배치·후보·펼침 문맥을 보존한다', () => {
    const target = monitoringTarget(qaSubmissions.find((s) => s.id === 'mock-rca-851').report, {
      submission: 'mock-rca-851',
      cause: 'R2',
      analysis: '1',
      unrelated: '/monitoring',
    })
    expect(target).toEqual({
      path: '/qa/monitoring',
      query: { code: '13', batch: '851', submission: 'mock-rca-851', cause: 'R2', analysis: '1', capaRcaDoc: 'RCA-2021-0122-851' },
    })
  })
})

describe('QA 검토 후 대시보드 복귀', () => {
  it.each([QA_REVIEW.APPROVED, QA_REVIEW.CHANGES])('%s 저장·토스트 이후 같은 QA 배치로 한 번만 이동한다', async (status) => {
    const values = new Map(),
      identity = { code: 23, batch: 790, docNo: 'RCA-other', submission: 'submitted-other' }
    const store = createReviewStore({
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    })
    const state = { comment: '', status: QA_REVIEW.PENDING, saving: false, processing: false, error: '' },
      notify = vi.fn()
    let complete
    const waiting = new Promise((resolve) => {
      complete = resolve
    })
    const actions = createReviewActions(
      state,
      identity,
      store.saveComment,
      async (...args) => {
        await waiting
        return store.decide(...args)
      },
      notify,
    )
    const target = monitoringTarget(identity, { submission: identity.submission, cause: 'R2', analysis: '1' })
    const navigate = vi.fn(async (destination) => {
      expect(store.get(identity).status).toBe(status)
      expect(notify).toHaveBeenCalledTimes(1)
      expect(notify.mock.calls[0][0]).toBe('ok')
      expect(destination).toEqual({
        ...target,
        ...(status === QA_REVIEW.APPROVED ? { state: { qaCapaFocus: { ...identity, code: '23', batch: '790' } } } : {}),
      })
    })
    actions.edit('검토 의견')
    expect(navigate).not.toHaveBeenCalled()
    const pending = reviewAndReturn(actions, status, target, navigate)
    expect(navigate).not.toHaveBeenCalled()
    expect(await reviewAndReturn(actions, status, target, navigate)).toBe(false)
    complete()
    expect(await pending).toBe(true)
    expect(await reviewAndReturn(actions, status, target, navigate)).toBe(false)
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenCalledTimes(1)
  })
  it.each([QA_REVIEW.APPROVED, QA_REVIEW.CHANGES])('%s 저장 실패 시 이동하지 않고 입력을 유지한다', async (status) => {
    const state = { comment: '유지할 의견', status: QA_REVIEW.PENDING },
      notify = vi.fn(),
      navigate = vi.fn()
    const actions = createReviewActions(
      state,
      {},
      async () => {},
      async () => {
        throw new Error('저장 실패')
      },
      notify,
    )
    expect(await reviewAndReturn(actions, status, {}, navigate)).toBe(false)
    expect(navigate).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledExactlyOnceWith('fail', '저장 실패')
    expect(state).toMatchObject({ comment: '유지할 의견', status: QA_REVIEW.PENDING, error: '저장 실패', processing: false })
  })
  it('공백 보완 사유는 저장·이동하지 않는다', async () => {
    const state = { comment: ' \n\t ', status: QA_REVIEW.PENDING },
      decide = vi.fn(),
      navigate = vi.fn(),
      notify = vi.fn()
    const actions = createReviewActions(state, {}, async () => {}, decide, notify)
    expect(await reviewAndReturn(actions, QA_REVIEW.CHANGES, {}, navigate)).toBe(false)
    expect(decide).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledExactlyOnceWith('fail', '보완 요청 사유를 입력해 주세요')
    expect(state.comment).toBe(' \n\t ')
  })
  it('승인 복귀의 사건·제출 건이 모두 맞을 때만 스크롤 의도를 한 번 소비하고 라우터 상태를 보존한다', () => {
    const identity = { code: 13, batch: 851, docNo: 'RCA-851', submission: 'actual' }
    const history = {
      state: { position: 4, qaCapaFocus: identity },
      replaceState: vi.fn(function (value) {
        this.state = value
      }),
    }
    for (const other of [{ code: 23 }, { batch: 790 }, { docNo: 'other' }, { submission: 'other' }])
      expect(consumeCapaFocus(history, { ...identity, ...other })).toBe(false)
    expect(history.replaceState).not.toHaveBeenCalled()
    expect(consumeCapaFocus(history, identity)).toBe(true)
    expect(history.state).toEqual({ position: 4, qaCapaFocus: null })
    expect(consumeCapaFocus(history, identity)).toBe(false)
    expect(history.replaceState).toHaveBeenCalledTimes(1)
  })
})

it('평가 화면의 대시보드 복귀는 같은 사건 문맥과 CAPA 렌더링 후 포커스 의도를 유지한다', async () => {
  const { capaEvaluationBackLink } = await import('./qaDashboard')
  const { capaEvaluationTarget } = await import('./qaCapaResult')
  const request = qaSubmissions[0], identity = { ...request.report, submission: request.id }
  for (const path of ['/qa/monitoring', '/qa/monitoring/history']) {
    const detail = capaDetailTarget(request, { path, query: { code: '13', batch: '851', submission: request.id, capaRcaDoc: request.report.docNo, month: '2021-01', capaCause: 'R1' } })
    const evaluation = capaEvaluationTarget({ identity, runId: 'current-run' }, detail.query, detail.state)
    const back = capaEvaluationBackLink(identity, evaluation.query, structuredClone(evaluation.state))
    expect(back.label).toBe('수율 대시보드')
    expect(back.to).toMatchObject({ path, query: { code: '13', batch: '851', submission: request.id, capaRcaDoc: request.report.docNo, month: '2021-01' }, state: { qaCapaFocus: capaIdentity(request) } })
    const history = { state: back.to.state, replaceState(next) { this.state = next } }
    expect(consumeCapaFocus(history, identity)).toBe(true)
    expect(consumeCapaFocus(history, identity)).toBe(false)
  }
  const direct = capaEvaluationBackLink(identity)
  expect(direct.to).toMatchObject({ path: '/qa/monitoring', query: { code: '13', batch: '851', submission: request.id, capaRcaDoc: request.report.docNo }, state: { qaCapaFocus: capaIdentity(request) } })
})

it('평가 API에서 받은 반응형 식별자도 브라우저 history에 복제 가능한 복귀 상태로 전달한다', async () => {
  const { capaEvaluationBackLink } = await import('./qaDashboard')
  const identity = reactive({ code: 13, batch: 851, docNo: 'RCA-851', submission: 'sent' })
  const back = capaEvaluationBackLink(identity)
  expect(structuredClone(back.to.state)).toEqual({ qaCapaFocus: { code: 13, batch: 851, docNo: 'RCA-851', submission: 'sent' } })
  identity.batch = 852
  expect(back.to.state.qaCapaFocus.batch).toBe(851)
})
