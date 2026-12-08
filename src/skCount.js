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
  seen.set(key, n)
  try { store()?.setItem(KEY + key, String(n)) } catch { /* 저장이 막힌 브라우저에서는 이번 방문 동안만 기억한다 */ }
}
