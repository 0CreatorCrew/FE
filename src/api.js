import { mockCapaListRow, readServerCapaList, uniqueCapaRows } from './qaCapaList'
import { restartRcaAnalysis, createRcaReadApi } from './rcaReadApi'
import { createRcaReportApi } from './rcaReportApi'
import { REAL_RCA_REPORT } from './rcaReportConfig'
import { REAL_RCA_READ } from './rcaReadContract'
import { streamRcaProgress } from './rcaProgressApi'
import { readIncidentPage, readIncidentSummary, readProductsPage, reportProductCatalog } from './incidentReports'
import { incidentRequestQuery } from './incidentQuery'
import { RCA_REVISION_STATUS } from './status'
import { createRcaRevisionApi } from './rcaRevisionApi'
import { createRevisionStore, revisionIdentity, revisionTarget, revisionStatus } from './rcaRevision'
import { businessStorage, createBusinessStorage } from './businessStorage'
import { createEvaluationInputStore } from './capaEvaluationInput'
import { extendCapaReportDraft } from './qaCapaReportForm'
// 화면이 자료를 받는 유일한 곳. 화면은 이 파일의 함수만 부르고, 자료 파일(src/data)이나 fetch를 직접 쓰지 않는다.
// VITE_API_REAL은 지원하는 함수만 real로 선택한다. 별도 전용 모드의 활성화 조건은 아래에서 유지한다.
//   VITE_API_REAL=monitoring,yieldHistory   실제 수율 조회를 선택한다
//   VITE_API_REAL=all   구형 함수는 호출 시 미지원 오류이며 별도 전용 모드를 자동으로 켜지 않는다
// 가짜 응답도 서버처럼 늦게 오고, 서버가 줄 모양 그대로 준다. 화면은 둘을 구분하지 못한다.
import { ref } from 'vue'
import { capaQueryApi } from './capaQueryApi'
import { capaFinalReportApi } from './capaFinalReportApi'
import { http, ApiError } from './http'
import { REAL_AUTH } from './authConfig'
import { flow } from './flow'
import { agent } from './agent'
import { createSubmissionStore, saveAndMarkSent, submissionPath, mergeSubmissions, findSubmission } from './submissions'
import { newRequestId } from './http'
import { drafts } from './drafts'
import { createReviewStore, QA_REVIEW } from './reviews'
import { createQaNoticeStore, qaNoticeItems, capaResultNoticeItems } from './qaNotices'
import { CAPA_STATE, createCapaStore, requestCapaAnalysis, reviewWithCapa } from './qaCapa'
import { createCapaEvaluationStore, EVALUATION_STATE, EVALUATION_DECISION, capaEvaluations } from './qaCapaEvaluation'
import { createCapaReportStore, CAPA_REPORT_STATE, canWriteCapaReport, capaReportSource, capaReportKey, capaReports } from './qaCapaReport'
import { createReportStartStore, REPORT_START_KIND } from './reportStarts'
import { reportListChanges } from './reportListChanges'
import { qaReportGroups } from './qaReports'
import { createCompletionReportStore, canWriteCompletionReport, completionReportKey, completionReports, COMPLETION_REPORT_STATE } from './qaCompletionReport'
import { createReportDraftSourceStore, editorReportBody } from './reportDraftSource'
import { ROLE, role } from './role'
import { createIncidentReportStore, incidentBody, isIncidentRow, receiveIncidentStatus } from './incidentReport'
import { reportFieldPolicy, policyRowReview, canEditReportField, applyPolicyEdits } from './reportFieldPolicy'
import { createReportFieldReviewStore, processReportReviewKey, reportReviewScope, confirmReportRow, editReportRow, reportEditsMatch } from './reportReview'
import { monitoringWithCapaResult } from './qaMonitoring'
import { pickHistory } from './yieldHistory'
import { yieldBatchCardApi } from './yieldBatchCard'
import { yieldDashboardApi } from './yieldDashboardApi'
import { REAL_YIELD } from './yieldConfig'
import { withDemoBatchCard, withDemoCampaign, withDemoHistory } from './demoCampaign'
import { REAL_INCIDENT_REPORT } from './incidentReportConfig'
import { createIncidentReportApi } from './incidentReportApi'
import { readNotificationPage, readNotificationCount, readNotificationReceipt, requireNotificationId, readNotificationBatch, readNotificationEvent, requireNotificationCursor } from './notificationData'
import { REAL_NOTIFICATIONS } from './notificationConfig'
import { notificationStream, reportEventsStream } from './sse'
import { readReportSignal } from './reportEvents'
import { REAL_REPORT_EVENTS } from './reportQueryConfig'
import { NotificationStreamError } from './notificationFrames'

const SERVER_ROLES = { '공정 엔지니어': ROLE.PROCESS, '품질 담당자': ROLE.QUALITY }
const nullableText = (value) => value === null || value === undefined || typeof value === 'string'
export function readUser(profile) {
  const mapped = Object.hasOwn(SERVER_ROLES, profile?.role) ? SERVER_ROLES[profile.role] : null
  if (!mapped) throw new Error('지원하지 않는 사용자 역할입니다. 관리자에게 문의해 주세요.')
  if (!Number.isInteger(profile.person_id) || typeof profile.login_id !== 'string' || !profile.login_id ||
      !nullableText(profile.person_name) || !nullableText(profile.department)) {
    throw new Error('내 정보 응답을 확인하지 못했습니다. 다시 시도해 주세요.')
  }
  return { personId: profile.person_id, loginId: profile.login_id, name: profile.person_name ?? null,
    role: mapped, department: profile.department ?? null }
}

