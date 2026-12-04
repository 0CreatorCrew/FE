// 물어보기가 쓰는 배치 자료. 레크 자료의 모든 배치를 번호로 찾을 수 있게 펼쳐 둔다.
// yieldRuns.json은 수율 대시보드와 같이 쓰고, chatRuns.json(끝난 배치 전부와 셋업 값)은 물어보기만 쓴다. 둘 다 tools/build_data.py가 만든다.
// 백엔드가 붙으면 이 파일의 lookup()을 서버 조회로 바꾸면 된다.
import products from './data/yieldRuns.json'
import detail from './data/chatRuns.json'

const METRICS = [
  ['setup', '셋업', '분', 0],
  ['runs', '시운전', '회', 0],
  ['waste', '셋업 폐기', '정', 0],
  ['rsd', '무게 편차', '%', 2],
]
const num = (v, d = 0) =>
  Number(v)
    .toFixed(d)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const pct = (v, d = 3) => v.toFixed(d) + '%'

const index = new Map()
for (const [code, p] of Object.entries(products))
  for (const r of p.runs) for (const b of r.batches) index.set(b.no, { ...b, m: detail[code].m[b.no], code, run: `${r.from}~${r.to}`, limit: p.limit })
// 끝난 배치 전부(수를 세거나 목록을 낼 때). 셋업 값이 없는 옛 배치도 수율과 끝난 날은 있다
const done = Object.entries(detail).flatMap(([code, p]) => p.history.map((h) => ({ ...h, code, limit: products[code].limit })))
for (const h of done) if (!index.has(h.no)) index.set(h.no, { ...h, state: 'done' })

const LINK = (no) => ['수율 대시보드에서 보기', '/monitoring?batch=' + no]
const SOURCES = ['배치 기록(레크 자료)']

function describe(b) {
  const head = `Batch ${b.no}(Code ${b.code}, 연속 생산 Batch ${b.run})`
  if (b.state !== 'done')
    return { text: `${head}의 타정 수율은 아직 없습니다(${b.state === 'running' ? '지금 타정 중' : '타정 전'}).`, sources: SOURCES, link: LINK(b.no) }
  const gap = b.yield - b.limit
  const stats = detail[b.code].stats
  const odd = METRICS.filter(([k]) => b.m && b.m[k] !== null && (b.m[k] > stats[k].hi || b.m[k] < stats[k].lo)).map(
    ([k, name, unit, d]) => `${name} ${num(b.m[k], d)}${unit}(평소 ${num(stats[k].med, d)}${unit})`,
  )
  const more = !b.m
    ? '이 배치의 셋업 값은 화면 자료에 없습니다.'
    : `주성분 로트는 ${b.lot}입니다. ` +
      (odd.length ? '평소 범위를 벗어난 값: ' + odd.join(', ') + '.' : '셋업, 시운전, 셋업 폐기, 무게 편차는 모두 평소 범위 안입니다.')
  return {
    text: `${head}의 타정 수율은 ${pct(b.yield)}로 하한 ${pct(b.limit)}보다 ${Math.abs(gap).toFixed(3)}%p ${gap < 0 ? '낮습니다' : '높습니다'}. ${more}`,
    sources: SOURCES,
    link: LINK(b.no),
  }
}

// 질문에서 배치 번호를 읽는다. "Batch 829", "829번", "850과 851"처럼 낱말이 붙은 두세 자리 숫자만 배치로 본다(97.684의 684나 2021의 202는 아니다)
function batchesIn(q) {
  const found = [...q.matchAll(/(?<=(?:batch|배치|과|와|,)\s*)(\d{2,3})(?![\d.])|(?<![\d.])(\d{2,3})(?=\s*(?:번|배치|과|와|,))/gi)]
  return [...new Set(found.map((m) => Number(m[1] ?? m[2])).filter((n) => index.has(n)))]
}

// 질문에서 배치 번호, 제품, 뜻을 읽어 자료에서 답을 만든다. 맞는 것이 없으면 null(그때는 Ask.vue가 Batch 851 이야기에서 답을 찾는다)
export function lookup(q) {
  const nos = batchesIn(q)
  const code = q.match(/code\s*(13|17|23)/i)?.[1]
  // "2021년 1월"처럼 달을 적으면 그 달에 끝난 배치만 본다
  const ym = q.match(/(20\d{2})년\s*(\d{1,2})월/)
  const month = ym && `${ym[1]}-${ym[2].padStart(2, '0')}`
  const pool = done.filter((b) => (!code || b.code === code) && (!month || b.end.startsWith(month)))
  const scope = (code ? 'Code ' + code : '세 제품') + (month ? `에서 ${ym[1]}년 ${Number(ym[2])}월에 끝난 배치` : '의 끝난 배치')
  if (nos.length >= 2) {
    const [a, b] = nos.map((n) => index.get(n))
    const row = (x) =>
      x.state !== 'done'
        ? `Batch ${x.no}(Code ${x.code}) ${x.state === 'running' ? '타정 중' : '타정 전'}, 값 없음`
        : `Batch ${x.no}(Code ${x.code}) 타정 수율 ${pct(x.yield)}` +
          (x.m ? `, 셋업 ${num(x.m.setup)}분, 셋업 폐기 ${num(x.m.waste)}정, 주성분 로트 ${x.lot}` : '')
    return { text: `${row(a)}. ${row(b)}.`, sources: SOURCES, link: LINK(a.no) }
  }
  // Batch 851 하나만 물으면 조사 내용에서 답한다(Ask.vue)
  if (nos.length === 1) return nos[0] === 851 ? null : describe(index.get(nos[0]))
  if (!pool.length) return month ? { text: `${scope}가 없습니다.`, sources: SOURCES, link: ['수율 대시보드 보기', '/monitoring'] } : null
  if (/가장 낮|최저|제일 낮/.test(q)) return describe(index.get([...pool].sort((x, y) => x.yield - y.yield)[0].no))
  if (/일탈|하한 아래|낮은 배치/.test(q)) {
    const low = pool.filter((b) => b.yield < b.limit).sort((x, y) => (x.end < y.end ? 1 : -1))
    const list = low
      .slice(0, 6)
      .map((b) => `Batch ${b.no}(${pct(b.yield, 2)})`)
      .join(', ')
    return {
      text: `${scope} ${pool.length}개 중 하한 아래로 끝난 배치는 ${low.length}개입니다.${low.length ? ` ${low.length > 1 ? '최근 순으로 ' : ''}${list}${low.length > 6 ? ' 등' : ''}입니다.` : ''}`,
      sources: SOURCES,
      link: low[0] ? ['Batch ' + low[0].no + ' 보기', '/monitoring?batch=' + low[0].no] : ['수율 대시보드 보기', '/monitoring'],
    }
  }
  if (code && !month) {
    const mean = pool.reduce((s, b) => s + b.yield, 0) / pool.length
    return {
      text: `Code ${code}의 타정을 마친 배치는 ${pool.length}개, 평균 타정 수율 ${pct(mean, 2)}, 하한 ${pct(products[code].limit)}입니다. 하한 아래로 끝난 배치는 ${pool.filter((b) => b.yield < b.limit).length}개입니다.`,
      sources: SOURCES,
      link: ['수율 대시보드 보기', '/monitoring'],
    }
  }
  return null
}
