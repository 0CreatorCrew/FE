import { notificationTime } from './notificationPresentation'
import { RCA_REVISION_STATUS } from './status'
import { reviewKey, QA_REVIEW } from './reviews'
import { submissionKey } from './submissions'
import { ROLE } from './role'
import { editorReportBody } from './reportDraftSource'
import { applyPolicyEdits, reportFieldPolicy, rowPolicyField } from './reportFieldPolicy'
import { reportEditsMatch, editReportRow } from './reportReview'

export const REVISION_AGENT = { IDLE: 'idle', RUNNING: 'running', SUCCEEDED: 'succeeded', FAILED: 'failed' }
export const REVISION_STORAGE_KEY = 'yield-rca-revisions'
const copy = value => JSON.parse(JSON.stringify(value))
export const revisionIdentity = request => ({ code: request.report.code, batch: request.report.batch, docNo: request.report.docNo, submission: request.id })
export const revisionFieldKey = (section, key) => JSON.stringify([section, key])
export const revisionTarget = identity => ({ path: `/reports/${identity.batch}/rca`, query: { code: String(identity.code), docNo: identity.docNo, revision: identity.submission } })
export const revisionStatus = record => record?.agent.status === REVISION_AGENT.IDLE ? RCA_REVISION_STATUS.NEEDED : RCA_REVISION_STATUS.EDITING
export const isAiRevision = row => !!row.aiRevision && row.aiRevision.value === row.v
const rowAt = (report, no, key) => report.sections.find(s => s.no === no)?.rows.find(row => row.k === key)