const submissions = () => createSubmissionStore(businessStorage)
const reviews = () => createReviewStore(businessStorage)
const localReportReviewVersions = new Map()
const incidentStore = () => createIncidentReportStore(businessStorage)
const reportSources = () => createReportDraftSourceStore(businessStorage)
const qaRequests = async (includeHistory = false) => {
  const [{ qaSubmissions, legacyQaSubmissions }, { planForRequest }] = await Promise.all([import('./data/qaSubmissions'), import('./data/qaCapa')])
  const savedSubmissions = submissions().list()
  let initial = mergeSubmissions(qaSubmissions, savedSubmissions)
  if (includeHistory) {
    const history = submissions().history()
    for (const item of history) if (!findSubmission(initial, { ...item.report, submission: item.id })) initial.push(item)
  }
  // 현재 mock 표시 자료와 전송 당시 본문·분석을 분리한다. 기존 저장소에는 쓰지 않는다.
  return initial.map((s) => {
    const identity = { ...s.report, submission: s.id }, saved = reviews().get(identity, null)
    // 같은 초기 ID에 남아 있는 과거 승인을 새 본문에 적용하지 않는다.
    const source = s.source === 'initial-mock' ? saved?.source ?? capaStore().get(identity)?.source : null
    const request = source ? { ...s, report: source.report, analysis: source.analysis ?? null, incident: source.incident ?? (source.report.pdfProfile ? s.incident : findSubmission(legacyQaSubmissions, identity)?.incident ?? s.incident) }
      : s.source === 'initial-mock' && saved ? findSubmission(legacyQaSubmissions, identity) ?? s : s
    return { ...request, review: saved ?? s.review ?? { comment: '', status: QA_REVIEW.PENDING }, referencePlan: structuredClone(planForRequest(request)) }
  })
}
const initialReviewSource = (request) => request.source === 'initial-mock' ? { report: request.report, analysis: request.analysis ?? null, ...(request.report.pdfProfile ? { incident: request.incident } : {}) } : undefined
async function requireSubmission(identity) {
  const request = findSubmission(await qaRequests(true), identity)
  if (!request) throw new Error('보관된 제출본이 없습니다')
  return request
}
const capaStore = () => createCapaStore(businessStorage)
const evaluations = () => createCapaEvaluationStore(businessStorage)
const capaReportStore = () => createCapaReportStore(businessStorage)
const completionReportStore = () => createCompletionReportStore(businessStorage)
const reportStarts = () => createReportStartStore(businessStorage)
async function beginCurrentReport(kind, loadDraft, readSaved) {
  if (readSaved()?.revision > 0) return null
  const draft = await loadDraft()
  if (readSaved()?.revision > 0) return null
  return reportStarts().begin(kind, draft)
}
async function currentCompletionReportDraft(identity, runId, resultId, evaluationRevision, capaRevision, optional = false) {
  const source = capaReportStore().find(identity, runId, resultId, evaluationRevision)
  if (!canWriteCompletionReport(source) || String(source.revision) !== String(capaRevision)) {
    if (optional) return null
    throw new Error('같은 사건의 작성 완료된 CAPA 보고서와 버전을 확인해 주세요')
  }
  const active = await currentCapaReportDraft(identity, runId, resultId, evaluationRevision, true)
  if (!active || JSON.stringify(active.source) !== JSON.stringify(source.source)) {
    if (optional) return null
    throw new Error('현재 실행에 연결된 CAPA 보고서를 확인해 주세요')
  }
  const { completionReportDraft } = await import('./data/qaCompletionReport')
  return { key: completionReportKey(source), source, report: completionReportDraft(source), status: COMPLETION_REPORT_STATE.DRAFT, revision: 0 }
}
async function currentCapaReportDraft(identity, runId, resultId, evaluationRevision, optional = false) {
  const request = findSubmission(await qaRequests(), identity), record = request ? await readQaCapa(request) : null
  if (!canWriteCapaReport(record) || record.runId !== runId || record.actionResult.id !== resultId || String(record.evaluation.revision) !== String(evaluationRevision)) {
    if (optional) return null
    throw new Error('보고서에 연결된 완료 평가와 실행 결과를 확인해 주세요')
  }
  const source = capaReportSource(record, request.incident)
  const { capaReportDraft, legacyCapaReportDraft } = await import('./data/qaCapaReport')
  return { key: capaReportKey(source), source, report: capaReportDraft(source), previousReport: legacyCapaReportDraft(source), status: CAPA_REPORT_STATE.DRAFT, revision: 0 }
}
async function requireEvaluationResult(identity, runId, resultId) {
  const record = await readQaCapa(await requireSubmission(identity))
  if (!record?.actionResult || record.runId !== runId || record.actionResult.id !== resultId) throw new Error('평가에 연결된 조치 결과를 확인해 주세요')
  return record
}
async function readQaCapa(request) {
  if (request.review.status !== QA_REVIEW.APPROVED) return null
  const { receivedCapaResult } = await import('./data/qaCapaResults')
  const identity = { ...request.report, submission: request.id }
  const record = await capaReference(request, capaStore().get(identity))
  if (!record) return null
  const result = { ...record, actionResult: receivedCapaResult(record) }
  if (!result.actionResult) return result
  const evaluated = { ...result, evaluation: capaEvaluations.receive(result, evaluations().get(result)) }
  try {
    const report = capaReportStore().get(evaluated)
    const saved = report ? capaReports.receive(report) : null
    try {
      const completion = canWriteCompletionReport(saved) ? completionReportStore().get(saved) : null
      return { ...evaluated, capaReport: saved, completionReport: completion ? completionReports.receive(completion) : null }
    } catch (error) { return { ...evaluated, capaReport: saved, completionReportError: error.message } }
  } catch (error) { return { ...evaluated, capaReportError: error.message } }
}
async function requestQaCapa(identity, expectedRun) {
  const request = await requireSubmission(identity), module = await import('./data/qaCapa')
  const existing = await readQaCapa(request)
  if (existing?.status === CAPA_STATE.ACTIVE) {
    if (expectedRun) throw new Error('조치 중인 계획은 다시 분석할 수 없습니다')
    return existing
  }
  const record = await requestCapaAnalysis(request, expectedRun, capaStore(), async (r) => {
    await wait(null, 400)
    return module.planForRequest(r)
  }, module.CAPA_MOCK_DURATION)
  return capaReference(request, record)
}
async function capaReference(request, record) {
  if (!record?.plan) return record
  const { planForRequest, capaPlanMatches } = await import('./data/qaCapa')
  // 과거 실행도 당시 제출 본문·분석으로 검증한다. 현재 mock으로 저장 계획을 소급 대체하지 않는다.
  return capaPlanMatches(record.source, record.plan) && planForRequest(request)
    ? { ...record, referencePlan: undefined }
    : { ...record, status: CAPA_STATE.EMPTY, plan: null, referencePlan: undefined }
}
async function processRcaScenario(batch) {
  const [reports, analyses, cases, scenario] = await Promise.all([load.reports(), load.rca(), load.batchCase(), import('./data/qaCapa')])
  return scenario.processRcaScenario(reports.rcaReport[batch], analyses.rca[batch], cases.batchCase[batch])
}
// QA 저장소 오류로 기존 공정 보고서 조회까지 막지 않는다. QA 화면에서는 원래 오류를 보여 준다.
function optionalSubmissions() {
  try {
    return submissions().list()
  } catch {
    return []
  }
}

