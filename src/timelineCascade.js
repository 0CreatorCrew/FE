// 타임라인의 표시와 선을 차례로 채우는 순서. 단계 index의 표시와 그 아래 선이 몇 초 늦게 바뀌는지를 준다.
// active는 지금 채워진 마지막 단계, prev는 바로 앞에 채워져 있던 마지막 단계(없으면 null).
// 늘어날 때는 앞의 끝에서 아래로, 줄어들 때는 앞의 끝에서 위로 번진다
export const DOT_SECONDS = 0.12
export const LINE_SECONDS = 0.15
const STAGGER = 0.08
const LINE_OFFSET = 0.04
const round = (seconds) => Math.round(seconds * 100) / 100

export function cascadeDelays(index, active, prev) {
  const a = active ?? -1
  const p = prev ?? -1
  if (a > p) {
    if (p < 0) return { dot: round(index * STAGGER), line: round(index * STAGGER + LINE_OFFSET) }
    return { dot: index > p ? round((index - p) * STAGGER) : 0, line: index > p ? round((index - p) * STAGGER + LINE_OFFSET) : 0 }
  }
  if (a < p) {
    return {
      dot: index <= p && index > a ? round((p - index) * STAGGER) : 0,
      line: index >= Math.max(a, 0) && index < p ? round((p - 1 - index) * STAGGER + LINE_OFFSET) : 0,
    }
  }
  return { dot: 0, line: 0 }
}

// 단계 index의 표시가 채워졌는가, 그 아래 선이 채워졌는가
export const cascadeFilled = (index, active) => ({ dot: active != null && index <= active, line: active != null && index < active })
