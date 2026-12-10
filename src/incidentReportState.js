import { INCIDENT_FIELD, isIncidentRow } from './incidentReport'
import { canApproveServerIncident, canEditServerIncident, copyIncident, incidentAssessment } from './incidentReportData'
import { approvedIncidentSnapshot, incidentApprovalError, uncertainApprovalError } from './incidentApproval'
import { reportListChanges } from './reportListChanges'

export const emptyIncidentState = () => ({ report: null, dirty: false, editVersion: 0, processing: false, error: '', loading: false, loadError: null, needsRefresh: false,
  approving: false, approvalPosting: false, approval: null, approvalUncertain: false, approvalBlocked: false, approvalFailed: false })

export function createServerIncidentState(state, api, session) {
  let epoch = 0, controller = null, target = null, owner = null, baseline = null, saving = null, approving = null, loadTurn = 0, sentVersion = null
  const current = (mine, signal) => epoch === mine && !signal.aborted && owner === session().key && session().ready
  const editable = () => owner === session().key && session().ready && canEditServerIncident(state.report, session().actor)
  function cancel() { ++epoch; ++loadTurn; controller?.abort(); saving = null; approving = null }
  async function open(identity) {
    cancel(); Object.assign(state, emptyIncidentState()); baseline = null; sentVersion = null
    target = identity; owner = session().key; controller = new AbortController()
    if (!session().ready) return
    const mine = epoch, signal = controller.signal
    state.loading = true
    try {
      const report = await api.incidentReport(identity, { signal })
      if (current(mine, signal)) { baseline = copyIncident(report); state.report = report }
    } catch (error) { if (current(mine, signal)) state.loadError = error }
    finally { if (current(mine, signal)) state.loading = false }
  }
  function edit({ section, key, value }) {
    if (state.approvalPosting || state.approvalBlocked || !editable() || !isIncidentRow(section, key) || typeof value !== 'string') return
    const row = incidentAssessment(state.report)
    if (row.v === value) return
    row.v = value; state.editVersion++; state.dirty = row.v !== incidentAssessment(baseline).v
  }
  function reconcile(report) {
    // 승인 202는 확정된 사실이다. 뒤따르는 GET이 이를 되돌리면 사본을 유지한다.
    if (state.approval && !report.incidentApproved) throw new Error('승인 응답과 재조회 결과가 달라 승인 사본을 유지합니다')
    const preserve = sentVersion == null ? state.dirty : sentVersion !== state.editVersion
    const value = preserve ? incidentAssessment(state.report).v : incidentAssessment(report).v
    baseline = copyIncident(report)
    const edited = copyIncident(report)
    incidentAssessment(edited).v = value
    state.report = edited; state.dirty = value !== incidentAssessment(baseline).v
    state.needsRefresh = false; state.error = ''; sentVersion = null
  }
  async function refresh(mine, signal) {
    const turn = ++loadTurn
    const report = await api.incidentReport({ incidentId: baseline.incidentId, code: baseline.code, batch: baseline.batch, docNo: baseline.docNo }, { signal })
    if (!current(mine, signal) || turn !== loadTurn) return null
    if (report.incidentId !== baseline.incidentId || report.code !== baseline.code || report.batch !== baseline.batch || report.docNo !== baseline.docNo) throw new Error('다른 사건의 보고서 응답을 반영하지 않았습니다')
    reconcile(report)
    return report
  }
  async function persist(mine, signal) {
    let committed = state.needsRefresh
    try {
      if (!committed) {
        if (!editable() || !state.dirty) return state.report
        sentVersion = state.editVersion
        const report = await api.saveIncidentReport({ base: copyIncident(baseline), report: copyIncident(state.report) }, { signal })
        if (!current(mine, signal)) return null
        if (!report) { state.dirty = incidentAssessment(state.report).v !== incidentAssessment(baseline).v; sentVersion = null; return state.report }
        baseline = copyIncident(report); state.needsRefresh = true; committed = true
      }
      return await refresh(mine, signal)
    } catch (error) {
      if (current(mine, signal)) {
        if (error.patchCommitted) { committed = true; state.needsRefresh = true }
        if (!committed) sentVersion = null
        state.error = committed ? `서버 저장은 완료됐지만 재조회하지 못했습니다. ${error.message}` : `저장하지 못했습니다. ${error.message}`
        if ([401, 403, 409].includes(error.status)) state.report.serverIncident.can_edit = false
      }
      throw error
    }
  }
  function startSave() {
    if (saving) return saving
    if (!controller || owner !== session().key || !session().ready) return Promise.resolve(null)
    const mine = epoch, signal = controller.signal
    state.processing = true
    const task = persist(mine, signal)
    saving = task
    task.finally(() => { if (current(mine, signal) && saving === task) { saving = null; state.processing = false } }).catch(() => {})
    return task
  }
  function save() {
    if (approving) return approving
    if (state.approvalBlocked) return Promise.resolve(null)
    return startSave()
  }
  function approve() {
    if (approving) return approving
    if (!controller || owner !== session().key || !session().ready || state.approvalBlocked || !canApproveServerIncident(state.report, session().actor)) return Promise.resolve(null)
    const mine = epoch, signal = controller.signal
    state.approving = true; state.approvalFailed = false; state.error = ''
    const task = submitApproval(mine, signal)
    approving = task
    task.finally(() => {
      if (current(mine, signal) && approving === task) { approving = null; state.approving = false; state.approvalPosting = false }
    }).catch(() => {})
    return task
  }
  async function submitApproval(mine, signal) {
    let posted = false
    try {
      await startSave() // 이미 진행 중인 PATCH/재조회와 같은 promise를 기다린다.
      if (!current(mine, signal)) return null
      requireClean()
      await refresh(mine, signal)
      if (!current(mine, signal)) return null
      requireClean()
      if (!canApproveServerIncident(state.report, session().actor)) throw new Error('최신 보고서에서 최초 승인 권한을 확인하지 못했습니다')
      state.approvalPosting = true; posted = true
      const result = await api.approveIncidentReport(copyIncident(baseline), { signal })
      if (!current(mine, signal)) return null
      return acceptApproval(result, mine, signal)
    } catch (error) { return failApproval(error, posted, mine, signal) }
  }
  function requireClean() {
    if (state.dirty || state.needsRefresh) throw new Error('추가 입력을 저장한 뒤 다시 승인해 주세요')
  }
  async function acceptApproval(result, mine, signal) {
    state.approval = result; state.approvalBlocked = true
    state.report = approvedIncidentSnapshot(state.report, result); baseline = copyIncident(state.report)
    state.dirty = false; state.needsRefresh = true
    reportListChanges.invalidate()
    try { await refresh(mine, signal) }
    catch (error) { if (current(mine, signal)) state.error = `승인은 반영됐지만 보고서를 다시 불러오지 못했습니다. ${error.message}` }
    return result
  }
  async function failApproval(error, posted, mine, signal) {
    if (!current(mine, signal)) return null
    state.approvalFailed = true
    if (!posted) { state.error ||= error.message; return null }
    state.approvalUncertain = uncertainApprovalError(error)
    state.approvalBlocked = state.approvalUncertain || error.status !== 422
    const message = incidentApprovalError(error)
    // 전송 뒤 실패는 GET만 수행한다. GET의 상태로 RCA 실행 결과를 만들지 않는다.
    try { await refresh(mine, signal) }
    catch { /* 입력과 기존 보고서 사본을 유지한다. */ }
    if (current(mine, signal)) state.error = message
    return null
  }
  async function leave() {
    if (owner !== session().key || !session().ready) return true
    if (approving) return false
    try {
      await save()
      if (state.needsRefresh) return false
      // 저장 중 추가 입력은 첫 PATCH의 응답과 분리해 한 번 더 저장한다.
      if (state.dirty && editable()) await save()
      return !state.dirty && !state.needsRefresh
    } catch { return false }
  }
  async function reload({ quiet = false } = {}) {
    if (!state.report) return open(target)
    if (approving || saving) {
      if (!quiet) return approving ?? saving
      const mine = epoch
      await (approving ?? saving).catch(() => {})
      if (mine !== epoch || owner !== session().key || !session().ready) return null
      return reload({ quiet: true })
    }
    if (owner !== session().key || !session().ready) return null
    const mine = epoch, signal = controller.signal
    if (!quiet) state.processing = true
    const task = refresh(mine, signal)
    saving = task
    try { return await task }
    catch (error) { if (current(mine, signal)) state.error = state.needsRefresh ? `서버 저장은 완료됐지만 재조회하지 못했습니다. ${error.message}` : error.message; return null }
    finally { if (current(mine, signal) && saving === task) { saving = null; state.processing = false } }
  }
  return { open, edit, save, approve, leave, reload, dispose: () => { cancel(); Object.assign(state, emptyIncidentState()); baseline = null } }
}

export const incidentEditLocation = { section: INCIDENT_FIELD.SECTION, key: INCIDENT_FIELD.KEY }
