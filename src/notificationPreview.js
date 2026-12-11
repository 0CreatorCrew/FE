// 격리 견본: 실제 큐·읽음·목적지와 연결하지 않는다.
export const NOTIFICATION_PREVIEWS = [
  { type: '수율 일탈', title: '수율 일탈', text: '타정 수율이 하한 아래입니다.', yieldDetail: { processName: '타정', yieldPct: 96.506, yieldLowerLimit: 97.684, unit: '%' } },
  { type: '수율 이상', title: '이상 추세', text: '수율 자료를 확인해 주세요.' },
  { type: 'RCA 승인', title: 'RCA 보고서 승인 완료', text: '승인된 보고서를 확인해 주세요.' },
  { type: 'RCA 완료', title: 'RCA 보고서 승인 요청', text: '제출된 보고서를 확인해 주세요.', reviewRequestConfirmed: true },
  { type: 'RCA 완료', title: 'RCA 분석 완료', text: '분석 결과를 확인해 주세요.' },
  { revision: true, title: 'RCA 보고서 보완 요청', text: '검토 의견을 확인해 주세요.' },
  { type: '미지원 유형', title: '기록된 알림', text: '긴 알림 내용 '.repeat(40) },
  { type: 'RCA 보고서', title: 'RCA 보고서 작성 완료', text: '작성된 보고서를 확인해 주세요.' },
  { type: 'CAPA 완료', title: 'CAPA 분석 완료', text: 'CAPA 분석 결과를 확인해 주세요.' },
  { type: '유효성 평가', title: '유효성 평가 완료', text: '평가 결과를 확인해 주세요.' },
]
export function notificationPreviewItem(index, server) {
  const sample = NOTIFICATION_PREVIEWS[index]
  return { ...sample, id: `preview-${index}-${server}`, batch: '851', code: '13', docNo: '',
    ...(server ? { target: { batchNo: '851', processName: '타정' } } : {}),
    ...(sample.yieldDetail && !server ? { yield: sample.yieldDetail.yieldPct, limit: sample.yieldDetail.yieldLowerLimit, yieldDetail: undefined } : {}) }
}
