import { rcaIncidentId, RCA_RUN_STATUS, RCA_CATEGORIES, RCA_CELL_STATUS, RCA_REVIEW } from './rcaReadContract'

export const RCA_CONNECTION = { IDLE: 'idle', CONNECTING: 'connecting', CONNECTED: 'connected', RECONNECTING: 'reconnecting', FINISHED: 'finished', MISSING: 'missing', DENIED: 'denied', ERROR: 'error' }
export const RCA_RECONNECT_DELAYS = [3000, 6000, 12000]
export const RCA_PROGRESS_IDLE_MS = 45000
export const rcaTerminal = snapshot => !!snapshot && snapshot.run.status !== RCA_RUN_STATUS.RUNNING
export const rcaRunKey = run => JSON.stringify([run.run_id, run.run_no])
export function rcaProgressInvalid() {
  return Object.assign(new Error('RCA 진행 응답의 사건·실행·필드를 확인하지 못했습니다.'), { protocol: true })
}
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
const count = value => Number.isSafeInteger(value) && value >= 0
const optionalText = value => value == null || typeof value === 'string'
function validRun(run) {
  return run && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(run.run_id)
    && Number.isSafeInteger(run.run_no) && run.run_no > 0 && Object.values(RCA_RUN_STATUS).includes(run.status)
    && date(run.started_at) && (run.finished_at == null || date(run.finished_at))
}
function validCell(cell) {
  return cell && RCA_CATEGORIES.some(item => item.name === cell.category_6m) && RCA_CELL_STATUS.includes(cell.status)
    && (cell.review_status == null || RCA_REVIEW.includes(cell.review_status))
    && ['title', 'detail', 'cause_label'].every(key => optionalText(cell[key]))
}
export function readRcaProgress(body, id) {
  if (!body || body.incident_id !== rcaIncidentId(id) || !validRun(body.run)
    || !count(body.stage) || body.stage > 6 || typeof body.stage_label !== 'string'
    || !count(body.five_why_done) || !count(body.five_why_total) || body.five_why_done > body.five_why_total
    || !Array.isArray(body.six_m) || !body.six_m.every(validCell)
    || new Set(body.six_m.map(cell => cell.category_6m)).size !== body.six_m.length
    || !Array.isArray(body.steps) || !body.steps.every(step => step && count(step.stage) && typeof step.text === 'string' && date(step.at)
      && step.data && typeof step.data === 'object' && !Array.isArray(step.data))) throw rcaProgressInvalid()
  return body
}
export function rcaProgressTitle(snapshot) {
  return { [RCA_RUN_STATUS.RUNNING]: 'RCA Agent가 분석하는 중', [RCA_RUN_STATUS.DONE]: 'RCA 분석 완료',
    [RCA_RUN_STATUS.FAILED]: 'RCA 분석 실패', [RCA_RUN_STATUS.CANCELLED]: 'RCA 분석 취소' }[snapshot?.run.status] ?? ''
}
export function rcaProgressMessage(state) {
  if (state.connection === RCA_CONNECTION.MISSING) return '실행 기록 없음'
  if (state.connection === RCA_CONNECTION.RECONNECTING) return `진행 연결이 끊겼습니다. 기존 실행에 다시 연결합니다 (${state.reconnects}/${RCA_RECONNECT_DELAYS.length}).`
  if (state.connection === RCA_CONNECTION.ERROR && state.reconnects >= RCA_RECONNECT_DELAYS.length) return '진행 연결을 확인하지 못해 자동 재연결을 중단했습니다. 마지막 수신 상태를 표시합니다.'
  if (state.error) return state.error.message
  if (state.connection === RCA_CONNECTION.CONNECTING) return '기존 RCA 실행의 진행을 확인하는 중입니다.'
  return ''
}
