import { QA_REVIEW, reviewKey } from './reviews'
import { capaContext, withoutCapaContext, capaIdentity, capaPath, CAPA_CONTEXT_KEYS, CAPA_MENU_LABEL, QA_FOCUS_STAGE, capaFocusMatches } from './qaCapa'
import { capaCauses, capaDisplayPlan } from './qaCapaView'
import { qaReportProgress, completionFocusScope, completionReportKey, canWriteCompletionReport, COMPLETION_REPORT_STATE } from './qaCompletionReport'
import { reportEntryState } from './qaReportNavigation'

export const QA_STAGE = { DONE: 'done', CURRENT: 'current', WAIT: 'wait' }
export const sameCapaCase = (request, record) => !!request && !!record?.identity && reviewKey(record.identity) === reviewKey(capaIdentity(request))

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
  const approved = request?.review?.status === QA_REVIEW.APPROVED
  const sameCase = sameCapaCase(request, capa)
  const progress = qaReportProgress(approved && sameCase ? capa : null)
  return [
    { id: 'incident', label: '일탈 발생', state: request?.incident ? QA_STAGE.DONE : QA_STAGE.WAIT },
    { id: 'rca', label: 'RCA', state: approved ? QA_STAGE.DONE : request ? QA_STAGE.CURRENT : QA_STAGE.WAIT },
    { id: 'capa', label: 'CAPA', state: approved && sameCase ? (progress.capaCompleted ? QA_STAGE.DONE : QA_STAGE.CURRENT) : QA_STAGE.WAIT },
    { id: 'complete', label: '일탈 완료', state: progress.capaCompleted ? (progress.completed ? QA_STAGE.DONE : QA_STAGE.CURRENT) : QA_STAGE.WAIT },
  ]
}
export const rcaReportPrimary = (request, record) => dashboardStages(request, record).find(stage => stage.id === 'rca').state !== QA_STAGE.DONE
export function dashboardFocusTarget(state, request, record) {
  if (!request) return null
  const stage = state?.qaCapaFocusStage ?? QA_FOCUS_STAGE.CAPA
  const progress = qaReportProgress(record)
  if (stage === QA_FOCUS_STAGE.COMPLETE && (!sameCapaCase(request, record) || !progress.writable)) return null
  const scope = stage === QA_FOCUS_STAGE.COMPLETE ? completionFocusScope(progress.completionReport ?? { key: completionReportKey(progress.capaReport), revision: 0 }) : null
  return capaFocusMatches(state, capaIdentity(request), stage, scope)
    ? { stage, scope, selector: ({ incident: '#qa-incident-stage', rca: '#qa-rca-analysis', complete: '#qa-deviation-complete' })[stage] ?? '#qa-capa-analysis' } : null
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
const CAPA_RETURN_KEYS = ['code', 'batch', 'submission', 'cause', 'analysis', 'month', 'from', 'to', 'span', ...CAPA_CONTEXT_KEYS]
const returnQuery = (query = {}) => Object.fromEntries(CAPA_RETURN_KEYS.filter((key) => typeof query?.[key] === 'string').map((key) => [key, query[key]]))

export function capaDetailTarget(request, route, state = {}) {
  const identity = capaIdentity(request)
  const navigation = { ...(CAPA_RETURN_PATHS.includes(route.path) ? { qaCapaReturn: { path: route.path, query: returnQuery(route.query), identity } } : {}), ...reportEntryState(identity, route, state) }
  return {
    path: capaPath(identity),
    query: { ...route.query },
    ...(Object.keys(navigation).length ? { state: navigation } : {}),
  }
}

export function capaBackLink(request, query = {}, state = {}) {
  const origin = state?.qaReportOrigin ?? state?.qaCapaReturn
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
export function completionReportBackLink(saved, query = {}, state = {}) {
  if (saved?.status !== COMPLETION_REPORT_STATE.COMPLETED || !canWriteCompletionReport(saved.source)) throw new Error('작성 완료된 완료 보고서를 확인해 주세요')
  const back = capaEvaluationBackLink(saved.source.source.identity, query, state)
  return { ...back, to: { ...back.to, state: { ...back.to.state, qaCapaFocusStage: QA_FOCUS_STAGE.COMPLETE, qaCapaFocusReport: completionFocusScope(saved) } } }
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
