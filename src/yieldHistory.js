// 과거 이력 조회의 가짜 응답. 서버가 할 일(제품과 기간으로 끝난 연속 생산을 골라 세는 것)을 그대로 한다.
// from을 비우면 그 제품의 첫 기록부터 준다. 응답의 from에는 실제로 쓴 시작 날짜가 담긴다.
const day = (s) => s.slice(0, 10)
const finished = (r) => r.batches.every((b) => b.state === 'done')

export function pickHistory(products, { code, from, to } = {}) {
  const product = products?.[code]
  if (!product) return { code: String(code ?? ''), from: from ?? '', to: to ?? '', limit: null, runs: [], count: 0, below: 0 }
  const done = product.runs.filter(finished)
  const first = done.map((r) => day(r.batches[0].start)).sort()[0] ?? ''
  const since = from || first
  const runs = done.filter((r) => (!to || day(r.batches[0].start) <= to) && day(r.batches[r.batches.length - 1].end) >= since)
  const batches = runs.flatMap((r) => r.batches)
  return { code: String(code), from: since, to: to ?? '', limit: product.limit, runs, count: batches.length, below: batches.filter((b) => b.yield < product.limit).length }
}
