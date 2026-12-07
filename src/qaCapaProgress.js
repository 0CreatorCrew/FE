import { CAPA_STATE } from './qaCapa'
import { capaCauses, capaDisplayPlan } from './qaCapaView'

// 사건별 응답의 진행률만 표시로 바꾼다. 공정 RCA 실행이나 CAPA 저장 상태는 바꾸지 않는다.
export function capaAnalysisProgress(record) {
  const running = [CAPA_STATE.STARTING, CAPA_STATE.RUNNING].includes(record.status)
  const done = [CAPA_STATE.READY, CAPA_STATE.ACTIVE].includes(record.status)
  const plan = capaDisplayPlan(record)
  const steps = plan?.steps ?? []
  const progressByCause = new Map((plan?.progress ?? []).map((cause) => [cause.id, cause]))
  const causes = capaCauses(record).map((cause) => ({ ...progressByCause.get(cause.id), ...cause }))
  const progress = Number.isFinite(record.progress) ? Math.max(0, Math.min(1, record.progress)) : 0
  const at = done ? steps.length : record.status === CAPA_STATE.RUNNING ? Math.min(steps.length - 1, Math.floor(progress * steps.length)) : 0
  // 자료 확인 뒤 원인별 분석, 마지막 근거 정리 순서다. 원인 카드 수는 받은 자료를 따른다.
  const causeStep = Math.max(0, steps.length - 2)
  const causeAt = record.status === CAPA_STATE.RUNNING ? Math.floor(Math.max(0, progress * steps.length - causeStep) * causes.length) : 0
  const current = record.status === CAPA_STATE.STARTING ? '분석 요청 확인 중' : (steps[at] ?? '')
  return {
    running,
    orb: running ? ['connecting', 'solving', 'solving', 'breathing'][Math.min(Math.max(at, 0), 3)] : 'working',
    current: running && at === causeStep && causes.length ? `${current} · ${Math.min(causes.length, causeAt + 1)} / ${causes.length}` : current,
    logs: done || running ? steps.slice(0, at).map((text, id) => ({ id, text })) : [],
    causes: causes.map((cause, index) => {
      const completed = done || (record.status === CAPA_STATE.RUNNING && at > causeStep) || (at === causeStep && index < causeAt)
      const busy = record.status === CAPA_STATE.RUNNING && at === causeStep && index === causeAt
      return {
        ...cause,
        tone: cause.missing ? 'wait' : completed ? 'done' : busy ? 'busy' : 'wait',
        status: cause.missing ? '자료 없음' : completed ? '확인 완료' : busy ? '분석 중' : '대기',
      }
    }),
  }
}
