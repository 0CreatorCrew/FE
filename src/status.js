// 상태 글자를 색 계열로 바꾼다. 모든 화면의 상태 칩이 이 규칙 하나를 쓴다.
// 상태값은 팀 댓글의 목록을 따른다:
// 발생보고서 작성 중 / 발생보고서 확인 중 / RCA 진행 중 / RCA 보고서 검토 중 /
// CAPA 진행 중 / CAPA 보고서 작성 중 / 완료보고서 작성 중 / 완료
// 조사 보고서는 Agent가 초안을 쓰므로 "RCA 보고서 작성 중"은 두지 않는다. 보내기 전과 뒤는 담당자로 구분한다.
export const INCIDENT_KIND = { DEVIATION: 'deviation', TREND: 'trend' }

export const RCA_REVISION_STATUS = { NEEDED: '보완 필요', EDITING: '수정 중', REVIEW: '재검토 중', SUBMITTED: '재제출 완료', GENERATING: 'Agent 보완 중' }

export const STATUSES = [
  '발생보고서 작성 중',
  '발생보고서 확인 중',
  'RCA 진행 중',
  'RCA 보고서 검토 중',
  RCA_REVISION_STATUS.NEEDED,
  RCA_REVISION_STATUS.EDITING,
  RCA_REVISION_STATUS.REVIEW,
  'CAPA 진행 중',
  'CAPA 보고서 작성 중',
  '완료보고서 작성 중',
  '완료',
]

// draft 사람이 쓰는 중(회색) / review 사람이 살펴보는 중(파랑) / run Agent가 도는 중(파랑, 점이 깜빡임) / wait 확인을 기다림(호박색) / done 끝남(초록)
export function statusTone(text = '') {
  if (/예정/.test(text)) return 'plan'
  if (/작성 중|제안/.test(text)) return 'draft'
  if (/진행 중|분석 중/.test(text)) return 'review live'
  if (/확인 중|검토/.test(text)) return 'review'
  if (/대기|미확인/.test(text)) return 'wait'
  if (/완료|마쳤|보냈|승인했/.test(text)) return 'done'
  return 'draft'
}
