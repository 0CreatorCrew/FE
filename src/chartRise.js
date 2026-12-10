// 차트가 한 줄에서 제 모양으로 바뀌는 움직임. 먼저 한 줄이 떠오르고(HOLD), 이어서 모든 점이 함께 제 값으로 간다.
// 용수철처럼 빠르게 다가가 튕기지 않고 멈춘다
export const HOLD_SECONDS = 0.35
const SPAN = 0.8
export const RISE_SECONDS = HOLD_SECONDS + SPAN
const STIFF = 7.5
const END = 1 - (1 + STIFF) * Math.exp(-STIFF)

// seconds: 시작한 뒤 흐른 초. 0(한 줄)에서 1(제 모양) 사이를 돌려준다
export function riseAt(seconds) {
  if (seconds >= RISE_SECONDS) return 1
  const t = Math.min(1, Math.max(0, (seconds - HOLD_SECONDS) / SPAN))
  return Math.min(1, (1 - (1 + STIFF * t) * Math.exp(-STIFF * t)) / END)
}