async function processRcaWorkflow(batch) {
  let request
  try { request = (await qaRequests()).find(item => String(item.report.batch) === String(batch)) }
  catch { return null }
  if (!request) return null
  const needsRevision = request.review.status === QA_REVIEW.CHANGES
  const record = needsRevision ? createRevisionStore(businessStorage).get(revisionIdentity(request)) : null
  return { request, status: needsRevision ? record ? revisionStatus(record) : RCA_REVISION_STATUS.NEEDED
    : request.parentSubmission && request.review.status === QA_REVIEW.PENDING ? RCA_REVISION_STATUS.REVIEW : null,
    to: needsRevision ? revisionTarget(revisionIdentity(request)) : { path: `/reports/${batch}/rca` } }
}

const REAL = new Set(
  (import.meta.env.VITE_API_REAL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)
const revisionMockEnabled = !['all', 'rcaReport', 'submitRcaReport', 'qaSubmission', 'qaSubmissions', 'decideQaReview'].some(name => REAL.has(name))
const wait = (value, ms = 700) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))

const load = {
  monitoring: () => Promise.all([import('./data/yieldRuns.json'), import('./data/monitoring')]),
  sources: () => import('./data/sources'),
  rca: () => import('./data/rca'),
  reports: () => import('./data/reports'),
  notifications: () => import('./data/notifications'),
  rcaRuns: () => import('./data/rcaRuns'),
  batchCase: () => import('./data/batchCase'),
  chat: () => Promise.all([import('./chatData'), import('./data/chat')]),
}

// 없는 것(404)은 실패가 아니라 "자료 없음"이다. 화면은 null을 받는다.
const orNull = (promise) => promise.catch((e) => (e.status === 404 ? null : Promise.reject(e)))

// 구형 DTO·주소로 요청하거나 mock으로 대체하지 않고, 선택된 함수를 호출할 때만 실패한다.
const unsupportedLegacy = async () => {
  throw new Error('이 구형 기능의 실제 서버 연결은 지원하지 않습니다')
}

// 전용 사건·문서 API는 아래에서 각각의 설정에 따라 연결한다.
const real = {
  login: ({ username, password }) => http.post('/auth/login', { login_id: username, password }, { authentication: false, expectedStatus: 204 }),
  authStatus: (options) => http.get('/auth/status', undefined, { ...options, authentication: false, expectedStatus: 200 }),
  currentUser: (options) => http.get('/users/me', undefined, { ...options, expectedStatus: 200 }).then(readUser),
  logout: () => http.post('/auth/logout', undefined, { authentication: false, expectedStatus: 204 }),
  monitoring: yieldDashboardApi.active,
  // 타정 완료일 범위에 걸친 연속 생산의 완료 배치를 전부 받는다.
  yieldHistory: yieldDashboardApi.history,
  notifications: unsupportedLegacy,
  batchCase: unsupportedLegacy,
  rca: unsupportedLegacy,
  rcaSources: unsupportedLegacy,
  rcaRuns: unsupportedLegacy,
  reportList: unsupportedLegacy,
  incidentReport: (batch) => orNull(http.get(`/batches/${batch}/incident-report`)),
  rcaReport: unsupportedLegacy,
  ask: unsupportedLegacy,
}

// 수율 대시보드와 과거 이력의 가짜 응답이 같이 쓰는 자료
async function monitoringData(context = null) {
  const [{ default: products }, m] = await load.monitoring()
  const base = { activeDeviations: m.activeDeviations, products }
  const request = context?.identity ? findSubmission(await qaRequests(), context.identity) : null
  const record = request ? await readQaCapa(request) : null
  return monitoringWithCapaResult(base, context, record)
}