export function assertRevisionSource(request) {
  if (request?.review?.status !== QA_REVIEW.CHANGES || !request.review.comment.trim()) throw new Error('보완 요청과 검토 의견을 확인해 주세요')
  if (!request.id || !request.report?.docNo) throw new Error('보완 대상 제출본을 확인해 주세요')
}
export function assertCurrentRevision(request, latest, actor) {
  assertRevisionSource(request)
  if (actor !== ROLE.PROCESS) throw new Error('공정 엔지니어만 보완할 수 있습니다')
  if (!latest || latest.id !== request.id || submissionKey(latest.report) !== submissionKey(request.report)) throw new Error('최신 제출본이 변경됐습니다. 다시 불러와 주세요')
}
function newRevision(request) {
  assertRevisionSource(request)
  const identity = revisionIdentity(request), key = reviewKey(identity), report = editorReportBody(request.report)
  report.id = key
  report.revisionRequest = key
  report.fieldReviewVersion = key
  for (const s of report.sections) for (const row of s.rows) { delete row.review; delete row.aiRevision }
  return { identity, source: copy(request), report, version: 0, touched: {}, agent: { status: REVISION_AGENT.IDLE, attempt: 0, error: '' } }
}
function acceptedForm(record, form, complete = false) {
  const input = editorReportBody(form), base = record.report
  const accepted = applyPolicyEdits(base, input, { actor: ROLE.PROCESS, type: 'rca', scope: base.id, complete })
  if (!reportEditsMatch(accepted, input)) throw new Error('보고서 구성과 잠긴 항목을 변경할 수 없습니다')
  return accepted
}
export function mergeRevisionResult(current, incoming, touched = new Set()) {
  const next = copy(incoming)
  if (current.revisionRequest !== incoming.revisionRequest) throw new Error('다른 보완 요청의 응답입니다')
  for (const s of next.sections) for (const row of s.rows) {
    if (!touched.has(revisionFieldKey(s.no, row.k))) continue
    const mine = rowAt(current, s.no, row.k)
    if (mine) { editReportRow(row, mine.v, true); row.editedFrom = mine.editedFrom ?? row.editedFrom }
  }
  return next
}
// 출처와 검토 상태는 독립적이다. 실제 값이 바뀌고 사용자가 건드리지 않은 칸만 적용한다.
export function applyRevisionProposal(record, baseline, patches) {
  const next = copy(record), policy = reportFieldPolicy(record.report, ROLE.PROCESS, 'rca')
  if (!Array.isArray(patches)) throw new Error('보완 결과를 읽지 못했습니다')
  const seen = new Set()
  for (const patch of patches) {
    const key = revisionFieldKey(patch.section, patch.key), row = rowAt(next.report, patch.section, patch.key)
    if (seen.has(key) || !row || !rowPolicyField(policy, patch.section, patch.key) || typeof patch.value !== 'string' || !patch.value.trim()) throw new Error('보완할 항목을 확인해 주세요')
    seen.add(key)
    if (!patch.refs?.length || !patch.refs.every(ref => rowAt(record.source.report, ref.section, ref.key)?.v === ref.value)) throw new Error('보완 결과의 연결 근거를 확인해 주세요')
    if (record.touched[key] || record.touched[key] !== baseline.touched[key] || row.v !== rowAt(baseline.report, patch.section, patch.key)?.v || row.v === patch.value) continue
    row.v = patch.value
    delete row.review
    row.aiRevision = { request: record.report.revisionRequest, value: row.v, refs: copy(patch.refs) }
  }
  return next
}
export function createRevisionStore(storage) {
  function read() {
    const items = JSON.parse(storage.getItem(REVISION_STORAGE_KEY) || '{}')
    if (!items || Array.isArray(items) || typeof items !== 'object' || !Object.entries(items).every(([key, r]) =>
      key === reviewKey(r.identity) && r.report?.revisionRequest === key && Number.isInteger(r.version) && Object.values(REVISION_AGENT).includes(r.agent?.status))) throw new Error('보완 초안을 읽지 못했습니다')
    return items
  }
  function put(record) {
    storage.setItem(REVISION_STORAGE_KEY, JSON.stringify({ ...read(), [reviewKey(record.identity)]: record }))
    return copy(record)
  }
  function get(identity) { return copy(read()[reviewKey(identity)] ?? null) }
  function current(identity, version) {
    const record = get(identity)
    if (!record || record.version !== version) throw new Error('보완 초안 버전이 변경됐습니다. 다시 불러와 주세요')
    return record
  }
  return {
    get,
    prepare: (identity, form, version) => acceptedForm(current(identity, version), form, true),
    ensure: request => get(revisionIdentity(request)) ?? put(newRevision(request)),
    save(identity, form, version, touched = []) {
      const record = current(identity, version), policy = reportFieldPolicy(record.report, ROLE.PROCESS, 'rca')
      const next = acceptedForm(record, form)
      const changed = next.sections.flatMap(s => s.rows.filter(row => row.v !== rowAt(record.report, s.no, row.k).v).map(row => revisionFieldKey(s.no, row.k)))
      record.report = next
      for (const key of new Set([...touched, ...changed])) {
        const [no, name] = JSON.parse(key)
        if (!rowPolicyField(policy, no, name)) throw new Error('잠긴 항목은 변경할 수 없습니다')
        record.touched[key] = (record.touched[key] ?? 0) + 1
      }
      record.version++
      return put(record)
    },
    reserve(identity) {
      const record = get(identity)
      if (![REVISION_AGENT.IDLE, REVISION_AGENT.FAILED].includes(record?.agent.status)) return { record, started: false }
      record.agent = { status: REVISION_AGENT.RUNNING, attempt: record.agent.attempt + 1, error: '' }
      record.version++
      return { record: put(record), started: true }
    },
    complete(baseline, patches) {
      const record = get(baseline.identity)
      if (record.agent.status !== REVISION_AGENT.RUNNING || record.agent.attempt !== baseline.agent.attempt) return record
      const next = applyRevisionProposal(record, baseline, patches)
      next.agent.status = REVISION_AGENT.SUCCEEDED
      next.version++
      return put(next)
    },
    fail(baseline, error) {
      const record = get(baseline.identity)
      if (record.agent.status !== REVISION_AGENT.RUNNING || record.agent.attempt !== baseline.agent.attempt) return record
      record.agent = { ...record.agent, status: REVISION_AGENT.FAILED, error: error.message || '보완 결과를 받지 못했습니다' }
      record.version++
      return put(record)
    },
    reset: () => storage.removeItem(REVISION_STORAGE_KEY),
  }
}
// 실행 중 기록은 저장하고 Promise만 메모리에 둔다. 새로고침으로 끊긴 실행은 명시적 재시도 대상이다.
export function createRevisionRunner(store, generate, validate) {
  const pending = new Map()
  return {
    receive(record) {
      return record.agent.status === REVISION_AGENT.RUNNING && !pending.has(reviewKey(record.identity))
        ? store.fail(record, new Error('보완 응답이 중단됐습니다. 다시 시도해 주세요')) : record
    },
    run(identity) {
      const key = reviewKey(identity)
      if (pending.has(key)) return pending.get(key)
      const { record, started } = store.reserve(identity)
      if (!started) return Promise.resolve(record)
      const task = Promise.resolve().then(() => generate(copy(record.source), copy(record.report)))
        .then(async patches => { await validate(identity); return store.complete(record, patches) })
        .catch(error => store.fail(record, error)).finally(() => pending.delete(key))
      pending.set(key, task)
      return task
    },
  }
}
export function revisionNotices(requests, receipts, statusFor = () => RCA_REVISION_STATUS.NEEDED, frontClosed = {}) {
  return requests.filter(s => s.review.status === QA_REVIEW.CHANGES).map(request => {
    const identity = revisionIdentity(request), id = reviewKey(identity)
    return { id, identity, code: identity.code, batch: identity.batch, docNo: identity.docNo, revision: true, title: 'RCA 보고서 보완 요청', text: request.review.comment,
      more: [`Code ${identity.code}, Batch ${identity.batch}`, identity.docNo, statusFor(request)],
      action: '보고서 열기', frontAction: '보고서 열기', to: revisionTarget(identity), read: !!receipts[id], unread: !receipts[id],
      frontClosed: !!frontClosed[id] || !!receipts[id], ...notificationTime(request.review.decidedAt) }
  })
}
