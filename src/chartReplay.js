// 수율 그래프가 펴지는 움직임을 언제 다시 보여 줄지.
// 다른 화면에서 들어올 때와 제품, 달, 기간을 바꿀 때만 새로 편다. 같은 화면에서 승인하거나 자료를 다시 받을 때는 펴지 않는다.
// 전면 알림에서 "지금 확인하기"를 누르면 한 번 더 편다. 알림 창에 가려 처음 움직임을 보지 못했기 때문이다.
import { reactive } from 'vue'

export const chartReplay = reactive({ asked: 0, played: null })
export const askChartReplay = () => { chartReplay.asked++ }
// 이 열쇠(화면 주소, 제품, 달, 기간)로 아직 펴지 않았으면 true를 돌려주고 폈다고 적는다
export function shouldPlayChart(key) {
  if (chartReplay.played === key) return false
  chartReplay.played = key
  return true
}
// 화면을 떠날 때 부른다. 같은 주소에서 화면만 다시 만들어진 것이면 지우지 않는다
export function leaveChart(leftPath, nowPath) {
  if (leftPath !== nowPath) chartReplay.played = null
}
