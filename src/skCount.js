import { computed, ref, watch } from 'vue'

// 스켈레톤 줄 수. 지난번에 본 줄 수를 기억해 두었다가 다음에 같은 수만큼 그린다(자료가 들어올 때 높이가 튀지 않게).
const KEY = 'sk-count:', MAX = 8
const seen = new Map()
const store = () => { try { return globalThis.sessionStorage } catch { return null } }

export function skCount(key, fallback, max = MAX) {
  if (seen.has(key)) return seen.get(key)
  let kept = 0
  try { kept = Number(store()?.getItem(KEY + key)) } catch { /* 읽지 못하면 넘겨준 수를 쓴다 */ }
  return kept >= 1 && kept <= max ? kept : fallback
}

export function skSeen(key, count, max = MAX) {
  if (!Number.isInteger(count) || count < 1) return
  const n = Math.min(count, max)
  // 같은 값을 다시 적지 않는다(크기 감시가 자주 불러도 저장소 쓰기가 늘지 않게)
  if (seen.get(key) === n) return
  seen.set(key, n)
  try { store()?.setItem(KEY + key, String(n)) } catch { /* 저장이 막힌 브라우저에서는 이번 방문 동안만 기억한다 */ }
}

// 한 화면이 자료를 여러 번에 나눠 받을 때, 처음에는 모두 다 온 뒤에만 스켈레톤을 걷는다(조각마다 따로 걷히면 화면이 여러 번 바뀐다).
// pending은 아직 받는 것이 하나라도 있으면 참을 돌려준다. 한번 다 왔으면 거짓으로 남고, 그 뒤의 다시 받기는 그 조각의 스켈레톤만 다룬다
// late: 화면을 한 번 그린 뒤에 본다. 자료가 온 그 순간에 다른 감시가 이어서 받을 것을 정하는 경우(주소의 배치를 펼치는 일)에 쓴다
export function skAllIn(pending, { late = false } = {}) {
  const done = ref(false)
  watch(pending, (waiting) => { if (!waiting) done.value = true }, { immediate: true, flush: late ? 'post' : 'pre' })
  return computed(() => !done.value)
}
