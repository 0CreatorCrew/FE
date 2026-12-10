// 공정 엔지니어 화면의 단계 줄. 품질 화면과 같은 네 단계를, 공정 엔지니어 쪽에서 아는 것만으로 정한다.
// kind: 'active'(지금 일탈), 'closed'(일탈 완료), 'ok'(일탈 없음), 그 밖(기록 없음). flow: 발생 보고서 승인, 조사 보고서 보냄
export const PROCESS_STAGE_TEXT = { done: '완료', current: '진행 중', wait: '예정', none: '해당 없음', unknown: '기록 없음' }
const LABELS = [['incident', '일탈 발생'], ['rca', 'RCA'], ['capa', 'CAPA'], ['complete', '일탈 완료']]
export function processStages(kind, flow = {}) {
  const all = (state) => LABELS.map(([id, label]) => ({ id, label, state }))
  if (kind === 'closed') return all('done')
  if (kind === 'ok') return all('none')
  if (kind !== 'active') return all('unknown')
  const states = !flow.confirmed ? ['current', 'wait', 'wait', 'wait'] : !flow.sent ? ['done', 'current', 'wait', 'wait'] : ['done', 'done', 'current', 'wait']
  return LABELS.map(([id, label], i) => ({ id, label, state: states[i] }))
}
