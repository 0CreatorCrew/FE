import { REAL_AUTH } from './authConfig'

const OWNER_KEY = 'yield-auth-business-owner'
export function createBusinessStorage(storage, real, owner) {
  const keyFor = (key) => real ? `yield-user:${owner ?? 'anonymous'}:${key}` : key
  return {
    getItem: (key) => storage.getItem(keyFor(key)),
    setItem: (key, value) => storage.setItem(keyFor(key), value),
    removeItem: (key) => storage.removeItem(keyFor(key)),
  }
}
export function businessOwner() {
  try { return sessionStorage.getItem(OWNER_KEY) } catch { return null }
}
export function selectBusinessOwner(personId) {
  sessionStorage.setItem(OWNER_KEY, String(personId))
}
// 계정을 바꾸면 다시 불러온다. 늦은 처리도 이전 사용자 영역에만 쓴다.
const owner = businessOwner()
export const businessStorage = createBusinessStorage({
  getItem: (key) => sessionStorage.getItem(key),
  setItem: (key, value) => sessionStorage.setItem(key, value),
  removeItem: (key) => sessionStorage.removeItem(key),
}, REAL_AUTH, owner)
