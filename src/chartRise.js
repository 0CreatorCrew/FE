// 차트가 한 줄에서 제 값으로 펴지는 움직임. 왼쪽 점부터 조금씩 늦게 출발하고, 용수철처럼 빠르게 다가가 튕기지 않고 멈춘다
export const RISE_SECONDS = 1.1
const STAGGER = 0.045
const SPAN = 0.7
const STIFF = 7.5
const END = 1 - (1 + STIFF) * Math.exp(-STIFF)

// seconds: 시작한 뒤 흐른 초, index: 왼쪽에서 몇 번째 점인지. 0(한 줄)에서 1(제 값) 사이를 돌려준다
export function riseAt(seconds, index) {
  if (seconds >= RISE_SECONDS) return 1
  const t = Math.min(1, Math.max(0, (seconds - Math.min(index, 8) * STAGGER) / SPAN))
  return Math.min(1, (1 - (1 + STIFF * t) * Math.exp(-STIFF * t)) / END)
}
