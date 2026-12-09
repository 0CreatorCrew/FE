import { requireCapaIncident } from './capaQueryData'
import { completionSnapshot, completionPatch, completionDirty, acceptCompletion, validateCompletion, completionCanEdit,
  completionInputLocked, completionClosed, completionApprovalReason, matchCompletion, COMPLETION_FIELDS } from './completionWriteData'

const LABELS = { final_disposition: '최종 처분 상태', qa_review_comment: 'QA 최종 검토 의견' }
export function completionFailure(error) {
  if (error.code === 'capa_report_pending') return '선행 최종 CAPA 보고서 승인이 필요합니다. ' + error.message
  const fields = error.missingFields?.map(f => LABELS[f] ?? f).join(', ')
  return [error.message || '완료보고서 요청을 처리하지 못했습니다.', fields ? `필수 입력: ${fields}` : ''].filter(Boolean).join(' / ')
}
export function createCompletionWriteActions(state, incidentId, transport, { isCurrent = () => true, onChanged, onPersisted, onConfirmed, notify, onCompleted, context = () => ({}) } = {}) {
  const id = requireCapaIncident(incidentId)
  let active = true, turn = 0, readTurn = 0, reading = null, writing = null
  const current = () => active && isCurrent()
  const changed = () => { if (current()) onChanged?.(state) }
  function edit(field, value) {
    if (!current() || completionInputLocked(state) || !COMPLETION_FIELDS.includes(field) || typeof value !== 'string' || state.values[field] === value) return false
    state.values[field] = value; state.edits[field]++; state.generation++; state.error = ''; changed()
    return true
  }
  function dispose() {
    if (active) onChanged?.(state)
    active = false; turn++; readTurn++; reading?.abort(); writing?.abort()
  }
  async function read(signal) {
    reading?.abort(); reading = new AbortController()
    const mine = ++readTurn, snapshot = completionSnapshot(state)
    const combined = signal ? AbortSignal.any([reading.signal, signal]) : reading.signal
    try {
      const data = validateCompletion(await transport.get(id, { signal: combined }), id)
      if (!current() || mine !== readTurn) throw new DOMException('조회 조건이 변경됐습니다', 'AbortError')
      acceptCompletion(state, data, snapshot)
      if (!state.processing && completionClosed(state.server) && !completionDirty(state).length) { state.needsApprovalCheck = false; state.receipt = null }
      changed(); return state.server
    } catch (error) {
      if (current() && mine === readTurn && state.server && error.name !== 'AbortError') state.error = completionFailure(error)
      throw error
    }
  }
  async function patch() {
    const snapshot = completionSnapshot(state), body = completionPatch(state, snapshot)
    if (!Object.keys(body).length) return true
    if (!completionCanEdit(state)) throw new Error('현재 저장 권한이 없어 미저장 QA 입력을 보존했습니다.')
    const response = validateCompletion(await transport.save(id, body, { signal: writing.signal }), id)
    if (!current()) return false
    acceptCompletion(state, response, snapshot, true); changed(); onPersisted?.()
    return true
  }
  async function save() {
    if (!current() || state.processing || state.needsApprovalCheck || !state.server || completionClosed(state.server)) return false
    if (!completionDirty(state).length) return true
    if (!completionCanEdit(state)) { state.error = '현재 저장 권한이 없어 미저장 QA 입력을 보존했습니다.'; return false }
    const mine = ++turn
    writing = new AbortController(); state.processing = true; state.error = ''
    try {
      if (!await patch() || !current() || mine !== turn) return false
      if (completionDirty(state).length) state.error = '요청한 입력은 저장됐지만 저장 중 추가한 QA 입력은 아직 저장되지 않았습니다.'
      else notify?.('ok', '완료보고서를 임시저장했습니다')
      return true
    } catch (error) { if (current() && mine === turn) state.error = completionFailure(error); return false }
    finally { if (current() && mine === turn) { state.processing = false; changed() } }
  }
  async function confirm(origin, cause) {
    try {
      const latest = await read(writing.signal)
      if (!current()) return false
      if (!completionClosed(latest)) {
        state.needsApprovalCheck = !!state.receipt
        state.error = cause ? completionFailure(cause) : '서버에서 승인 기록과 사건 종결을 확인하지 못했습니다. 승인 요청은 자동 재전송하지 않습니다.'
        return false
      }
      if (completionDirty(state).length) throw new Error('종결 기록과 별도로 남은 미저장 QA 입력을 보존했습니다.')
      onConfirmed?.()
      const moved = await onCompleted?.({ completion: latest, origin, newlyApproved: !!state.receipt })
      if (!current()) return false
      if (moved === false) throw new Error('기존 화면으로 돌아가지 못했습니다')
      state.needsApprovalCheck = false
      return true
    } catch (error) {
      if (current()) { state.needsApprovalCheck = true; state.error = `${state.receipt ? '종결 승인 응답은 받았습니다.' : '종결 승인 결과를 확인해야 합니다.'} 재조회·복귀를 완료하지 못했습니다. 다음 시도는 조회만 수행합니다. ${completionFailure(error)}` }
      return false
    } finally { changed() }
  }
  async function approve(origin) {
    const reason = completionApprovalReason(state)
    if (reason) throw new Error(reason)
    const generation = state.generation
    if (!await patch() || !current()) return false
    if (state.generation !== generation || completionDirty(state).length) throw new Error('저장 중 입력이 변경됐습니다. 미저장 QA 입력을 확인한 뒤 다시 승인해 주세요.')
    if (state.server.missing_fields.length) throw Object.assign(new Error('서버 필수 입력을 확인해 주세요.'), { missingFields: state.server.missing_fields })
    const nextReason = completionApprovalReason(state)
    if (nextReason) throw new Error(nextReason)
    state.approving = true; state.needsApprovalCheck = true; changed()
    const response = validateCompletion(await transport.approve(id, { signal: writing.signal }), id)
    if (!current()) return false
    matchCompletion(state.identity, response)
    if (!completionClosed(response)) throw new Error('승인 응답의 종결·승인 기록·읽기 전용 권한을 확인하지 못했습니다')
    state.receipt = response.sections.qa_review.qa_approved_at; changed()
    return confirm(origin)
  }
  async function complete() {
    if (!current() || state.processing || !state.server || completionClosed(state.server) && !state.needsApprovalCheck) return false
    const mine = ++turn, origin = context()
    writing = new AbortController(); state.processing = true; state.error = ''
    try { return await (state.needsApprovalCheck ? confirm(origin) : approve(origin)) }
    catch (error) {
      if (!current() || mine !== turn) return false
      if (state.needsApprovalCheck && ![401, 403, 404, 422].includes(error.status)) return await confirm(origin, error)
      state.needsApprovalCheck = false; state.error = completionFailure(error)
      return false
    } finally { if (current() && mine === turn) { state.processing = false; state.approving = false; changed() } }
  }
  return { edit, read, save, complete, dispose }
}
