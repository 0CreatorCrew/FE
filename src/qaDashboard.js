import { QA_REVIEW } from './reviews'

export const QA_STAGE = { DONE: 'done', CURRENT: 'current', WAIT: 'wait' }

export function requestForBatch(requests, code, batch, submission) {
  const matches = requests.filter(
    (s) => String(s.report.code) === String(code) && String(s.report.batch) === String(batch) && (!submission || s.id === submission),
  )
  return matches.length === 1 ? matches[0] : null
}

export function linkedAnalysis(request) {
  const a = request?.analysis,
    r = request?.report
  return a && String(a.code) === String(r.code) && String(a.batch) === String(r.batch) ? a : null
}

export function dashboardStages(request) {
  return [
    { id: 'incident', label: '일탈 발생', state: request?.incident ? QA_STAGE.DONE : QA_STAGE.WAIT },
    { id: 'rca', label: 'RCA', state: request?.review?.status === QA_REVIEW.APPROVED ? QA_STAGE.DONE : request ? QA_STAGE.CURRENT : QA_STAGE.WAIT },
    { id: 'capa', label: 'CAPA', state: QA_STAGE.WAIT },
    { id: 'complete', label: '일탈 완료', state: QA_STAGE.WAIT },
  ]
}

export function rcaTrends(result, cause) {
  const trends = result?.trend ?? []
  // 원인별 연결이 없는 공통 인자 추이는 원인 선택 후에도 유지한다.
  if (!cause || !trends.some(t => t.tags?.length)) return trends
  return trends.filter(t => t.tags?.includes(cause))
}

export function monitoringTarget(report, context = {}) {
  return {
    path: '/qa/monitoring',
    query: { code: String(report.code), batch: String(report.batch), submission: context.submission, cause: context.cause, analysis: context.analysis },
  }
}

export async function reviewAndReturn(actions, status, target, navigate) {
  if (!actions || !(await actions.perform(status))) return false
  await navigate(target)
  return true
}