const mock = {
  login: async (credentials) => {
    const { mockLogin } = await import('./data/login')
    return wait(mockLogin(credentials), 400)
  },
  monitoring: async (context = null) => wait(await monitoringData(context)),
  yieldHistory: async ({ code, from, to, context = null } = {}) => wait(pickHistory((await monitoringData(context)).products, { code, from, to }), 400),
  notifications: async () => wait([...(revisionMockEnabled ? await mock.rcaRevisionNotices() : []), ...(await load.notifications()).notifications], 500),
  batchCase: async (batch) => {
    const body = (await processRcaScenario(batch))?.batchCase ?? (await load.batchCase()).batchCase[batch]
    const report = (await load.reports()).incidentReport[batch]
    const saved = report ? incidentStore().get(report) : null
    if (report) receiveIncidentStatus({ ...report, incidentRevision: saved?.revision ?? 0, incidentApproved: saved?.approved ?? flow.confirmed })
    const workflow = await processRcaWorkflow(batch)
    return wait(body ? { ...body, rcaWorkflow: workflow ? { status: workflow.status, approved: workflow.request.review?.status === 'approved', to: workflow.to, analysis: workflow.request.analysis ?? null } : null, incidentIdentity: report ? { code: report.code, batch: report.batch, docNo: report.docNo } : null } : null, 450)
  },
  rca: async (batch) => wait((await processRcaScenario(batch))?.analysis ?? (await load.rca()).rca[batch] ?? null),
  rcaSources: async (batch) => wait((await load.sources()).sources[batch] ?? null),
  rcaRuns: async () => wait((await load.rcaRuns()).rcaRuns, 500),
  // 승인하고 분석이 끝나면 서버의 목록도 바뀐다. 가짜 응답은 그 변화를 흐름 상태로 흉내 낸다
  reportList: async () => {
    const m = await load.reports()
    const sent = optionalSubmissions()
    const rows = m.liveReportRows(flow).map((r) => {
      const saved = sent.find((s) => s.report.docNo === r.id && s.report.code === r.code && s.report.batch === r.batch)
      return saved ? { ...r, qaTo: submissionPath(saved) } : r
    })
    const batches = [...new Set(rows.map(row => row.batch))]
    const workflows = await Promise.all(batches.map(processRcaWorkflow))
    for (const workflow of workflows.filter(item => item?.status)) {
      const request = workflow.request, existing = rows.find(r => r.id === request.report.docNo)
      const row = { ...existing, id: request.report.docNo, type: request.report.type, code: request.report.code, batch: request.report.batch,
        active: true, kind: 'RCA', kindLabel: 'RCA 보고서', owner: request.review.status === QA_REVIEW.CHANGES ? '공정 엔지니어' : '품질 담당자',
        status: workflow.status, to: workflow.to }
      if (existing) Object.assign(existing, row)
      else rows.push(row)
    }
    return wait({ ...m.reportList, rows })
  },
  beginReportFieldReview: async batch => {
    const report = (await load.reports()).rcaReport[batch]
    if (!report) return
    const key = processReportReviewKey(report), version = newRequestId()
    localReportReviewVersions.set(key, version)
    return createReportFieldReviewStore(businessStorage).beginVersion(key, version)
  },
  reportFieldReviews: async scope => createReportFieldReviewStore(businessStorage).get(scope),
  invalidateReportField: async (scope, key) => createReportFieldReviewStore(businessStorage).invalidate(scope, key),
  confirmReportField: async (scope, key, value) => createReportFieldReviewStore(businessStorage).confirm(scope, key, value),
  rememberReportSource: async report => {
    const reports = await load.reports()
    if (Object.values(reports.incidentReport).some(item => item.docNo === report.docNo)) throw new Error('발생 보고서는 전용 저장 기능을 사용해 주세요')
    return reportSources().remember(editorReportBody(report))
  },
  saveProcessReportField: async (batch, section, key, value, expectedScope) => {
    if (flow.sent) throw new Error('제출한 RCA 보고서는 읽기 전용입니다')
    const base = await mock.rcaReport(batch), scope = reportReviewScope(base, 'rca', ROLE.PROCESS)
    if (flow.sent || expectedScope && expectedScope !== scope) throw new Error('보고서 실행 또는 검토 버전이 변경됐습니다')
    const current = editorReportBody(base), policy = reportFieldPolicy(current, ROLE.PROCESS, 'rca')
    const row = current.sections.find(s => s.no === section)?.rows.find(r => r.k === key)
    if (!row) throw new Error('보고서 항목을 확인해 주세요')
    const saved = drafts.get(base.docNo, key)
    if (saved !== undefined) editReportRow(row, saved, true)
    const proof = createReportFieldReviewStore(businessStorage).get(scope)[JSON.stringify([section, key])]
    if (proof?.value === row.v) confirmReportRow(row, scope)
    if (!canEditReportField(ROLE.PROCESS, 'rca', flow.sent, policyRowReview(row, section, policy, scope))) throw new Error('잠긴 보고서 항목은 변경할 수 없습니다')
    reportSources().remember(base)
    drafts.set(base.docNo, key, value)
    return value
  },
  incidentReport: async batch => {
    const original = (await load.reports()).incidentReport[batch]
    if (!original) return wait(null)
    const record = incidentStore().get(original)
    if (record) return wait({ ...record.report, incidentRevision: record.revision, incidentApproved: record.approved })
    const saved = reportSources().get(original), approved = flow.confirmed
    const body = structuredClone(saved ?? (approved ? original : (await import('./data/reportPdf')).pdfIncidentReport(original)))
    if (!approved) for (const section of body.sections) for (const row of section.rows) {
      const value = drafts.get(body.docNo, row.k)
      if (isIncidentRow(section.no, row.k) && value !== undefined) editReportRow(row, value, true)
    }
    return wait({ ...body, incidentRevision: 0, incidentApproved: approved })
  },
  saveIncidentReport: async report => {
    const base = await mock.incidentReport(report.batch)
    if (!base || report.incidentRevision !== base.incidentRevision) throw new Error('발생 보고서 저장 버전이 변경됐습니다. 다시 불러와 주세요')
    return incidentStore().save(base, report, role.value)
  },
  approveIncidentReport: async report => {
    const base = await mock.incidentReport(report.batch)
    if (!base || report.incidentRevision !== base.incidentRevision) throw new Error('발생 보고서 저장 버전이 변경됐습니다. 다시 불러와 주세요')
    return incidentStore().save(base, report, role.value, true)
  },
  rcaReport: async (batch) => {
    const scenario = await processRcaScenario(batch)
    const saved = scenario && optionalSubmissions().find(item => String(item.report.batch) === String(batch) && item.report.docNo === scenario.report.docNo && item.report.code === scenario.report.code)
    if (saved) return wait({ ...saved.report, analysis: saved.analysis ?? null })
    if (scenario) {
      const key = processReportReviewKey(scenario.report)
      const original = reportSources().get(scenario.report) ?? (Object.keys(drafts.values).some(name => name.startsWith(scenario.report.docNo + '|')) ? scenario.legacyReport : scenario.report)
      return wait({ ...original, fieldReviewVersion: localReportReviewVersions.get(key) ?? createReportFieldReviewStore(businessStorage).version(key) })
    }
    const [reports, analyses, cases] = await Promise.all([load.reports(), load.rca(), load.batchCase()])
    const report = reports.rcaReport[batch], analysis = analyses.rca[batch], result = cases.batchCase[batch]?.result
    if (!report) return wait(null)
    // 이 mock 초안과 함께 제공된 분석을 묶는다. 전송할 때 최신 분석이나 초기 QA 제출본을 다시 찾지 않는다.
    const sameCase = analysis && String(analysis.code) === String(report.code) && String(analysis.batch) === String(report.batch)
    return wait({ ...report, analysis: sameCase && result ? { code: analysis.code, batch: analysis.batch, result, causes: analysis.causes } : null })
  },
  submitRcaReport: async (report) => {
    if (!flow.analysed) throw new Error('RCA 분석이 끝난 뒤에 보낼 수 있습니다')
    const m = await load.reports()
    const original = m.rcaReport[report.batch]
    if (!original || original.docNo !== report.docNo || original.code !== report.code) throw new Error('보고서 정보가 일치하지 않습니다')
    const base = editorReportBody(await mock.rcaReport(report.batch)), scope = reportReviewScope(base, 'rca', ROLE.PROCESS)
    const current = editorReportBody(base), proofs = createReportFieldReviewStore(businessStorage).get(scope)
    for (const s of current.sections) for (const row of s.rows) {
      const saved = drafts.get(current.docNo, row.k)
      if (saved !== undefined) editReportRow(row, saved, true)
      if (proofs[JSON.stringify([s.no, row.k])]?.value === row.v) confirmReportRow(row, scope)
    }
    for (const s of current.sections) for (const figure of s.figures ?? []) {
      const key = JSON.stringify([s.no, 'figure', figure.id]), proof = proofs[key]
      if (proof) current.fieldReviews = { ...current.fieldReviews, [key]: { scope, value: proof.value } }
    }
    const input = editorReportBody(report), accepted = applyPolicyEdits(current, input, { actor: ROLE.PROCESS, type: 'rca', scope })
    if (!reportEditsMatch(accepted, input)) throw new Error('보고서 구성과 잠긴 항목을 변경할 수 없습니다')
    const incident = incidentBody(await mock.incidentReport(report.batch))
    return submissions().save(accepted, incident, newRequestId())
  },
  qaNotifications: async () => {
    const [requests, events] = await Promise.all([qaRequests(), load.notifications()])
    const records = await Promise.all(requests.map(readQaCapa))
    const receipts = createQaNoticeStore(businessStorage).list()
    return wait([...capaResultNoticeItems(records, receipts, events.notifications), ...qaNoticeItems(requests, receipts, events.notifications)], records.some(record => record?.actionResult) ? 0 : 700)
  },
  saveQaNotice: async (identity, action) => {
    const request = await requireSubmission(identity)
    if (identity.runId || identity.resultId) {
      const record = await readQaCapa(request)
      if (!record?.actionResult || record.runId !== identity.runId || record.actionResult.id !== identity.resultId) throw new Error('해당 실행의 조치 결과가 없습니다')
    }
    return createQaNoticeStore(businessStorage).mark(identity, action)
  },
  qaCapaList: async () => {
    const requests = (await qaRequests()).filter(request => request.review.status === QA_REVIEW.APPROVED)
    return uniqueCapaRows(await Promise.all(requests.map(async request => mockCapaListRow(request, await readQaCapa(request)))))
  },
  qaSubmissions: async () => wait(await qaRequests()),
  qaReports: async () => {
    const requests = await qaRequests(), records = await Promise.all(requests.map(readQaCapa))
    return wait(qaReportGroups(requests, records, capaReportStore().list(), completionReportStore().list(), reportStarts().list()))
  },
  beginQaCompletionReport: (identity, runId, resultId, evaluationRevision, capaRevision) => beginCurrentReport(REPORT_START_KIND.COMPLETION,
    () => currentCompletionReportDraft(identity, runId, resultId, evaluationRevision, capaRevision),
    () => completionReportStore().find(identity, runId, resultId, evaluationRevision, capaRevision)),
  qaCompletionReport: async (identity, runId, resultId, evaluationRevision, capaRevision) => {
    const saved = completionReportStore().find(identity, runId, resultId, evaluationRevision, capaRevision)
    const current = saved?.status === COMPLETION_REPORT_STATE.COMPLETED ? null : await currentCompletionReportDraft(identity, runId, resultId, evaluationRevision, capaRevision, true)
    const draft = saved ?? current
    const readOnly = saved?.status === COMPLETION_REPORT_STATE.COMPLETED || !current || !!saved && JSON.stringify(saved.source) !== JSON.stringify(current.source)
    return wait(draft ? { ...completionReports.receive(draft), readOnly } : null, 250)
  },
  saveQaCompletionReport: async (identity, runId, resultId, evaluationRevision, capaRevision, form) => {
    await wait(null, 250)
    const draft = await currentCompletionReportDraft(identity, runId, resultId, evaluationRevision, capaRevision)
    return completionReports.receive(completionReportStore().save(draft, form))
  },
  completeQaCompletionReport: async (identity, runId, resultId, evaluationRevision, capaRevision, form) => {
    await wait(null, 250)
    const draft = await currentCompletionReportDraft(identity, runId, resultId, evaluationRevision, capaRevision)
    return completionReports.receive(completionReportStore().complete(draft, form))
  },
  beginQaCapaReport: (identity, runId, resultId, evaluationRevision) => beginCurrentReport(REPORT_START_KIND.CAPA,
    () => currentCapaReportDraft(identity, runId, resultId, evaluationRevision),
    () => capaReportStore().find(identity, runId, resultId, evaluationRevision)),
  qaCapaReport: async (identity, runId, resultId, evaluationRevision) => {
    const saved = capaReportStore().find(identity, runId, resultId, evaluationRevision)
    const current = saved?.status === CAPA_REPORT_STATE.COMPLETED ? null : await currentCapaReportDraft(identity, runId, resultId, evaluationRevision, true)
    const draft = saved ?? current
    const readOnly = saved?.status === CAPA_REPORT_STATE.COMPLETED || !current || !!saved && JSON.stringify(saved.source) !== JSON.stringify(current.source)
    if (!draft) return wait(null, 250)
    const received = capaReports.receive(draft)
    const result = { ...received }; delete result.previousReport
    if (!readOnly && received.status === CAPA_REPORT_STATE.DRAFT) {
      const { capaReportDraft, legacyCapaReportDraft } = await import('./data/qaCapaReport')
      result.report = extendCapaReportDraft(received.report, capaReportDraft(received.source), legacyCapaReportDraft(received.source))
    }
    return wait({ ...result, readOnly }, 250)
  },
  saveQaCapaReport: async (identity, runId, resultId, evaluationRevision, form) => {
    await wait(null, 250)
    const draft = await currentCapaReportDraft(identity, runId, resultId, evaluationRevision)
    return capaReports.receive(capaReportStore().save(draft, form))
  },
  completeQaCapaReport: async (identity, runId, resultId, evaluationRevision, form) => {
    await wait(null, 250)
    const draft = await currentCapaReportDraft(identity, runId, resultId, evaluationRevision)
    return capaReports.receive(capaReportStore().complete(draft, form))
  },
  qaSubmission: async (identity) => wait(findSubmission(await qaRequests(true), identity)),
  saveQaReviewComment: async (identity, comment) => {
    const request = await requireSubmission(identity)
    if (request.review.status !== QA_REVIEW.PENDING) throw new Error('이미 처리된 제출 건입니다. 새로고침해 결과를 확인해 주세요')
    return reviews().saveComment(identity, comment, initialReviewSource(request))
  },
  decideQaReview: async (identity, comment, status) => {
    const request = await requireSubmission(identity)
    if (request.review.status !== QA_REVIEW.PENDING) throw new Error('이미 처리된 제출 건입니다. 새로고침해 결과를 확인해 주세요')
    const latest = findSubmission(await qaRequests(), identity)
    if (!latest) throw new Error('최신 제출 건을 확인해 주세요')
    await wait(null, 300)
    return reviews().decide(identity, comment, status, initialReviewSource(request), Date.now())
  },
  qaBatchCase: async (code, batch) => {
    const [cases, reports] = await Promise.all([load.batchCase(), load.reports()])
    if (String(reports.rcaReport[batch]?.code) !== String(code)) return wait(null)
    const source = cases.batchCase[batch]
    return wait(source ? { glance: source.glance } : null)
  },
  resetQaSubmissions: () => {
    mock.resetRcaRevisions()
    reportStarts().reset()
    completionReportStore().reset()
    completionReports.reset()
    capaReportStore().reset()
    capaReports.reset()
    evaluations().reset()
    capaEvaluations.reset()
    capaStore().reset()
    createQaNoticeStore(businessStorage).reset()
    reviews().reset()
    submissions().reset()
  },
  qaCapa: async (identity) => {
    const request = await requireSubmission(identity)
    const record = await readQaCapa(request)
    return wait(record, record?.status === CAPA_STATE.ACTIVE ? 0 : 250)
  },
  qaCapaResult: async (identity, runId) => {
    const record = await readQaCapa(await requireSubmission(identity))
    return wait(record?.runId === runId && record.actionResult ? record : null, 250)
  },
  qaCapaEvaluation: async (identity, runId, resultId) => {
    const record = await requireEvaluationResult(identity, runId, resultId)
    const { capaEvaluationDraft } = await import('./data/qaCapaResults')
    return wait(evaluations().get(record) ?? { ...capaEvaluationDraft(record), status: EVALUATION_STATE.DRAFT, decision: EVALUATION_DECISION[0].value, opinionEdited: false, revision: 0 }, 0)
  },
  saveQaCapaEvaluation: async (identity, runId, resultId, form) => {
    await wait(null, 250)
    const record = await requireEvaluationResult(identity, runId, resultId)
    return capaEvaluations.receive(record, evaluations().save(record, form))
  },
  completeQaCapaEvaluation: async (identity, runId, resultId, form) => {
    await wait(null, 250)
    const record = await requireEvaluationResult(identity, runId, resultId)
    return capaEvaluations.receive(record, evaluations().complete(record, form))
  },
  generateQaCapaEvaluation: async (identity, runId, resultId) => {
    const record = await requireEvaluationResult(identity, runId, resultId)
    if (evaluations().get(record)?.status === EVALUATION_STATE.COMPLETED) throw new Error('이미 완료된 유효성 평가입니다')
    const { capaEvaluationDraft } = await import('./data/qaCapaResults')
    return wait(capaEvaluationDraft(record), 400)
  },
  startQaCapa: (identity) => requestQaCapa(identity),
  reanalyzeQaCapa: async (identity, expectedRun) => {
    if (typeof expectedRun !== 'string' || !expectedRun) throw new Error('다시 분석할 계획을 확인해 주세요')
    return requestQaCapa(identity, expectedRun)
  },
  approveQaCapa: async (identity, expectedRun) => {
    const request = await requireSubmission(identity)
    const before = await capaReference(request, capaStore().get(identity))
    if (before?.status === CAPA_STATE.EMPTY) throw new Error('해당 승인 원인에 연결된 CAPA 계획 자료가 없습니다')
    const { prepareCapaResult } = await import('./data/qaCapaResults')
    return capaReference(request, capaStore().activate(request, expectedRun, prepareCapaResult(before)))
  },
  // 답의 모양은 { text, sources, link, no_answer }. 배치 번호와 제품은 레크 자료에서, 그 밖은 Batch 851 이야기에서 찾는다
  ask: async (question) => {
    const [records, story] = await load.chat()
    return wait(records.lookup(question) ?? story.storyAnswer(question, { flow, agent }), 400)
  },
}

