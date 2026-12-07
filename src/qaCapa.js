import { QA_REVIEW, reviewKey } from './reviews'

export const CAPA_STATE = { STARTING: 'starting', RUNNING: 'running', READY: 'ready', ACTIVE: 'active', FAILED: 'failed', EMPTY: 'empty' }
export const CAPA_STORAGE_KEY = 'yield-qa-capa'
export const CAPA_ACTION = { RETRY: 'retry', REANALYZE: 'reanalyze', APPROVE: 'approve' }
export const CAPA_MENU_LABEL = 'CAPA 관리'
export const QA_FOCUS_STAGE = { INCIDENT: 'incident', RCA: 'rca', CAPA: 'capa', COMPLETE: 'complete' }
export const CAPA_CONTEXT_KEYS = ['capaCause', 'capaRoot', 'capaDoc', 'capaPreview', 'capaDocSection', 'capaSimilar', 'capaSimilarShut', 'capaRcaDoc']
export const capaContext = (query) => Object.fromEntries(CAPA_CONTEXT_KEYS.filter((key) => typeof query[key] === 'string').map((key) => [key, query[key]]))
export const withoutCapaContext = (query) => Object.fromEntries(Object.entries(query).filter(([key]) => !CAPA_CONTEXT_KEYS.includes(key)))
export const capaIdentity = (request) => ({ code: request.report.code, batch: request.report.batch, docNo: request.report.docNo, submission: request.id })
export const capaPath = (identity) =>
  `/qa/capa/${identity.code}/${identity.batch}/${encodeURIComponent(identity.docNo)}/${encodeURIComponent(identity.submission)}`
const copy = (value) => JSON.parse(JSON.stringify(value))

export function capaFocusMatches(state, identity, stage = QA_FOCUS_STAGE.CAPA, scope = null) {
  if (!state?.qaCapaFocus || reviewKey(state.qaCapaFocus) !== reviewKey(identity) || (state.qaCapaFocusStage ?? QA_FOCUS_STAGE.CAPA) !== stage) return false
  return [QA_FOCUS_STAGE.CAPA, QA_FOCUS_STAGE.INCIDENT, QA_FOCUS_STAGE.RCA].includes(stage) || !!scope && state.qaCapaFocusReport?.key === scope.key && state.qaCapaFocusReport?.revision === scope.revision
}
export function hasPendingCapaFocus(state, identity) {
  return capaFocusMatches(state, identity, state?.qaCapaFocusStage, state?.qaCapaFocusReport)
}
export function consumeCapaFocus(history, identity, stage, scope) {
  if (!capaFocusMatches(history.state, identity, stage, scope)) return false
  const state = { ...history.state, qaCapaFocus: null }
  delete state.qaCapaFocusStage
  delete state.qaCapaFocusReport
  history.replaceState(state, '')
  return true
}

function approved(request) {
  if (!request || request.review?.status !== QA_REVIEW.APPROVED) throw new Error('같은 제출 건의 RCA 승인 후에 검토할 수 있습니다')
  const identity = capaIdentity(request)
  if (Object.values(identity).some((part) => part == null || !String(part))) throw new Error('CAPA 사건 정보를 확인해 주세요')
  return identity
}

