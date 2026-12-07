import { QA_REVIEW, reviewKey } from './reviews'
import { capaContext, withoutCapaContext, capaIdentity, capaPath, CAPA_CONTEXT_KEYS, CAPA_MENU_LABEL } from './qaCapa'
import { capaCauses, capaDisplayPlan } from './qaCapaView'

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

// 현재 시나리오의 표시 자료를 사용해도 제출 당시 분석은 linkedAnalysis로 그대로 열람할 수 있다.
export function monitoringAnalysis(request, record = null) {
  if (!request) return null
  const identity = { ...request.report, submission: request.id }
  const plan = request.referencePlan ?? (record?.identity && reviewKey(record.identity) === reviewKey(identity) ? capaDisplayPlan(record) : null)
  const analysis = plan?.monitoring
  if (!analysis || String(analysis.code) !== String(request.report.code) || String(analysis.batch) !== String(request.report.batch))
    return linkedAnalysis(request)
  const cards = new Map((analysis.result?.cards ?? []).map((cause) => [cause.id, cause]))
  const causes = capaCauses({ plan })
  return {
    ...analysis,
    // 5 Whys는 현재 표시 자료가 아니라 해당 제출본에 연결된 분석에서 읽는다.
    causes: (linkedAnalysis(request)?.causes ?? []).filter(cause => causes.some(item => item.id === cause.id)),
    result: {
      ...analysis.result,
      cards: causes.map((cause) => ({
        ...cards.get(cause.id),
        id: cause.id,
        name: cause.title ?? cause.name,
        sub: cause.description ?? cards.get(cause.id)?.sub,
      })),
    },
  }
}

export function dashboardStages(request, capa = null) {
  return [
    { id: 'incident', label: '일탈 발생', state: request?.incident ? QA_STAGE.DONE : QA_STAGE.WAIT },
    { id: 'rca', label: 'RCA', state: request?.review?.status === QA_REVIEW.APPROVED ? QA_STAGE.DONE : request ? QA_STAGE.CURRENT : QA_STAGE.WAIT },
    { id: 'capa', label: 'CAPA', state: request?.review?.status === QA_REVIEW.APPROVED && capa ? QA_STAGE.CURRENT : QA_STAGE.WAIT },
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
    query: {
      code: String(report.code),
      batch: String(report.batch),
      submission: context.submission,
      cause: context.cause,
      analysis: context.analysis,
      ...capaContext(context),
      ...(context.submission ? { capaRcaDoc: report.docNo } : {}),
    },
  }
}

const CAPA_RETURN_PATHS = ['/qa/monitoring', '/qa/monitoring/history']
const CAPA_RETURN_KEYS = ['code', 'batch', 'submission', 'cause', 'analysis', 'month', ...CAPA_CONTEXT_KEYS]
const returnQuery = (query = {}) => Object.fromEntries(CAPA_RETURN_KEYS.filter((key) => typeof query?.[key] === 'string').map((key) => [key, query[key]]))

export function capaDetailTarget(request, route) {
  const identity = capaIdentity(request)
  return {
    path: capaPath(identity),
    query: { ...route.query },
    ...(CAPA_RETURN_PATHS.includes(route.path)
      ? { state: { qaCapaReturn: { path: route.path, query: returnQuery(route.query), identity } } }
      : {}),
  }
}

export function capaBackLink(request, query = {}, state = {}) {
  const origin = state?.qaCapaReturn
  if (!request || !CAPA_RETURN_PATHS.includes(origin?.path) || reviewKey(origin.identity ?? {}) !== reviewKey(capaIdentity(request)))
    return { label: CAPA_MENU_LABEL, to: request ? monitoringTarget(request.report, { ...query, submission: request.id }) : '/qa/monitoring' }
  const identity = capaIdentity(request)
  return {
    label: '수율 대시보드',
    to: {
      path: origin.path,
      query: { ...withoutCapaContext(returnQuery(origin.query)), ...capaContext(query), code: String(identity.code), batch: String(identity.batch), submission: identity.submission, capaRcaDoc: identity.docNo },
      state: { qaCapaFocus: identity },
    },
  }
}

export function capaEvaluationBackLink(identity, query = {}, state = {}) {
  const request = { report: identity, id: identity.submission }
  const back = capaBackLink(request, query, state)
  return { label: '수율 대시보드', to: { ...back.to, state: { ...back.to.state, qaCapaFocus: capaIdentity(request) } } }
}

export async function reviewAndReturn(actions, status, target, navigate) {
  if (!actions || !(await actions.perform(status))) return false
  const focus =
    status === QA_REVIEW.APPROVED
      ? { code: target.query.code, batch: target.query.batch, docNo: target.query.capaRcaDoc, submission: target.query.submission }
      : null
  await navigate(focus ? { ...target, state: { ...target.state, qaCapaFocus: focus } } : target)
  return true
}