Object.assign(mock, createRcaRevisionApi({ storage: () => businessStorage, requests: qaRequests,
  readReport: batch => mock.rcaReport(batch), submissions, generate: async (request, report) => {
    const { mockRcaRevision } = await import('./data/rcaRevision')
    await wait(null, 700)
    return mockRcaRevision(request, report)
  } }))

const unavailable = async () => {
  throw new Error('이 기능의 실제 서버 연결은 준비되지 않았습니다')
}
export const api = Object.fromEntries(Object.keys(mock).map((name) => [name, REAL.has('all') || REAL.has(name) ? (real[name] ?? unavailable) : mock[name]]))
const rcaRead = createRcaReadApi()
api.restartRcaAnalysis = (...args) => REAL_RCA_READ ? restartRcaAnalysis(...args) : unavailable()
api.rcaResult = (...args) => REAL_RCA_READ ? rcaRead.result(...args) : unavailable()
api.rcaEvidence = (...args) => REAL_RCA_READ ? rcaRead.evidence(...args) : unavailable()
api.rcaEvents = (...args) => REAL_RCA_READ ? streamRcaProgress(...args) : unavailable()
// 서버 캠페인 아래에 합성 캠페인(880~887)을 하나 붙인다. 끄려면 VITE_DEMO_CAMPAIGN=off (demoCampaign.js)
if (REAL_YIELD) Object.assign(api, { yieldBatchCard: withDemoBatchCard(yieldBatchCardApi), yieldProducts: yieldDashboardApi.products, monitoring: withDemoCampaign(real.monitoring), yieldHistory: withDemoHistory(real.yieldHistory) })
// 배열을 쓰는 기존 화면과 분리한다. all이나 화면의 로그인 역할로 실제 알림을 켜지 않는다.
const notificationRequest = (request) => REAL_NOTIFICATIONS ? request() : unavailable()
api.notificationPage = (query = {}, options) => notificationRequest(async () => readNotificationPage(
  await http.get('/notifications', { limit: query.limit, before_id: query.beforeId }, options),
))
api.notificationUnreadCount = (options) => notificationRequest(async () => readNotificationCount(await http.get('/notifications/unread-count', undefined, options)))
api.readNotification = (id, options) => notificationRequest(async () => readNotificationReceipt(await http.post(`/notifications/${requireNotificationId(id)}/read`, undefined, options)))
api.notificationBatch = (batchNo, options) => notificationRequest(async () => readNotificationBatch(await http.get(`/batches/${encodeURIComponent(batchNo)}/card`, undefined, options)))
api.notificationEvents = (handlers, options = {}) => notificationRequest(async () => notificationStream('/notifications/events', frame => {
  let event
  try { event = readNotificationEvent(frame) }
  catch { throw new NotificationStreamError() }
  handlers.onEvent(event)
}, { ...options, afterId: options.afterId === undefined ? undefined : requireNotificationCursor(options.afterId), onOpen: handlers.onOpen, onRetry: handlers.onRetry }))
const qualityCapaWrite = call => async (...args) => {
  if (role.value !== ROLE.QUALITY) throw new ApiError(403, '품질 담당자만 CAPA 쓰기를 요청할 수 있습니다')
  return call(...args)
}
// CAPA 실제 사건 조회만 선택적으로 연결하며 mock 업무로 대체하지 않는다.
for (const [name, read] of Object.entries({ capaEffectiveness: capaQueryApi.effectiveness, capaActions: capaQueryApi.actions, capaAction: capaQueryApi.action })) {
  api[name] = REAL.has(name) ? read : unavailable
}
for (const [name, call] of Object.entries({ saveCapaEffectiveness: capaQueryApi.saveEffectiveness, approveCapaEffectiveness: capaQueryApi.approveEffectiveness })) {
  api[name] = REAL.has(name) ? qualityCapaWrite(call) : unavailable
}
const reportInput = (owner, prefix) => createEvaluationInputStore(createBusinessStorage({
  getItem: key => sessionStorage.getItem(key), setItem: (key, value) => sessionStorage.setItem(key, value), removeItem: key => sessionStorage.removeItem(key),
}, true, owner), prefix)
api.capaEvaluationInput = (owner, id) => reportInput(owner).get(id)
api.keepCapaEvaluationInput = (owner, id, record) => reportInput(owner).keep(id, record)
api.completionInput = (owner, id) => reportInput(owner, 'yield-completion-input:').get(id)
api.keepCompletionInput = (owner, id, record) => reportInput(owner, 'yield-completion-input:').keep(id, record)
api.capaPlanInput = (owner, id) => reportInput(owner, 'yield-capa-plan-input:').get(id)
api.keepCapaPlanInput = (owner, id, record) => reportInput(owner, 'yield-capa-plan-input:').keep(id, record)
for (const [name, call] of Object.entries({ capaReport: capaFinalReportApi.report, approveCapaReport: capaFinalReportApi.approve, completionReport: capaFinalReportApi.completion })) {
  api[name] = REAL.has(name) ? (name === 'approveCapaReport' ? qualityCapaWrite(call) : call) : unavailable
}
for (const [name, call] of Object.entries({ saveCompletionReport: capaFinalReportApi.saveCompletion, approveCompletionReport: capaFinalReportApi.approveCompletion })) {
  api[name] = REAL.has(name) ? qualityCapaWrite(call) : unavailable
}
for (const [name, call] of Object.entries({ saveCapaPlan: capaFinalReportApi.savePlan, approveCapaPlan: capaFinalReportApi.approvePlan })) {
  api[name] = REAL.has(name) ? qualityCapaWrite(call) : unavailable
}
// CAPA 상세와 동일한 업무 모드를 사용한다. 실제 조회 실패는 mock으로 대체하지 않는다.
api.qaCapaList = REAL.has('capaReport') ? options => readServerCapaList(api, options) : mock.qaCapaList
// 네 인증 API는 업무 API 선택과 독립적이다. 실제 실패를 mock으로 바꾸지 않는다.
api.login = REAL_AUTH ? real.login : mock.login
api.authStatus = real.authStatus
api.currentUser = real.currentUser
api.logout = real.logout
// 실제 보고서 목록은 기존 mock 보고서 함수와 분리해 본문·업무 상태를 섞지 않는다.
api.incidents = (query, options) => http.get('/incidents', incidentRequestQuery(query), { ...options, expectedStatus: 200 }).then(readIncidentPage)
api.incidentSummary = (options) => http.get('/incidents/summary', undefined, { ...options, expectedStatus: 200 }).then(readIncidentSummary)
api.products = (query, options) => http.get('/products', query, { ...options, expectedStatus: 200 }).then(readProductsPage)
api.incidentEvents = (handlers, options = {}) => REAL_REPORT_EVENTS ? reportEventsStream('/incidents/events', frame => {
  readReportSignal(frame)
  handlers.onChange()
}, { signal: options.signal, onOpen: handlers.onOpen, onRetry: handlers.onRetry }) : unavailable()
api.reportQuery = async (query, options) => {
  const [page, summary, products] = await Promise.all([api.incidents(query, options), api.incidentSummary(options), reportProductCatalog(api.products, options)])
  return { ...page, summary, products }
}
if (!revisionMockEnabled) {
  for (const name of ['processRcaAccess', 'runRcaRevision', 'saveRcaRevision', 'resubmitRcaRevision', 'readRcaRevisionNotice', 'closeRcaRevisionNotice', 'rcaRevisionNotices']) api[name] = unavailable
  api.processRcaReport = async (batch, query = {}) => {
    if (query.revision) return unavailable()
    return { report: await api.rcaReport(batch), revision: null, locked: false }
  }
}
const readIncident = api.incidentReport
api.incidentReport = async batch => receiveIncidentStatus(await readIncident(batch))
const approveIncident = api.approveIncidentReport
api.approveIncidentReport = async report => {
  const approved = await approveIncident(report)
  flow.confirmed = true
  return receiveIncidentStatus(approved)
}
if (REAL_INCIDENT_REPORT) {
  const incident = createIncidentReportApi(http, () => role.value)
  api.incidentReport = incident.read
  api.saveIncidentReport = incident.save
  api.approveIncidentReport = incident.approve
}
const saveRca = api.submitRcaReport
api.submitRcaReport = (report) => saveAndMarkSent(report, saveRca, flow)
// 인증 모듈의 초기화 순환을 피하고, 호출 직전 현재 세션을 확인한다.
for (const [name, method] of Object.entries({ serverRcaReport: 'read', saveServerRcaReport: 'save', submitServerRcaReport: 'submit', approveServerRcaReport: 'approve' })) {
  api[name] = REAL_RCA_REPORT ? async (...args) => {
    const { auth, AUTH_STATE } = await import('./auth')
    const session = () => ({ actor: role.value, personId: auth.user?.personId,
      ready: !!auth.user?.personId && auth.user.role === role.value && auth.status === AUTH_STATE.READY && !auth.pending && !auth.reloading && !auth.recoverable })
    return createRcaReportApi(http, session)[method](...args)
  } : unavailable
}
api.resetQaSubmissions = mock.resetQaSubmissions
const decideReview = api.decideQaReview
api.decideQaReview = (identity, comment, status) => reviewWithCapa(identity, comment, status, decideReview, async (id) => {
  try { return await api.startQaCapa(id) }
  catch (error) {
    // 실제 미연동 오류처럼 시작 함수에 들어가지 못한 실패도 과거 승인 자료 없음과 구분한다.
    try {
      const store = capaStore()
      if (!store.get(id)) store.fail(store.reserve(await requireSubmission(id)).record, error)
    } catch { /* 저장소 자체가 막혀도 RCA 승인 성공 결과는 유지한다 */ }
    throw error
  }
})

