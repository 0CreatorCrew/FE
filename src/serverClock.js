import { ref } from 'vue'

const serverTime = ref(null)
let receivedAt = 0
export function receiveServerTime(value) {
  const timestamp = typeof value === 'string' ? Date.parse(value) : NaN
  if (!Number.isFinite(timestamp)) return
  serverTime.value = timestamp
  receivedAt = performance.now()
}
export function currentServerTime() {
  return serverTime.value === null ? null : serverTime.value + performance.now() - receivedAt
}
