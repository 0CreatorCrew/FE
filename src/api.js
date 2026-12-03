// 화면이 자료를 받는 유일한 곳. 화면은 이 파일의 함수만 부르고, 자료 파일(src/data)이나 fetch를 직접 쓰지 않는다.
// 함수마다 서버 호출(real)과 가짜 응답(mock)이 짝으로 있다. 백엔드에 주소가 생기면 .env의 VITE_API_REAL에 그 이름을 더한다.
//   VITE_API_REAL=monitoring,batchCase   그 둘만 서버에서 받는다
//   VITE_API_REAL=all                     전부 서버에서 받는다
// 가짜 응답도 서버처럼 늦게 오고, 서버가 줄 모양 그대로 준다. 화면은 둘을 구분하지 못한다.
import { ref } from 'vue'
import { http } from './http'

const REAL = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map((s) => s.trim()).filter(Boolean))
const wait = (value, ms = 700) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))

const load = {
  monitoring: () => Promise.all([import('./data/yieldRuns.json'), import('./data/monitoring')]),
  rca: () => import('./data/rca'),
  notifications: () => import('./data/notifications'),
  batchCase: () => import('./data/batchCase'),
}

// 없는 것(404)은 실패가 아니라 "자료 없음"이다. 화면은 null을 받는다.
const orNull = (promise) => promise.catch((e) => (e.status === 404 ? null : Promise.reject(e)))

// 서버 주소. 백엔드에 아직 없는 주소라 팀과 맞춰야 하는 제안이다. 정해지면 여기만 고친다.
const real = {
  monitoring: () => http.get('/yield/overview'),
  rca: (batch) => orNull(http.get(`/batches/${batch}/rca`)),
  notifications: () => http.get('/notifications'),
  batchCase: (batch) => orNull(http.get(`/batches/${batch}`)),
}

const mock = {
  monitoring: async () => {
    const [{ default: products }, m] = await load.monitoring()
    return wait({ pipeline: m.pipeline, stageNames: m.stageNames, twin: m.twin, activeDeviations: m.activeDeviations, metrics: m.metrics, products })
  },
  rca: async (batch) => wait((await load.rca()).rca[batch] ?? null),
  notifications: async () => wait((await load.notifications()).notifications, 500),
  batchCase: async (batch) => wait((await load.batchCase()).batchCase[batch] ?? null, 450),
}

export const api = Object.fromEntries(Object.keys(mock).map((name) => [name, REAL.has('all') || REAL.has(name) ? real[name] : mock[name]]))

// 부르는 동안 loading이 true라서 화면이 스켈레톤을 보여 준다.
export function useLoad(fn) {
  const data = ref(null)
  const loading = ref(true)
  const error = ref(null) // 실패하면 스켈레톤을 멈추고 화면이 이 값을 본다
  const run = async () => {
    loading.value = true
    error.value = null
    try {
      data.value = await fn()
    } catch (e) {
      error.value = e
      data.value = null
    }
    loading.value = false
  }
  run()
  return { data, loading, error, reload: run }
}
