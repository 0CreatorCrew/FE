// 차트가 한 줄에서 제 모양으로 바뀌는 움직임. 한 줄을 바로 그리고(기다림 없음), 모든 점이 같은 때에 저마다의 값으로 간다.
// 용수철처럼 빠르게 다가가 튕기지 않고 멈춘다. 점이 많은 차트도 점이 차례로가 아니라 한꺼번에 움직인다
export const HOLD_SECONDS = 0
const SPAN = 0.8
export const RISE_SECONDS = HOLD_SECONDS + SPAN
const STIFF = 7.5
const END = 1 - (1 + STIFF) * Math.exp(-STIFF)

// seconds: 시작한 뒤 흐른 초. 0(한 줄)에서 1(제 값) 사이 어디에 있는지 돌려준다. 모든 점이 같은 값을 쓴다
export function riseAt(seconds) {
  if (seconds >= RISE_SECONDS) return 1
  const t = Math.min(1, Math.max(0, (seconds - HOLD_SECONDS) / SPAN))
  return Math.min(1, (1 - (1 + STIFF * t) * Math.exp(-STIFF * t)) / END)
}