// mock 실행의 완료 시각과 결과를 함께 보관한다. 조회는 실행을 만들거나 저장하지 않는다.
export function createCapaStore(storage, now = Date.now, newId = () => crypto.randomUUID()) {
  function read() {
    const records = JSON.parse(storage.getItem(CAPA_STORAGE_KEY) || '{}')
    if (
      !records ||
      Array.isArray(records) ||
      typeof records !== 'object' ||
      !Object.entries(records).every(
        ([key, r]) =>
          r?.identity &&
          key === reviewKey(r.identity) &&
          typeof r.runId === 'string' &&
          Number.isInteger(r.attempt) &&
          Object.values(CAPA_STATE).includes(r.status),
      )
    )
      throw new Error('CAPA 저장 자료를 읽지 못했습니다')
    return records
  }
  function write(identity, record) {
    storage.setItem(CAPA_STORAGE_KEY, JSON.stringify({ ...read(), [reviewKey(identity)]: record }))
    return project(record)
  }
  function project(record) {
    if (!record) return null
    const ready = record.status === CAPA_STATE.RUNNING && now() >= record.readyAt
    const completed = ready || [CAPA_STATE.READY, CAPA_STATE.ACTIVE].includes(record.status)
    const interrupted = record.status === CAPA_STATE.STARTING && now() - record.startedAt > 15000
    return copy({
      ...record,
      status: interrupted ? CAPA_STATE.FAILED : ready ? CAPA_STATE.READY : record.status,
      error: interrupted ? 'CAPA 시작 응답을 확인하지 못했습니다. 같은 요청을 다시 시도해 주세요' : record.error,
      progress: completed ? 1 : Math.min(0.95, Math.max(0, (now() - record.startedAt) / (record.readyAt - record.startedAt || 1))),
    })
  }
  const get = (identity) => project(read()[reviewKey(identity)])
  function reserve(request, expectedRun) {
    const identity = approved(request),
      before = get(identity)
    if (expectedRun) {
      if (before?.runId !== expectedRun || before.status !== CAPA_STATE.READY) throw new Error('계획이 변경됐거나 처리 중입니다. 최신 분석을 확인해 주세요')
    } else if (before && ![CAPA_STATE.FAILED, CAPA_STATE.EMPTY].includes(before.status)) return { record: before, existing: true }
    const retry = before && !expectedRun
    const record = {
      identity,
      runId: retry ? before.runId : newId(),
      attempt: (before?.attempt ?? 0) + 1,
      status: CAPA_STATE.STARTING,
      operation: expectedRun ? 'reanalyze' : (before?.operation ?? 'start'),
      source: { report: copy(request.report), analysis: copy(request.analysis ?? null), review: copy(request.review) },
      history: [...(before?.history ?? []), ...(expectedRun ? [{ runId: before.runId, plan: before.plan, decision: 'reanalyze', at: now() }] : [])],
      startedAt: now(),
      readyAt: null,
      plan: null,
      error: '',
      previous: before ? { runId: before.runId, status: before.status, plan: before.plan } : null,
    }
    return { record: write(identity, record), existing: false }
  }
  function finish(record, plan, duration) {
    const current = get(record.identity)
    if (current?.runId !== record.runId || current.attempt !== record.attempt || current.status !== CAPA_STATE.STARTING) return current
    return write(record.identity, {
      ...current,
      plan: copy(plan),
      status: plan ? CAPA_STATE.RUNNING : CAPA_STATE.EMPTY,
      startedAt: now(),
      readyAt: now() + duration,
    })
  }
  function fail(record, error) {
    const current = get(record.identity)
    if (current?.runId !== record.runId || current.attempt !== record.attempt || current.status !== CAPA_STATE.STARTING) return current
    return write(record.identity, { ...current, status: CAPA_STATE.FAILED, error: error.message || 'CAPA 분석 요청에 실패했습니다' })
  }
  function activate(request, expectedRun, mockResult = null) {
    const identity = approved(request),
      current = get(identity)
    if (current?.runId !== expectedRun || current?.status !== CAPA_STATE.READY || !current.plan) throw new Error('최신 검토 대기 계획만 승인할 수 있습니다')
    const at = now()
    return write(identity, { ...current, status: CAPA_STATE.ACTIVE, decision: { status: 'approved', at },
      ...(mockResult ? { mockResultDelivery: { dueAt: at + mockResult.delayMs, result: copy(mockResult.result) } } : {}),
    })
  }
  return { get, reserve, finish, fail, activate, reset: () => storage.removeItem(CAPA_STORAGE_KEY) }
}

export async function requestCapaAnalysis(request, expectedRun, store, load, duration) {
  const { record, existing } = store.reserve(request, expectedRun)
  if (existing) return record
  try {
    return store.finish(record, await load(request), duration)
  } catch (error) {
    store.fail(record, error)
    throw error
  }
}

// RCA 승인 저장이 끝난 명시적 처리에서만 호출한다. 시작 실패로 RCA 승인을 되돌리지 않는다.
export async function reviewWithCapa(identity, comment, status, decide, start) {
  const result = await decide(identity, comment, status)
  if (result.status !== QA_REVIEW.APPROVED) return result
  try {
    await start(identity)
    return result
  } catch (error) {
    return { ...result, capaStartError: error.message || 'CAPA 분석 시작에 실패했습니다' }
  }
}

// 대시보드 반려/승인과 상세 다시 분석/조치 시작이 같은 요청과 실행 식별 검증을 쓴다.
export function performCapaAction(api, identity, record, action) {
  if (action === CAPA_ACTION.RETRY) return api.startQaCapa(identity)
  if (!record || record.status !== CAPA_STATE.READY) throw new Error('최신 분석 완료 후 검토해 주세요')
  if (action === CAPA_ACTION.REANALYZE) return api.reanalyzeQaCapa(identity, record.runId)
  if (action === CAPA_ACTION.APPROVE) return api.approveQaCapa(identity, record.runId)
  throw new Error('CAPA 검토 동작을 확인해 주세요')
}
