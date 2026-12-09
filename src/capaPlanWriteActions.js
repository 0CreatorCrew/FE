import { requireCapaIncident } from './capaQueryData'
import { planField, planKey, planValues, PLAN_LABELS } from './capaPlanFields'
import { planSnapshot, planDirty, planPatch, validatePlan, acceptPlan, matchPlan, planCanEdit, planInputLocked, planApprovalReason, planApproved } from './capaPlanWriteData'

export function planFailure(error) {
  const fields = error.missingFields?.map(key => {
    if (key === 'actions') return '조치 목록'
    const split = key.lastIndexOf('.'), field = split < 0 ? key : key.slice(split + 1)
    return (split < 0 ? '' : key.slice(0, split) + ' ') + (PLAN_LABELS[field] ?? field)
  }).join(', ')
  return [error.status === 409 ? `업무 상태 충돌${error.code ? ` (${error.code})` : ''}` : '', error.message || '계획 요청을 처리하지 못했습니다.', fields ? `필수 입력: ${fields}` : ''].filter(Boolean).join(' / ')
}
export function createPlanWriteActions(state, incidentId, transport, { isCurrent = () => true, onChanged, onPersisted, onConfirmed, onCompleted, notify } = {}) {
  const id = requireCapaIncident(incidentId)
  let active = true, turn = 0, readTurn = 0, reading = null, writing = null
  const current = () => active && isCurrent()
  const changed = () => { if (current()) onChanged?.(state) }
  function edit(key, value) {
    if (!current() || planInputLocked(state) || !Object.hasOwn(planValues(state.server), key) || typeof value !== 'string') return false
    const { field } = planField(key), next = field === 'assignee_id' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= 1 ? Number(value) : value
    if (state.values[key] === next) return false
    state.values[key] = next; state.edits[key] = (state.edits[key] ?? 0) + 1; state.generation++; state.error = ''; changed()
    return true
  }
  function dispose() { if (active) onChanged?.(state); active = false; turn++; readTurn++; reading?.abort(); writing?.abort() }
  async function read(signal) {
    reading?.abort(); reading = new AbortController()
    const mine = ++readTurn, snapshot = planSnapshot(state), combined = signal ? AbortSignal.any([signal, reading.signal]) : reading.signal
    try {
      const data = validatePlan(await transport.get(id, { signal: combined }), id)
      if (!current() || mine !== readTurn) throw new DOMException('조회 조건이 변경됐습니다', 'AbortError')
      acceptPlan(state, data, snapshot)
      if (!state.processing && planApproved(state.server) && !planDirty(state).length) { state.needsApprovalCheck = false; state.receipt = null }
      changed(); return state.server
    } catch (error) { if (current() && mine === readTurn && state.server && error.name !== 'AbortError') state.error = planFailure(error); throw error }
  }
  async function preflight(snapshot) {
    const latest = await read(writing.signal)
    if (!current()) return false
    if (snapshot.anchorVersion !== latest.sections.plan.plan_version) state.needsReview = true
    if (state.needsReview) throw new Error(`서버 계획 버전 또는 입력 대상이 변경됐습니다. 이전 버전: ${snapshot.anchorVersion}, 현재 버전: ${latest.sections.plan.plan_version}. 입력을 보존했으며 전송하지 않았습니다. 다시 불러온 뒤 검토해 주세요.`)
    return true
  }
  async function patch(snapshot) {
    const body = planPatch(state, snapshot)
    if (!Object.keys(body).length) return true
    if (!planCanEdit(state)) throw new Error('현재 저장 권한이 없어 미저장 계획 입력을 보존했습니다.')
    const response = validatePlan(await transport.save(id, body, { signal: writing.signal }), id)
    if (!current()) return false
    const saved = planValues(response), expected = body.plan_version ?? snapshot.anchorVersion
    if (saved.plan_version !== expected || (body.actions ?? []).some(a => Object.entries(a).some(([f, v]) => f !== 'action_id' && saved[planKey(a.action_id, f)] !== v))) state.needsReview = true
    acceptPlan(state, response, snapshot, true); onPersisted?.(); changed()
    return true
  }
  async function review() {
    if (!current() || state.processing || state.needsApprovalCheck) return false
    state.processing = true
    try {
      await read()
      if (!current()) return false
      state.anchorVersion = state.server.sections.plan.plan_version; state.needsReview = false
      const latest = planDirty(state).map(key => { const f = planField(key); return `${f.action_id ? f.action_id + ' ' : ''}${PLAN_LABELS[f.field]}: ${Object.hasOwn(state.baseline, key) ? String(state.baseline[key] ?? '기록 없음') : '서버에 없는 조치'}` }).join(' / ')
      state.error = (planCanEdit(state) ? '최신 서버 계획을 다시 불러왔습니다. 보존한 미저장 입력을 검토한 뒤 직접 저장해 주세요.' : '최신 서버 계획을 확인했습니다. 현재 저장 권한으로 저장할 수 없는 미저장 입력을 보존했습니다.') + (latest ? ` 최신 서버 값: ${latest}` : '')
      return true
    } catch (error) { if (current()) state.error = planFailure(error); return false }
    finally { if (current()) { state.processing = false; changed() } }
  }
  async function save() {
    if (!current() || state.processing || state.needsApprovalCheck || !state.server) return false
    if (state.needsReview) return review()
    if (!planDirty(state).length) return true
    const mine = ++turn, snapshot = planSnapshot(state)
    state.processing = true; state.error = ''; writing = new AbortController()
    try {
      if (!await preflight(snapshot) || !await patch(snapshot) || !current() || mine !== turn) return false
      if (state.needsReview) throw new Error('저장 응답이 요청한 계획과 다릅니다. 미저장 입력을 보존했습니다. 다시 불러온 뒤 검토해 주세요.')
      if (planDirty(state).length) state.error = '요청한 입력은 저장됐지만 저장 중 추가한 계획 입력은 아직 저장되지 않았습니다.'
      else notify?.('ok', 'CAPA 계획을 임시저장했습니다')
      return true
    } catch (error) {
      if (current() && mine === turn) { state.error = planFailure(error); if (error.status === 409) { state.needsReview = true; try { await read(writing.signal) } catch { /* 입력·충돌 안내 유지 */ } } }
      return false
    } finally { if (current() && mine === turn) { state.processing = false; changed() } }
  }
  async function confirm(cause) {
    try {
      const latest = await read(writing.signal)
      if (!current()) return false
      if (!planApproved(latest)) {
        state.needsApprovalCheck = !!state.receipt
        state.error = cause ? planFailure(cause) : '서버의 계획 승인 기록·상태·권한을 확인하지 못했습니다. 승인 요청은 자동 재전송하지 않습니다.'
        return false
      }
      if (planDirty(state).length) throw new Error('서버 승인 기록과 별도로 남은 미저장 계획 입력을 보존했습니다.')
      onConfirmed?.()
      const done = await onCompleted?.({ plan: latest, newlyApproved: !!state.receipt })
      if (!current()) return false
      if (done === false) throw new Error('계획 승인 후 처리를 완료하지 못했습니다')
      state.needsApprovalCheck = false; return true
    } catch (error) {
      if (current()) { state.needsApprovalCheck = true; state.error = `${state.receipt ? '계획 승인 응답은 받았습니다.' : '계획 승인 결과를 확인해야 합니다.'} 재조회·후속 처리를 완료하지 못했습니다. 다음 시도는 조회만 수행합니다. ${planFailure(error)}` }
      return false
    } finally { changed() }
  }
  async function approve() {
    const reason = planApprovalReason(state)
    if (reason) throw new Error(reason)
    const snapshot = planSnapshot(state)
    if (!await preflight(snapshot) || !current()) return false
    if (snapshot.generation !== state.generation) throw new Error('조회 중 입력이 변경됐습니다. 입력을 확인한 뒤 다시 승인해 주세요.')
    if (!await patch(snapshot) || !current()) return false
    if (snapshot.generation !== state.generation || planDirty(state).length) throw new Error('저장 중 입력이 변경됐습니다. 미저장 입력을 확인한 뒤 다시 승인해 주세요.')
    if (state.server.missing_fields.length) throw Object.assign(new Error('서버의 필수 계획 입력을 확인해 주세요.'), { missingFields: state.server.missing_fields })
    const nextReason = planApprovalReason(state)
    if (nextReason) throw new Error(nextReason)
    state.approving = true; state.needsApprovalCheck = true; changed()
    const response = validatePlan(await transport.approve(id, { signal: writing.signal }), id)
    if (!current()) return false
    matchPlan(state.identity, response)
    if (!planApproved(response)) throw new Error('계획 승인 응답의 기록·상태·권한을 확인하지 못했습니다')
    state.receipt = response.sections.plan.approved_date; changed()
    return confirm()
  }
  async function complete() {
    if (!current() || state.processing || !state.server || planApproved(state.server) && !state.needsApprovalCheck) return false
    const mine = ++turn
    state.processing = true; state.error = ''; writing = new AbortController()
    try { return await (state.needsApprovalCheck ? confirm() : approve()) }
    catch (error) {
      if (!current() || mine !== turn) return false
      if (state.needsApprovalCheck && ![401, 403, 404, 422].includes(error.status)) return await confirm(error)
      state.needsApprovalCheck = false; state.error = planFailure(error)
      if (error.status === 409) { state.needsReview = true; try { await read(writing.signal) } catch { /* 전송하지 않고 직접 검토를 기다린다 */ } }
      return false
    } finally { if (current() && mine === turn) { state.processing = false; state.approving = false; changed() } }
  }
  return { edit, read, save, complete, review, dispose }
}
