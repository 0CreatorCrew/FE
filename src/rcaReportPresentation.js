// 분석 실행 완료와 QA 보고서 승인은 별개다. 확정된 보고서 승인·업무 단계만 사용한다.
export function rcaDashboardReportPrimary(card) {
  return !(card?.workflow?.stages?.some(stage => stage.id === 'rca' && stage.state === 'done') || card?.rcaWorkflow?.approved === true)
}
