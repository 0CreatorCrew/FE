import { INCIDENT_FIELD, isIncidentRow } from './incidentReport'
import { canEditServerIncident, copyIncident, incidentAssessment } from './incidentReportData'

export const emptyIncidentState = () => ({ report: null, dirty: false, editVersion: 0, processing: false, error: '', loading: false, loadError: null, needsRefresh: false })

export function createServerIncidentState(state, api, session) {
  let epoch = 0, controller = null, target = null, owner = null, baseline = null, saving = null, loadTurn = 0, sentVersion = null
  const current = (mine, signal) => epoch === mine && !signal.aborted && owner === session().key && session().ready
  const editable = () => owner === session().key && session().ready && canEditServerIncident(state.report, session().actor)
  function cancel() { ++epoch; ++loadTurn; controller?.abort(); saving = null }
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
    if (!editable() || !isIncidentRow(section, key) || typeof value !== 'string') return
    const row = incidentAssessment(state.report)
    if (row.v === value) return
    row.v = value; state.editVersion++; state.dirty = row.v !== incidentAssessment(baseline).v
  }
  function reconcile(report) {
    const value = sentVersion === state.editVersion ? incidentAssessment(report).v : incidentAssessment(state.report).v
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
        if (!report) { state.dirty = false; return state.report }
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
  function save() {
    if (saving) return saving
    if (!controller || owner !== session().key || !session().ready) return Promise.resolve(null)
    const mine = epoch, signal = controller.signal
    state.processing = true
    const task = persist(mine, signal)
    saving = task
    task.finally(() => { if (current(mine, signal) && saving === task) { saving = null; state.processing = false } }).catch(() => {})
    return task
  }
  async function leave() {
    if (owner !== session().key || !session().ready) return true
    try {
      await save()
      if (state.needsRefresh) return false
      // 저장 중 추가 입력은 첫 PATCH의 응답과 분리해 한 번 더 저장한다.
      if (state.dirty && editable()) await save()
      return !state.dirty && !state.needsRefresh
    } catch { return false }
  }
  async function reload() {
    if (!state.report) return open(target)
    if (saving) return saving
    if (owner !== session().key || !session().ready) return null
    const mine = epoch, signal = controller.signal
    state.processing = true
    const task = refresh(mine, signal)
    saving = task
    try { return await task }
    catch (error) { if (current(mine, signal)) state.error = state.needsRefresh ? `서버 저장은 완료됐지만 재조회하지 못했습니다. ${error.message}` : error.message; return null }
    finally { if (current(mine, signal) && saving === task) { saving = null; state.processing = false } }
  }
  return { open, edit, save, leave, reload, dispose: () => { cancel(); Object.assign(state, emptyIncidentState()); baseline = null } }
}

export const incidentEditLocation = { section: INCIDENT_FIELD.SECTION, key: INCIDENT_FIELD.KEY }
