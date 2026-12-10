import { rcaCategory, rcaResultNotice } from './rcaReadContract'

const execution = result => JSON.stringify([result.incident_id, result.rca_id, result.rcaNo, result.batch, result.run?.run_id, result.run?.run_no, result.run?.status])
function check(signal) { if (signal?.aborted) throw signal.reason }
function checkRun(result, expected) {
  if (expected && (result.run?.run_id !== expected.run_id || result.run?.run_no !== expected.run_no || result.run?.status !== expected.status))
    throw Object.assign(new Error('완료된 RCA 실행과 조회 결과가 일치하지 않습니다. 결과를 다시 불러와 주세요.'), { code: 'rca_run_mismatch' })
}
export async function loadRcaRead(api, { id, category, expectedRun }, options) {
  if (category) rcaCategory(category)
  const result = await api.rcaResult(id, options)
  check(options.signal)
  checkRun(result, expectedRun)
  if (!category || rcaResultNotice(result)) return { result, evidence: null }
  const evidence = await api.rcaEvidence(id, category, result, options)
  check(options.signal)
  // 근거 응답에는 실행 ID가 없으므로 조회 전후 최신 실행이 바뀌면 결합하지 않는다.
  const latest = await api.rcaResult(id, options)
  check(options.signal)
  if (execution(latest) !== execution(result)) throw new Error('조회 중 RCA 실행이 변경됐습니다. 다시 불러와 주세요.')
  checkRun(latest, expectedRun)
  return { result, evidence }
}
