import { rcaProgressTitle } from './rcaProgressContract'
import { rcaResultNotice, RCA_RUN_STATUS } from './rcaReadContract'

export function yieldRcaIncident(card) {
  const id = card?.incident?.incident_id
  const rca = card?.workflow?.stages?.find(stage => stage.id === 'rca')
  return Number.isSafeInteger(id) && id > 0 && (card.incident.status === 'RCA 진행 중' || ['done', 'current'].includes(rca?.state)) ? id : null
}

// 결과·진행은 서버 사건/배치에 맞는 것만 카드에 결합한다. 수율·권한은 원래 카드 그대로 둔다.
export function withYieldRca(card, reader, enabled) {
  if (!card) return null
  const expected = yieldRcaIncident(card), snapshot = reader.progress.snapshot
  const matching = expected && snapshot?.incident_id === expected ? snapshot : null
  const result = reader.data?.result
  const valid = expected && result?.incident_id === expected && String(result.batch) === card.no
    && (result.focus?.product_code == null || String(result.focus.product_code) === card.code)
  const mismatch = result && !valid ? new Error('선택한 제품·배치·사건과 RCA 결과가 일치하지 않습니다.') : null
  const notice = matching && [RCA_RUN_STATUS.FAILED, RCA_RUN_STATUS.CANCELLED].includes(matching.run.status) ? rcaProgressTitle(matching) : valid ? rcaResultNotice(result) : ''
  const run = matching?.run ?? (valid ? result.run : null)
  const sameRun = !matching || result?.run?.run_id === run.run_id && result?.run?.run_no === run.run_no && result?.run?.status === run.status
  const done = valid && !notice && sameRun && (!matching || run.status === RCA_RUN_STATUS.DONE)
  return { ...card, reportIdentity: done ? { code: card.code, batch: card.no, docNo: result.rca_no } : null, result: done ? result : null, six: done ? result.six : (matching?.six_m ?? []).map(row => ({ ...row, m: row.category_6m, v: row.title, sub: row.detail })),
    rca: { expected: !!expected, run, snapshot: matching, connection: reader.progress.connection, reconnects: reader.progress.reconnects, loading: reader.loading, error: mismatch ?? reader.error ?? reader.progress.error,
      notice: !enabled ? '실제 RCA 조회 설정을 확인해 주세요.' : notice,
      running: run?.status === RCA_RUN_STATUS.RUNNING, steps: matching?.steps ?? (done ? result.steps : []) } }
}

export function yieldRcaExternal(card, envelope, owner) {
  const idle = { data: null, loading: false, error: null, progress: { snapshot: null, connection: 'idle', error: null, reconnects: 0 } }
  const id = yieldRcaIncident(card), source = envelope?.owner, identity = envelope?.identity
  if (!Number.isSafeInteger(owner?.personId) || owner.personId <= 0 || !['process', 'quality'].includes(owner.role) || !Number.isSafeInteger(owner.version) || owner.version < 0 || !source || source.personId !== owner.personId || source.role !== owner.role || source.version !== owner.version ||
      !id || identity?.incidentId !== id || identity.code !== card.code || identity.batch !== card.no || !envelope.remote?.progress) return idle
  return envelope.remote
}
