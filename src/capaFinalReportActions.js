import { matchFinalReport, matchFinalCompletion } from './capaFinalReportData'

export const FINAL_CAPA_STATUS = '완료보고서 작성 중'
export const canApproveFinalReport = data => data?.can_approve_report === true && data.report_approved_at === null && data.status === FINAL_CAPA_STATUS
export const finalApprovalDisabled = state => state.processing || !state.server || (!state.needsCheck && !canApproveFinalReport(state.server))
export const finalReportState = () => ({ server: null, report: null, processing: false, error: '', needsCheck: false, receipt: null })
export function receiveFinalReport(state, data) {
  state.server = data
  state.report = JSON.parse(JSON.stringify(data.report))
}

// 결과가 불확실한 승인은 재전송하지 않고 먼저 서버 기록을 확인한다.
export function createFinalReportActions(state, { report, approve, completion }, { isCurrent = () => true, onCompleted, onConfirmed, context = () => ({}) } = {}) {
  let active = true, generation = 0, controller = null
  const current = mine => active && mine === generation && isCurrent()
  function dispose() { active = false; generation++; controller?.abort() }
  async function finish(before, mine, origin) {
    const latest = matchFinalReport(before, await report(before.incident_id, { signal: controller.signal }))
    if (!current(mine)) return false
    receiveFinalReport(state, latest)
    if (!latest.report_approved_at) {
      state.needsCheck = !!state.receipt
      state.error = `서버에서 최종 승인 기록을 확인하지 못했습니다. 현재 상태: ${latest.status_label}. 승인 요청은 자동 재전송하지 않습니다.`
      return false
    }
    onConfirmed?.(latest)
    const next = matchFinalCompletion(latest, await completion(before.incident_id, { signal: controller.signal }))
    if (!current(mine)) return false
    const moved = await onCompleted?.({ capa: latest, completion: next, origin })
    if (!current(mine)) return false
    if (moved === false) throw new Error('다음 화면으로 이동하지 못했습니다')
    state.needsCheck = false
    return true
  }
  async function reconcile(before, mine, origin, prefix) {
    try { return await finish(before, mine, origin) }
    catch (error) {
      if (current(mine)) {
        state.needsCheck = true
        state.error = `${prefix} 서버 상태 재조회·이동을 완료하지 못했습니다. 작성 완료를 다시 누르면 조회만 재시도합니다. ${error.message || ''}`
      }
      return false
    }
  }
  async function complete() {
    if (!active || !isCurrent() || finalApprovalDisabled(state)) return false
    if (JSON.stringify(state.report) !== JSON.stringify(state.server.report)) {
      state.error = '이 단계에서 서버에 저장할 수 없는 본문 변경이 있습니다. 입력을 보존했으며 승인하지 않았습니다.'
      return false
    }
    const before = state.server, origin = context(), mine = ++generation
    controller = new AbortController()
    state.processing = true; state.error = ''
    try {
      if (state.needsCheck) return await reconcile(before, mine, origin, '이전 승인 결과를 확인하고 있습니다.')
      state.needsCheck = true
      const receipt = matchFinalReport(before, await approve(before.incident_id, { signal: controller.signal }))
      if (!current(mine)) return false
      if (!receipt.report_approved_at || receipt.status !== before.status) throw new Error('승인 응답의 승인 기록·사건 상태를 확인하지 못했습니다')
      state.receipt = receipt
      return await reconcile(before, mine, origin, '서버 승인 응답은 받았습니다.')
    } catch (error) {
      if (!current(mine)) return false
      if (![401, 403, 404, 422].includes(error.status)) {
        return await reconcile(before, mine, origin, error.status === 409 ? '승인 충돌 응답을 받았습니다.' : '승인 결과가 불명확합니다.')
      }
      state.needsCheck = false
      state.error = error.message || 'CAPA 보고서를 승인하지 못했습니다'
      return false
    } finally { if (current(mine)) state.processing = false }
  }
  return { complete, dispose }
}
