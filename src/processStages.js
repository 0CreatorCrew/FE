// 공정 엔지니어 화면의 단계 줄. 품질 화면과 같은 네 단계 가운데, 지금까지 생긴 단계만 돌려준다(아직 오지 않은 단계는 줄에 없다).
// kind: 'active'(지금 일탈), 'closed'(일탈 완료), 그 밖(일탈 없음 또는 기록 없음: 단계 줄 없음). flow: 발생 보고서 승인, 조사 보고서 보냄
export const PROCESS_STAGE_TEXT = { done: '완료', current: '진행 중' }
const LABELS = { incident: '일탈 발생', rca: 'RCA', capa: 'CAPA', complete: '일탈 완료' }
const stage = (id, state) => ({ id, label: LABELS[id], state })
export function processStages(kind, flow = {}) {
  if (kind === 'closed') return Object.keys(LABELS).map((id) => stage(id, 'done'))
  if (kind !== 'active') return []
  if (!flow.confirmed) return [stage('incident', 'current')]
  if (!flow.sent) return [stage('incident', 'done'), stage('rca', 'current')]
  return [stage('incident', 'done'), stage('rca', 'done'), stage('capa', 'current')]
}
