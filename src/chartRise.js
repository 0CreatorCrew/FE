// 차트가 한 줄에서 제 모양으로 바뀌는 움직임. 한 줄을 바로 그리고(기다림 없음), 점 하나하나가 왼쪽부터 차례로 제 값으로 간다.
// 점마다 용수철처럼 빠르게 다가가 튕기지 않고 멈춘다. 점이 많아도 맨 끝 점이 너무 늦지 않게, 차례 간격의 합은 SPREAD를 넘지 않는다
export const HOLD_SECONDS = 0
const SPAN = 0.6
const GAP = 0.07
const SPREAD = 0.6
export const RISE_SECONDS = HOLD_SECONDS + SPREAD + SPAN
const STIFF = 7.5
const END = 1 - (1 + STIFF) * Math.exp(-STIFF)

// 점이 count개인 선의 움직임이 모두 끝나는 때(초). 고리는 여기까지만 돈다(끝난 뒤 헛돌지 않게)
export const riseEnd = (count = 1) => HOLD_SECONDS + riseDelay(count - 1, count) + SPAN

// index번째 점이 움직이기 시작하는 때(초). count는 그 선의 점 수
export function riseDelay(index = 0, count = 1) {
  if (count <= 1) return 0
  return Math.min(GAP * (count - 1), SPREAD) * (index / (count - 1))
}

// 수율 차트(실시간, 과거 이력)는 점의 차례를 넘겨 차례로 움직이고, 인자 차트와 수율 막대는 차례 없이 불러 모든 점이 같은 때에 움직인다
// seconds: 시작한 뒤 흐른 초. index번째 점이 0(한 줄)에서 1(제 값) 사이 어디에 있는지 돌려준다
export function riseAt(seconds, index = 0, count = 1) {
  if (seconds >= RISE_SECONDS) return 1
  const t = Math.min(1, Math.max(0, (seconds - HOLD_SECONDS - riseDelay(index, count)) / SPAN))
  return Math.min(1, (1 - (1 + STIFF * t) * Math.exp(-STIFF * t)) / END)
}
