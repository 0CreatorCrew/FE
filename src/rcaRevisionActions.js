import { REVISION_AGENT, mergeRevisionResult, revisionFieldKey } from './rcaRevision'
import { editReportRow } from './reportReview'

const copy = value => JSON.parse(JSON.stringify(value))
export function createRevisionActions(state, api, notify, sent) {
  let active = true, runTouched = null
  const same = key => active && state.record?.report.revisionRequest === key
  const busy = () => state.saving || state.submitting || state.locked
  function edit({ section, key, value }) {
    if (!active || busy()) return
    const row = state.form.sections.find(s => s.no === section)?.rows.find(r => r.k === key)
    if (!row) return
    editReportRow(row, value, true)
    const field = revisionFieldKey(section, key)
    state.touched.add(field)
    runTouched?.add(field)
  }
  async function run() {
    if (!active || busy() || state.running) return false
    const key = state.form.revisionRequest
    state.running = true
    state.runFailed = false
    state.error = ''
    runTouched = new Set(state.touched)
    try {
      const record = await api.runRcaRevision(state.record.identity)
      if (!same(key)) return false
      state.form = mergeRevisionResult(state.form, record.report, runTouched)
      state.record = record
      state.error = record.agent.error
      return record.agent.status === REVISION_AGENT.SUCCEEDED
    } catch (error) { if (same(key)) { state.error = error.message; state.runFailed = true }; return false }
    finally { if (same(key)) { state.running = false; runTouched = null } }
  }
  async function write(submit = false) {
    if (!active || busy() || submit && state.running) return false
    const key = state.form.revisionRequest, flag = submit ? 'submitting' : 'saving'
    state[flag] = true
    state.error = ''
    try {
      const method = submit ? api.resubmitRcaRevision : api.saveRcaRevision
      const result = await method(state.record.identity, copy(state.form), state.record.version, [...state.touched])
      if (!same(key)) return false
      if (submit) { state.locked = true; sent(result) }
      else { state.record = result; state.form = copy(result.report); state.touched.clear() }
      notify('ok', submit ? '품질 담당자에게 다시 보냈습니다' : '저장했습니다')
      return true
    } catch (error) { if (same(key)) { state.error = error.message; notify('fail', error.message) }; return false }
    finally { if (same(key)) state[flag] = false }
  }
  return { edit, run, save: () => write(), submit: () => write(true), dispose: () => { active = false } }
}
