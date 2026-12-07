// 화면이 자료를 받는 유일한 곳. 화면은 이 파일의 함수만 부르고, 자료 파일(src/data)이나 fetch를 직접 쓰지 않는다.
// 함수마다 서버 호출(real)과 가짜 응답(mock)이 짝으로 있다. 백엔드에 주소가 생기면 .env의 VITE_API_REAL에 그 이름을 더한다.
//   VITE_API_REAL=monitoring,batchCase   그 둘만 서버에서 받는다
//   VITE_API_REAL=all                     전부 서버에서 받는다
// 가짜 응답도 서버처럼 늦게 오고, 서버가 줄 모양 그대로 준다. 화면은 둘을 구분하지 못한다.
import { ref } from 'vue'
import { http } from './http'
import { flow } from './flow'
import { agent } from './agent'

const REAL = new Set(
  (import.meta.env.VITE_API_REAL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)
const wait = (value, ms = 700) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))

const load = {
  monitoring: () => Promise.all([import('./data/yieldRuns.json'), import('./data/monitoring')]),
  sources: () => import('./data/sources'),
  rca: () => import('./data/rca'),
  reports: () => import('./data/reports'),
  notifications: () => import('./data/notifications'),
  rcaRuns: () => import('./data/rcaRuns'),
  batchCase: () => import('./data/batchCase'),
  chat: () => Promise.all([import('./chatData'), import('./data/chat')]),
}

// 없는 것(404)은 실패가 아니라 "자료 없음"이다. 화면은 null을 받는다.
const orNull = (promise) => promise.catch((e) => (e.status === 404 ? null : Promise.reject(e)))

// 서버 주소. 백엔드에 아직 없는 주소라 팀과 맞춰야 하는 제안이다. 정해지면 여기만 고친다.
const real = {
  monitoring: () => http.get('/yield/overview'),
  notifications: () => http.get('/notifications'),
  batchCase: (batch) => orNull(http.get(`/batches/${batch}`)),
  rca: (batch) => orNull(http.get(`/batches/${batch}/rca`)),
  rcaSources: (batch) => orNull(http.get(`/batches/${batch}/rca/sources`)),
  rcaRuns: () => http.get('/rca-runs'),
  reportList: () => http.get('/reports'),
  incidentReport: (batch) => orNull(http.get(`/batches/${batch}/incident-report`)),
  rcaReport: (batch) => orNull(http.get(`/batches/${batch}/rca-report`)),
  ask: (question) => http.post('/ask', { question }),
}

const mock = {
  monitoring: async () => {
    const [{ default: products }, m] = await load.monitoring()
    return wait({ activeDeviations: m.activeDeviations, products })
  },
  notifications: async () => wait((await load.notifications()).notifications, 500),
  batchCase: async (batch) => wait((await load.batchCase()).batchCase[batch] ?? null, 450),
  rca: async (batch) => wait((await load.rca()).rca[batch] ?? null),
  rcaSources: async (batch) => wait((await load.sources()).sources[batch] ?? null),
  rcaRuns: async () => wait((await load.rcaRuns()).rcaRuns, 500),
  // 승인하고 분석이 끝나면 서버의 목록도 바뀐다. 가짜 응답은 그 변화를 흐름 상태로 흉내 낸다
  reportList: async () => {
    const m = await load.reports()
    return wait({ ...m.reportList, rows: m.liveReportRows(flow) })
  },
  incidentReport: async (batch) => wait((await load.reports()).incidentReport[batch] ?? null),
  rcaReport: async (batch) => wait((await load.reports()).rcaReport[batch] ?? null),
  // 답의 모양은 { text, sources, link, no_answer }. 배치 번호와 제품은 레크 자료에서, 그 밖은 Batch 851 이야기에서 찾는다
  ask: async (question) => {
    const [records, story] = await load.chat()
    return wait(records.lookup(question) ?? story.storyAnswer(question, { flow, agent }), 400)
  },
}

export const api = Object.fromEntries(Object.keys(mock).map((name) => [name, REAL.has('all') || REAL.has(name) ? real[name] : mock[name]]))

// 부르는 동안 loading이 true라서 화면이 스켈레톤을 보여 준다.
export function useLoad(fn) {
  const data = ref(null)
  const loading = ref(true)
  const error = ref(null) // 실패하면 스켈레톤을 멈추고 화면이 이 값을 본다
  let turn = 0 // 다시 부르면 앞 요청의 늦은 응답은 버린다
  const run = async () => {
    const mine = ++turn
    loading.value = true
    error.value = null
    try {
      const got = await fn()
      if (mine !== turn) return
      data.value = got
    } catch (e) {
      if (mine !== turn) return
      error.value = e
      data.value = null
    }
    loading.value = false
  }
  run()
  return { data, loading, error, reload: run }
}
