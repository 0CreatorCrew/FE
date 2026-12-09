import { canApproveRcaReport } from './rcaReportData'
import { ROLE } from './role'

// 고정 BE의 업무 단계이며 CAPA 실행 상태를 대신하지 않는다.
const APPROVED_STAGES = ['CAPA 보고서 작성 중', 'CAPA 진행 중', '완료보고서 작성 중', '완료']
export const rcaApprovalReflected = report => APPROVED_STAGES.includes(report?.serverRcaReport?.status) &&
  report.serverRcaReport.can_approve === false && report.serverRcaReport.can_edit === false && report.serverRcaReport.can_submit === false
export function assertApprovalProgress(before, after) {
  const previous = APPROVED_STAGES.indexOf(before?.serverRcaReport?.status), next = APPROVED_STAGES.indexOf(after?.serverRcaReport?.status)
  if (previous >= 0 && next < previous) throw new Error('승인 이후 확인한 상태와 최신 조회가 다릅니다. 확인된 문서를 유지합니다.')
}
export const emptyRcaApproval = () => ({ approving: false, postingOperation: null, approvalReceipt: null, approvalAttempted: false, capaChecking: false, capaStatus: 'idle', capa: null, capaError: '' })
export function assertApprovalCapa(report, capa) {
  const plan = capa?.sections?.plan, document = report.serverRcaReport.documents.find(item => item.kind === 'capa')
  if (!rcaApprovalReflected(report) || capa?.incident_id !== report.incidentId || !Number.isSafeInteger(capa.capa_id) || capa.capa_id <= 0 || !capa.capa_no ||
      plan?.capa_no !== capa.capa_no || plan.rca_no !== report.docNo || plan.incident_no !== report.incidentNo ||
      plan.product_code !== report.code || plan.batch_no !== report.batch || document?.document_no != null && document.document_no !== capa.capa_no) {
    throw new Error('같은 사건의 CAPA 문서 식별자를 확인하지 못했습니다')
  }
  return capa
}
export function rcaApprovalNotice(state) {
  if (state.uncertain === 'approve') return `승인 요청 처리 여부는 미확정입니다. ${rcaApprovalReflected(state.report) ? '서버에서 RCA 승인 이후 상태는 확인했습니다.' : '확인된 보고서를 유지합니다.'} 승인 요청을 자동 반복하지 않습니다.`
  if (state.approvalReceipt) return 'RCA 승인 응답을 확인했습니다. CAPA 생성 또는 분석 성공은 별도로 확인해야 합니다.'
  return ''
}
export function rcaApprovalCapaNotice(state) {
  return ({ waiting: 'CAPA 보고서가 아직 조회되지 않습니다. 생성 여부와 실행 상태는 확인되지 않았습니다.', ready: '같은 사건의 CAPA 보고서를 조회했습니다.',
    error: `CAPA 보고서를 조회하지 못했습니다. RCA 승인 상태와 별개이며 분석 실패를 뜻하지 않습니다. ${state.capaError}` })[state.capaStatus] ?? ''
}
const approvalError = error => ({ 401: '로그인 상태를 다시 확인해 주세요.', 403: '현재 담당 QA 승인 권한이 없습니다.', 404: '승인 대상 사건 또는 RCA 보고서를 찾지 못했습니다.',
  409: '서버의 보고서 상태가 변경되었습니다.', 422: '서버의 승인 조건을 확인해 주세요.' })[error.status] ?? '승인 요청 처리 여부가 미확정입니다.'
const uncertainWrite = error => !error.status || error.status === 408 || error.status >= 500 || error.status >= 200 && error.status < 300 || error.writeUncertain

export function createRcaApprovalActions(state, api, hooks) {
  let pending = null
  const { session, current, capture, base, options, refresh, reconcile, invalidate } = hooks
  const allowed = () => current(capture()) && canApproveRcaReport(base(), session()) && !state.blocked && !state.uncertain && !state.loading && !state.saving && !state.submitting && !state.capaChecking
  function reset() { pending = null }
  async function probeCapa(mine) {
    if (!current(mine) || !rcaApprovalReflected(base()) || session().actor !== ROLE.QUALITY) return null
    state.capaChecking = true; state.capaStatus = 'idle'; state.capa = null; state.capaError = ''
    try {
      const capa = await api.capaReport(base().incidentId, options())
      if (!current(mine)) return null
      state.capa = assertApprovalCapa(base(), capa); state.capaStatus = 'ready'
      return capa
    } catch (error) {
      if (current(mine)) { state.capaStatus = error.status === 404 ? 'waiting' : 'error'; state.capaError = error.status === 404 ? '' : '현재 CAPA 문서를 확인할 수 없습니다.' }
      return null
    } finally { if (current(mine)) state.capaChecking = false }
  }
  async function confirm(mine) {
    const report = await refresh(mine)
    if (!current(mine) || !report) return null
    if (rcaApprovalReflected(report)) { invalidate(); await probeCapa(mine) }
    return report
  }
  async function perform(mine) {
    let posted = false
    try {
      const latest = await refresh(mine)
      if (!current(mine) || !latest) return null
      if (!canApproveRcaReport(latest, session())) {
        state.notice = '최신 보고서의 승인 권한과 상태를 반영했습니다.'
        if (rcaApprovalReflected(latest)) await probeCapa(mine)
        return null
      }
      state.posting = true; state.postingOperation = 'approve'; state.approvalAttempted = true; posted = true
      const receipt = await api.approveServerRcaReport(latest, options())
      if (!current(mine)) return null
      if (!rcaApprovalReflected(receipt)) throw Object.assign(new Error('승인 응답 상태를 확인하지 못했습니다'), { writeUncertain: true })
      state.approvalReceipt = receipt; reconcile(receipt); invalidate()
      state.posting = false; state.postingOperation = null
      await confirm(mine)
      return receipt
    } catch (error) { return handleError(error, mine, posted) }
    finally { if (current(mine)) { state.posting = false; state.postingOperation = null } }
  }
  async function handleError(error, mine, posted) {
    if (!current(mine)) return null
    state.error = state.approvalReceipt ? 'RCA 승인 응답은 확인했지만 최신 보고서를 조회하지 못했습니다.' : approvalError(error)
    if (!posted) { if ([401, 403, 404, 409].includes(error.status)) state.blocked = true; return null }
    state.blocked = true
    if (!state.approvalReceipt && uncertainWrite(error)) state.uncertain = 'approve'
    // 콜백/통신 오류여도 승인 커밋은 남을 수 있다. POST 대신 한 번 GET만 한다.
    if (!state.approvalReceipt) {
      try { await confirm(mine) } catch { /* 확인된 문서·미확정·오류를 유지한다. */ }
    }
    return null
  }
  function approve() {
    if (pending) return pending
    if (!allowed() || state.approving || state.dirty) return Promise.resolve(null)
    const mine = capture()
    state.approving = true; state.error = ''; state.notice = ''
    const task = perform(mine)
    pending = task
    task.finally(() => { if (current(mine) && pending === task) { pending = null; state.approving = false } }).catch(() => {})
    return task
  }
  return { approve, reset }
}
