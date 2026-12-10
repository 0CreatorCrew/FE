// 용수철 한 걸음. 값 x가 목표 1로 튕기며 다가간다. 세게 당겨(stiffness) 빨리 펴지고, 덜 잡아(damping) 한 번 넘쳤다가 천천히 가라앉는다.
// dt는 초. 큰 dt는 잘게 나눠 풀어야 값이 튀지 않는다
export const SPRING = { stiffness: 150, damping: 12 }

export function springStep(state, dt, { stiffness, damping } = SPRING, target = 1) {
  let { x, v } = state
  const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps
  for (let i = 0; i < steps; i++) {
    v += (-stiffness * (x - target) - damping * v) * h
    x += v * h
  }
  return { x, v }
}

// 거의 멈췄는가
export const springDone = (state, target = 1) => Math.abs(state.x - target) < 0.001 && Math.abs(state.v) < 0.01
