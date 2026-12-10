// SSE·focus·업무 갱신은 합치되 사용자 조건 변경은 기존 로더의 취소 경로를 바로 쓴다.
const MERGE_MS = 50
const keyOf = owner => owner ? JSON.stringify([owner.personId, owner.role, owner.version]) : null
export function createReportQueryRefresh(load, identity, query) {
  let running = null, timer = null, pending = false, generation = 0, disposed = false
  function reset() { ++generation; clearTimeout(timer); timer = null; pending = false; running = null }
  function schedule(owner) {
    if (timer || disposed) return
    const mine = generation
    timer = setTimeout(() => {
      timer = null
      if (mine === generation && owner === keyOf(identity())) void start(true)
      else pending = false
    }, MERGE_MS)
  }
  function refresh() {
    const owner = keyOf(identity())
    if (disposed || !owner) return
    pending = true
    if (!running) schedule(owner)
  }
  function start(quiet = false) {
    const owner = keyOf(identity()), key = owner + JSON.stringify(query())
    if (disposed || !owner) return Promise.resolve()
    if (!quiet && running?.key === key) return running.promise
    clearTimeout(timer); timer = null; pending = false
    const mine = generation, job = { owner, key, promise: null }
    running = job
    try { job.promise = Promise.resolve(load(quiet)) }
    catch (error) { job.promise = Promise.reject(error) }
    job.promise = job.promise.finally(() => {
      if (mine !== generation || running !== job) return
      running = null
      if (pending && owner === keyOf(identity())) schedule(owner)
    })
    job.promise.catch(() => {})
    return job.promise
  }
  return { load: () => start(false), refresh, reset, dispose() { disposed = true; reset() } }
}