const reportMutations = ['beginQaCapaReport', 'beginQaCompletionReport', 'saveQaCapaReport', 'completeQaCapaReport',
  'saveQaCompletionReport', 'completeQaCompletionReport', 'saveProcessReportField', 'saveIncidentReport', 'approveIncidentReport', 'submitRcaReport',
  'runRcaRevision', 'saveRcaRevision', 'resubmitRcaRevision', 'saveQaReviewComment', 'decideQaReview', 'saveQaCapaEvaluation', 'completeQaCapaEvaluation', 'startQaCapa', 'reanalyzeQaCapa', 'approveQaCapa']
for (const name of reportMutations) {
  // 실제 승인은 화면의 사용자·사건 세대 확인 뒤에만 목록을 무효화한다.
  if (REAL_INCIDENT_REPORT && name === 'approveIncidentReport') continue
  api[name] = reportListChanges.after(api[name])
}
const resetReports = api.resetQaSubmissions
api.resetQaSubmissions = (...args) => { const result = resetReports(...args); reportListChanges.invalidate(); return result }

// 부르는 동안 loading이 true라서 화면이 스켈레톤을 보여 준다.
const LASTING = new Set([401, 403])
const SK_SHOW = 150, SK_HOLD = 300

// sk: 화면이 받는 동안 스켈레톤을 그리지 않으면 false를 준다(붙잡아 둘 까닭이 없다)
export function useLoad(fn, { sk = true } = {}) {
  const data = ref(null)
  const loading = ref(true)
  const error = ref(null) // 실패하면 스켈레톤을 멈추고 화면이 이 값을 본다
  const stale = ref(null) // 자료를 보여 주는 채로 뒤에서 다시 받다가 실패한 오류. 보이던 자료는 그대로 둔다
  let turn = 0 // 다시 부르면 앞 요청의 늦은 응답은 버린다
  // quiet: 이미 보여 주는 것(자료나 실패 안내)을 그대로 둔 채 뒤에서 다시 받는다
  const run = async (quiet = false) => {
    const mine = ++turn
    const began = Date.now()
    const keep = quiet === true && !loading.value
    if (!keep) {
      loading.value = true
      error.value = null
    }
    let got = null, failed = null
    try {
      got = await fn()
    } catch (e) {
      failed = e
    }
    if (mine !== turn) return
    // 스켈레톤은 0.15초 뒤에 나타난다(styles.css). 막 나타난 참에 자료가 오면 번쩍이고 사라지므로, 한번 보였으면 0.3초는 둔다
    const shown = Date.now() - began - SK_SHOW
    if (sk && !keep && shown > 0 && shown < SK_HOLD) {
      await new Promise((resolve) => setTimeout(resolve, SK_HOLD - shown))
      if (mine !== turn) return
    }
    if (!failed) {
      data.value = got
      error.value = null
      stale.value = null
    } else if (keep && data.value !== null && !LASTING.has(failed?.status)) {
      // 뒤에서 받다 실패하면 보던 자료를 둔다. 로그인이 풀렸거나 권한이 없어진 것은 다시 받아도 풀리지 않으니 안내로 바꾼다
      stale.value = failed
    } else {
      error.value = failed
      data.value = null
    }
    loading.value = false
  }
  run()
  return { data, loading, error, stale, reload: () => run(), refresh: () => run(true) }
}

api.sidebarHistory = async options => (await import('./sidebarHistoryData')).readSidebarCatalog(api, options)
