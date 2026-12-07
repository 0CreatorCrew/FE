// 알림 센터의 데이터 (Batch 851 이야기).
// kind: 'deviation' 수율 일탈(빨강 세모) / 'trend' 이상 추세(노랑 세모). to: 눌렀을 때 가는 화면.
// 한 배치의 알람은 하나로 묶는다. 같은 배치에서 더 온 알람은 more에 줄로 붙는다.
import { INCIDENT_KIND } from '../status'

export const notifications = [
  {
    id: 'n-851',
    kind: INCIDENT_KIND.DEVIATION,
    code: 13,
    unread: true,
    batch: 851,
    yield: 96.506,
    limit: 97.684,
    recent: [98.58, 98.96, 98.86, 97.82], // Batch 835, 836, 837, 850의 타정 수율
    title: '수율 일탈, Batch 851',
    time: '방금',
    day: '오늘',
    text: '타정 수율이 하한 아래',
    more: [],
    action: '수율 대시보드에서 보기',
    to: '/monitoring?batch=851',
  },
  {
    id: 'n-850',
    kind: INCIDENT_KIND.TREND,
    code: 13,
    batch: 850,
    yield: 97.822,
    limit: 97.684,
    recent: [99.05, 98.58, 98.96, 98.86], // Batch 834, 835, 836, 837의 타정 수율
    title: '이상 추세, Batch 850',
    time: '어제 오후 12:00',
    day: '어제',
    text: '타정 수율이 하한에 가까움',
    more: [],
    action: '수율 대시보드에서 보기',
    to: '/monitoring?batch=850',
  },
]
