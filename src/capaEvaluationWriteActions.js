import { requireCapaIncident } from './capaQueryData'
import { evaluationSnapshot, evaluationPatch, acceptEvaluation, validateEvaluationServer, evaluationDirty,
  evaluationCanEdit, evaluationInputLocked, evaluationApprovalReason, matchEvaluation, EVALUATION_FIELDS, EVALUATION_APPROVED } from './capaEvaluationWriteData'

const FIELD_LABEL = { evidence_summary: '평가 근거 요약', review_opinion: '평가 의견', overall_judgment: '종합 판정' }
export function evaluationFailure(error) {
  if (error.code === 'capa_actions_pending') return '미완료 조치가 있어 평가를 승인하지 못했습니다. ' + error.message
  if (error.code === 'capa_running') return 'CAPA가 평가를 작성 중이어서 승인하지 못했습니다. ' + error.message
  const missing = error.missingFields?.map(field => FIELD_LABEL[field] ?? field).join(', ')
  return [error.message || '평가 요청을 처리하지 못했습니다.', missing ? `필수 입력: ${missing}` : ''].filter(Boolean).join(' / ')
}
export function createEvaluationWriteActions(state, incidentId, transport, { isCurrent = () => true, onChanged, onPersisted, onConfirmed, notify, onCompleted, context = () => ({}) } = {}) {
  const id = requireCapaIncident(incidentId)
  let active = true, turn = 0, readTurn = 0, writing = null, reading = null
  const current = () => active && isCurrent()
  const changed = () => { if (current()) onChanged?.(state) }
  const busy = () => !current() || state.processing
  function edit(field, value) {
    if (!current() || evaluationInputLocked(state) || !EVALUATION_FIELDS.includes(field) || state.values[field] === value) return false
    state.values[field] = value; state.edits[field]++; state.generation++; state.error = ''; changed()
    return true
  }
  function dispose() {
    if (active) onChanged?.(state)
    active = false; turn++; readTurn++; writing?.abort(); reading?.abort()
  }
  async function read(signal) {
    reading?.abort(); reading = new AbortController()
    const mine = ++readTurn, snapshot = evaluationSnapshot(state)
    const combined = signal ? AbortSignal.any([signal, reading.signal]) : reading.signal
    try {
      const data = validateEvaluationServer(await transport.get(id, { signal: combined }), id)
      if (!current() || mine !== readTurn) throw new DOMException('조회 조건이 변경됐습니다', 'AbortError')
      acceptEvaluation(state, data, snapshot)
      if (!state.processing && state.server?.review.approved_at && !evaluationDirty(state).length) { state.needsApprovalCheck = false; state.receipt = null }
      changed()
      return state.server
    } catch (error) {
      if (current() && mine === readTurn && state.server && error.name !== 'AbortError') state.error = evaluationFailure(error)
      throw error
    }
  }
  async function patch() {
    const snapshot = evaluationSnapshot(state), body = evaluationPatch(state, snapshot)
    if (!Object.keys(body).length) return true
    if (!evaluationCanEdit(state)) throw new Error('현재 저장 권한이 없어 미저장 입력을 보존했습니다.')
    const response = validateEvaluationServer(await transport.save(id, body, { signal: writing.signal }), id)
    if (!current()) return false
    acceptEvaluation(state, response, snapshot, true); changed(); onPersisted?.()
    return true
  }
  async function save() {
    if (busy() || state.needsApprovalCheck || !state.server || state.server.review.approved_at) return false
    if (!evaluationDirty(state).length) return true
    if (!evaluationCanEdit(state)) { state.error = '현재 저장 권한이 없어 미저장 입력을 보존했습니다.'; return false }
    const mine = ++turn
    writing = new AbortController(); state.processing = true; state.error = ''
    try {
      if (!await patch() || !current() || mine !== turn) return false
      if (evaluationDirty(state).length) state.error = '요청한 입력은 저장됐지만 저장 중 추가한 입력은 아직 저장되지 않았습니다.'
      else notify?.('ok', '유효성 평가를 임시저장했습니다')
      return true
    } catch (error) { if (current() && mine === turn) state.error = evaluationFailure(error); return false }
    finally { if (current() && mine === turn) { state.processing = false; changed() } }
  }
  async function confirm(origin, cause) {
    try {
      const latest = await read(writing.signal)
      if (!current()) return false
      if (!latest.review.approved_at) {
        state.needsApprovalCheck = !!state.receipt
        state.error = cause ? evaluationFailure(cause) : '서버에서 평가 승인 기록을 확인하지 못했습니다. 승인 요청은 자동 재전송하지 않습니다.'
        return false
      }
      if (evaluationDirty(state).length) throw new Error('서버 승인 기록과 별도로 남은 미저장 입력을 보존했습니다.')
      onConfirmed?.()
      const report = await transport.report(id, { signal: writing.signal })
      if (!current()) return false
      if (report.incident_id !== id || report.capa_id !== latest.capa_id || report.capa_no !== latest.capa_no || report.status !== latest.status ||
        report.report.code !== latest.product_code || report.report.batch !== latest.batch_no) throw new Error('승인 이후 보고서의 사건 연결을 확인해 주세요')
      const moved = await onCompleted?.({ evaluation: latest, report, origin, newlyApproved: !!state.receipt })
      if (!current()) return false
      if (moved === false) throw new Error('CAPA 보고서 화면으로 이동하지 못했습니다')
      state.needsApprovalCheck = false
      return true
    } catch (error) {
      if (current()) { state.needsApprovalCheck = true; state.error = `${state.receipt ? '평가 승인 응답은 받았습니다.' : '평가 승인 결과를 확인해야 합니다.'} 재조회·이동을 완료하지 못했습니다. 다음 시도는 조회만 수행합니다. ${evaluationFailure(error)}` }
      return false
    } finally { changed() }
  }
  async function approve(origin) {
    const reason = evaluationApprovalReason(state)
    if (reason) throw new Error(reason)
    const generation = state.generation
    if (!await patch() || !current()) return false
    if (state.generation !== generation || evaluationDirty(state).length) throw new Error('저장 중 입력이 변경됐습니다. 미저장 입력을 확인한 뒤 다시 승인해 주세요.')
    if (state.server.missing_fields.length) throw Object.assign(new Error('서버의 필수 평가 입력을 확인해 주세요.'), { missingFields: state.server.missing_fields })
    const latestReason = evaluationApprovalReason(state)
    if (latestReason) throw new Error(latestReason)
    state.approving = true; state.needsApprovalCheck = true; changed()
    const response = validateEvaluationServer(await transport.approve(id, { signal: writing.signal }), id)
    if (!current()) return false
    matchEvaluation(state.identity, response)
    if (!response.review.approved_at || response.status !== EVALUATION_APPROVED) throw new Error('평가 승인 응답의 승인 기록·상태를 확인하지 못했습니다')
    // 승인 응답만으로 입력을 지우거나 화면을 이동하지 않는다. GET으로 다시 확인한다.
    state.receipt = response.review.approved_at; changed()
    return confirm(origin)
  }
  async function complete() {
    if (busy() || !state.server || state.server.review.approved_at && !state.needsApprovalCheck) return false
    const mine = ++turn, origin = context()
    writing = new AbortController(); state.processing = true; state.error = ''
    try { return await (state.needsApprovalCheck ? confirm(origin) : approve(origin)) }
    catch (error) {
      if (!current() || mine !== turn) return false
      if (state.needsApprovalCheck && ![401, 403, 404, 422].includes(error.status)) return await confirm(origin, error)
      state.needsApprovalCheck = false; state.error = evaluationFailure(error)
      return false
    } finally { if (current() && mine === turn) { state.processing = false; state.approving = false; changed() } }
  }
  return { edit, read, save, complete, dispose }
}
