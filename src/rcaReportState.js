import { canEditRcaReport, canSubmitRcaReport, rcaReportFields, rcaReportMissing, rcaReportPatch, rcaReportRowEditable } from './rcaReportData'
import { rcaReportIdentity } from './rcaReportApi'
import { reportListChanges } from './reportListChanges'
import { createRcaApprovalActions, emptyRcaApproval, assertApprovalProgress, rcaApprovalReflected } from './rcaReportApproval'

const clone = value => JSON.parse(JSON.stringify(value))
export const emptyRcaReportState = () => ({ report: null, loading: false, loadError: null, error: '', dirty: false, saving: false, submitting: false, posting: false,
  blocked: false, uncertain: null, notice: '', missing: [], validationError: null, ...emptyRcaApproval() })
const errorText = error => ({ 401: '로그인 상태를 다시 확인해 주세요.', 403: '현재 보고서의 작업 권한이 없습니다.', 404: '실제 RCA 보고서가 없습니다.',
  409: '보고서 상태가 변경되었습니다. 최신 내용을 확인해 주세요.', 422: '필수 항목과 입력 내용을 확인해 주세요.' })[error?.status] ?? '통신 또는 응답을 확인하지 못했습니다.'

export function createRcaReportState(state, api, session, invalidate = reportListChanges.invalidate) {
  let epoch = 0, controller = null, owner = null, person = null, target = null, base = null, edits = new Map(), saving = null, submitting = null, loading = null, suspended = null
  const current = mine => mine === epoch && owner === session().key && session().ready && !controller?.signal.aborted
  const editable = () => current(epoch) && !state.blocked && !state.posting && !state.approving && canEditRcaReport(base, session())
  const options = () => ({ signal: controller.signal })
  function project() {
    state.report = base ? clone(base) : null
    for (const row of rcaReportFields(state.report)) if (edits.has(row.serverField.key)) row.v = edits.get(row.serverField.key)
    state.dirty = edits.size > 0
    state.missing = rcaReportMissing(base)
  }
  function reconcile(report, sent = new Map()) {
    base = clone(report)
    for (const row of rcaReportFields(base)) {
      const key = row.serverField.key
      if (edits.get(key) === row.v || sent.has(key) && edits.get(key) === sent.get(key)) edits.delete(key)
    }
    project()
  }
  const approval = createRcaApprovalActions(state, api, { session, current, capture: () => epoch, base: () => base, options, refresh, reconcile, invalidate })
  function cancel() { ++epoch; controller?.abort(); saving = null; submitting = null; loading = null; approval.reset() }
  function dispose() { cancel(); base = null; edits.clear(); suspended = null; Object.assign(state, emptyRcaReportState()) }
  async function open(identity) {
    if (base && !session().ready && (session().personId === person || session().recoveryPersonId === person)) {
      const uncertain = state.posting ? state.postingOperation : state.saving ? 'save' : state.uncertain
      suspended = { person, target, base: clone(base), edits: new Map(edits), uncertain, blocked: state.blocked || !!uncertain,
        approvalReceipt: state.approvalReceipt, approvalAttempted: state.approvalAttempted }
    }
    if (!session().ready && !session().personId && !session().recoveryPersonId) suspended = null
    cancel(); base = null; edits = new Map(); Object.assign(state, emptyRcaReportState())
    target = identity; owner = session().key; person = session().personId; controller = new AbortController()
    if (!session().ready) return
    const restore = suspended?.person === person && String(suspended.target?.incidentId) === String(identity.incidentId) ? suspended : null
    suspended = null
    if (restore) { base = restore.base; edits = restore.edits; state.uncertain = restore.uncertain; state.blocked = restore.blocked; state.approvalReceipt = restore.approvalReceipt; state.approvalAttempted = restore.approvalAttempted }
    const mine = epoch
    state.loading = true
    try {
      const report = await api.serverRcaReport(identity, options())
      if (!current(mine)) return
      if (restore && report.id !== restore.base.id) { edits.clear(); state.approvalReceipt = null; state.approvalAttempted = false; state.uncertain = null; state.blocked = false }
      if (state.approvalReceipt || state.approvalAttempted && rcaApprovalReflected(base)) assertApprovalProgress(base, report)
      reconcile(report)
      if (restore && state.dirty) state.notice = '복구된 입력을 확인해 주세요. 저장과 제출을 자동 반복하지 않습니다.'
      if (state.uncertain) state.notice = '인증 중단 당시 요청의 처리 여부는 미확정입니다. 최신 조회만 수행했으며 작업은 반복하지 않습니다.'
    } catch (error) {
      if (current(mine)) {
        if (restore) { project(); state.blocked = true; state.error = '최신 조회를 완료하지 못했습니다. 복구한 문서와 입력을 유지하며 작업을 자동 반복하지 않습니다.' }
        else { state.loadError = error; state.report = null }
      }
    }
    finally { if (current(mine)) state.loading = false }
  }
  function edit({ section, key, value }) {
    const row = base?.sections.find(s => s.no === section)?.rows.find(r => r.k === key)
    if (!editable() || !rcaReportRowEditable(base, row, session()) || typeof value !== 'string') return false
    const field = row.serverField.key
    if (row.v === value && !state.saving && !state.submitting) edits.delete(field)
    else edits.set(field, value)
    state.error = ''; state.validationError = null; project()
    return true
  }
  async function refresh(mine = epoch) {
    const report = await api.serverRcaReport(base ? rcaReportIdentity(base) : target, options())
    if (!current(mine)) return null
    if (state.approvalReceipt || state.approvalAttempted && rcaApprovalReflected(base)) assertApprovalProgress(base, report)
    reconcile(report)
    return report
  }
  function reload() {
    if (loading) return loading
    if (!current(epoch) || state.saving || state.submitting || state.approving || state.capaChecking) return Promise.resolve(null)
    const mine = epoch
    state.loading = true; state.loadError = null
    const task = refresh(mine).then(report => {
      if (current(mine)) { state.error = ''; if (!state.uncertain) state.blocked = false; state.notice = state.uncertain ? '최신 서버 상태를 조회했습니다. 앞선 요청의 처리 여부는 미확정입니다.' : '' }
      return report
    }).catch(error => { if (current(mine)) { state.error = errorText(error); if ([401, 403, 404, 409].includes(error.status)) state.blocked = true; if (!state.report) state.loadError = error }; return null })
    loading = task
    return task.finally(() => { if (current(mine)) { state.loading = false; loading = null } })
  }
  function recordError(error, operation) {
    state.error = errorText(error)
    if (error.status === 422) state.missing = rcaReportMissing(base, error.missingFields ?? [])
    if ([401, 403, 404, 409].includes(error.status)) state.blocked = true
    if (!error.status || error.status === 408 || error.status >= 500 || error.status >= 200 && error.status < 300 || error.writeUncertain) {
      state.uncertain = operation; state.blocked = true
      state.error = '요청 처리 여부가 미확정입니다. 다시 불러오기로 서버 상태를 확인해 주세요. 작업은 자동 반복하지 않습니다.'
    }
  }
  async function persist(mine) {
    const sent = new Map(edits)
    let patch
    try { patch = rcaReportPatch(base, state.report, session()) }
    catch (error) { state.error = error.message; throw error }
    if (!Object.keys(patch.fields).length) return state.report
    try {
      const report = await api.saveServerRcaReport({ base: clone(base), report: clone(state.report) }, options())
      if (!current(mine)) return null
      if (report) { reconcile(report, sent); invalidate() }
      state.error = ''; return report
    } catch (error) { if (current(mine)) recordError(error, 'save'); throw error }
  }
  function save() {
    if (saving) return saving
    if (!editable() || state.submitting || state.loading || !state.dirty) return Promise.resolve(null)
    const mine = epoch
    state.saving = true
    const task = persist(mine)
    saving = task
    task.finally(() => { if (current(mine) && saving === task) { state.saving = false; saving = null } }).catch(() => {})
    return task
  }
  async function performSubmit(mine) {
    try {
      if (saving) await saving
      else if (state.dirty) { state.saving = true; try { await persist(mine) } finally { if (current(mine)) state.saving = false } }
      if (!current(mine)) return null
      if (state.dirty) throw new Error('저장 이후 추가 입력이 있습니다')
      await refresh(mine)
      if (!current(mine)) return null
      if (state.dirty) throw new Error('미저장 입력이 있습니다')
      if (!canSubmitRcaReport(base, session()) || state.blocked) throw new Error('제출 권한을 확인해 주세요')
      if (state.missing.length) { state.error = '제출에 필요한 항목을 확인해 주세요.'; return null }
      state.posting = true; state.postingOperation = 'submit'
      const report = await api.submitServerRcaReport(clone(base), options())
      if (!current(mine)) return null
      reconcile(report); invalidate(); state.error = ''; state.notice = '서버가 제출 요청을 처리했습니다.'
      return report
    } catch (error) {
      if (current(mine)) {
        if (state.posting) {
          recordError(error, 'submit')
          if (state.uncertain) { try { await refresh(mine) } catch { /* 미확정을 유지한다. POST는 반복하지 않는다. */ } }
        } else {
          if ([401, 403, 404, 409].includes(error.status)) state.blocked = true
          state.error ||= error.status != null ? errorText(error) : '추가 입력 또는 최신 권한과 필수 항목을 확인한 뒤 다시 제출해 주세요.'
        }
      }
      return null
    } finally { if (current(mine)) { state.posting = false; state.postingOperation = null } }
  }
  function submit() {
    if (submitting) return submitting
    if (!editable() || state.loading || !canSubmitRcaReport(base, session())) return Promise.resolve(null)
    const mine = epoch
    state.submitting = true
    const task = performSubmit(mine)
    submitting = task
    task.finally(() => { if (current(mine) && submitting === task) { submitting = null; state.submitting = false } }).catch(() => {})
    return task
  }
  const leave = () => {
    if (!state.dirty && !state.saving && !state.submitting && !state.approving) return true
    state.error = state.approving ? '승인 결과를 확인 중입니다. 확인 중에는 화면을 이동할 수 없습니다.'
      : state.submitting ? '제출 결과를 확인 중입니다. 확인 중에는 화면을 이동할 수 없습니다.' : '미저장 입력을 확인해 주세요. 저장 중에는 화면을 이동할 수 없습니다.'
    return false
  }
  function discard() {
    if (!current(epoch) || state.saving || state.submitting || state.approving || state.loading) return
    edits.clear(); project(); state.error = ''
    state.notice = '입력 변경을 취소했습니다. 서버에 변경 요청을 보내지 않았습니다.'
  }
  return { open, edit, save, submit, reload, dispose, leave, discard, approve: approval.approve }
}
