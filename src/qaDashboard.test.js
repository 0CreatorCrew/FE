import { describe, expect, it, vi } from 'vitest'
import { requestForBatch, linkedAnalysis, dashboardStages, rcaTrends, monitoringTarget, reviewAndReturn, QA_STAGE } from './qaDashboard'
import { qaSubmissions, legacyQaSubmissions } from './data/qaSubmissions'
import { QA_REVIEW, createReviewActions, createReviewStore } from './reviews'
import { createSubmissionStore, mergeSubmissions, submissionPath } from './submissions'
import { qaNoticeItems } from './qaNotices'

describe('QA 대시보드 연결', () => {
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
  it('배치만 지정한 주소도 현재 저장본을 선택하고 알림·보고서 복귀에서 다른 분석을 붙이지 않는다', () => {
    const values = new Map(), initial = qaSubmissions[0]
    const store = createSubmissionStore({ getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) })
    const before = requestForBatch(mergeSubmissions(qaSubmissions, []), initial.report.code, initial.report.batch)
    expect(linkedAnalysis(before)).toEqual(initial.analysis)
    const saved = store.save(initial.report, initial.incident, 'test-local-submission')
    const requests = mergeSubmissions(qaSubmissions, store.list()).map((s) => ({ ...s, review: { status: QA_REVIEW.PENDING } }))
    const selected = requestForBatch(requests, initial.report.code, initial.report.batch)
    expect(selected.id).toBe(saved.id)
    expect(linkedAnalysis(selected)).toBeNull()
    expect(requestForBatch(requests, initial.report.code, initial.report.batch, initial.id)).toBeNull()
    expect(qaNoticeItems(requests, {})[0].to).toBe(submissionPath(saved))
    const target = monitoringTarget(selected.report, { submission: selected.id, cause: 'R2', analysis: '1' })
    expect(requestForBatch(requests, target.query.code, target.query.batch, target.query.submission).id).toBe(saved.id)
    expect(linkedAnalysis(selected)).toBeNull()
    expect(store.list()[0].report).toEqual(initial.report)
  })
  it('선택 후보에 연결된 지표만 표시하고 해제하면 전체 지표를 복원한다', () => {
    const result = legacyQaSubmissions[0].analysis.result
    expect(rcaTrends(result, 'R1').every((t) => t.tags.includes('R1'))).toBe(true)
    expect(rcaTrends(result, 'R1').length).toBeGreaterThan(0)
    expect(rcaTrends(result, '')).toHaveLength(result.trend.length)
  })
  it('보고서에서 돌아오는 경로는 QA 제품·배치·후보·펼침 문맥을 보존한다', () => {
    const target = monitoringTarget(qaSubmissions[0].report, { submission: 'mock-rca-851', cause: 'R2', analysis: '1', unrelated: '/monitoring' })
    expect(target).toEqual({ path: '/qa/monitoring', query: { code: '13', batch: '851', submission: 'mock-rca-851', cause: 'R2', analysis: '1' } })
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
      expect(destination).toEqual({ path: '/qa/monitoring', query: { code: '23', batch: '790', submission: identity.submission, cause: 'R2', analysis: '1' } })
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
})
