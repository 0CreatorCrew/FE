// 공정 엔지니어 화면의 단계 줄. 품질 화면과 같은 네 단계 가운데, 지금까지 생긴 단계만 돌려준다(아직 오지 않은 단계는 줄에 없다).
// kind: 'active'(지금 일탈)일 때만 단계 줄이 있다. 끝난 배치와 일탈이 없는 배치는 요약만 보이고 단계 줄은 없다. flow: 발생 보고서 승인, 조사 보고서 보냄
const LABELS = { incident: '일탈 발생', rca: 'RCA', capa: 'CAPA' }
const stage = (id, state) => ({ id, label: LABELS[id], state })
export function processStages(kind, flow = {}) {
  if (kind !== 'active') return []
  if (!flow.confirmed) return [stage('incident', 'current')]
  if (!flow.sent) return [stage('incident', 'done'), stage('rca', 'current')]
  return [stage('incident', 'done'), stage('rca', 'done'), stage('capa', 'current')]
}
