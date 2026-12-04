// 물어보기가 쓰는 배치 자료. 레크 자료의 모든 배치를 번호로 찾을 수 있게 펼쳐 둔다.
// yieldRuns.json(배치별 수율)은 수율 대시보드와 같이 쓰고, chatRuns.json(셋업 값과 평소 범위)은 물어보기만 쓴다. 둘 다 tools/build_data.py가 만든다.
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
// 끝난 배치 전부(수를 세거나 목록을 낼 때)
const done = [...index.values()].filter((b) => b.state === 'done')

const LINK = (no) => ['수율 대시보드에서 보기', '/monitoring?batch=' + no]
const SOURCES = ['배치 기록(레크 자료)']

function describe(b) {
  const head = `Batch ${b.no}(Code ${b.code}, 연속 생산 Batch ${b.run})`
  if (b.state !== 'done')
    return { text: `${head}의 타정 수율은 아직 없습니다(${b.state === 'running' ? '지금 타정 중' : '타정 전'}).`, sources: SOURCES, link: LINK(b.no) }
  const gap = b.yield - b.limit
  const stats = detail[b.code].stats
  const odd = METRICS.filter(([k]) => b.m[k] !== null && (b.m[k] > stats[k].hi || b.m[k] < stats[k].lo)).map(
    ([k, name, unit, d]) => `${name} ${num(b.m[k], d)}${unit}(평소 ${num(stats[k].med, d)}${unit})`,
  )
  const more =
    `주성분 로트는 ${b.lot}입니다. ` +
    (odd.length ? '평소 범위를 벗어난 값: ' + odd.join(', ') + '.' : '셋업, 시운전, 셋업 폐기, 무게 편차는 모두 평소 범위 안입니다.')
  return {
    text: `${head}의 타정 수율은 ${pct(b.yield)}로 하한 ${pct(b.limit)}보다 ${Math.abs(gap).toFixed(3)}%p ${gap < 0 ? '낮습니다' : '높습니다'}. ${more}`,
    sources: SOURCES,
    link: LINK(b.no),
  }
}

// 질문에서 배치 번호를 읽는다. 배치로 보는 숫자는 셋뿐이다.
//   1) "Batch 829", "배치 829"처럼 낱말이 바로 앞에 붙은 숫자. 자료에 없으면 없다고 답한다
//   2) "829번"처럼 "번"이 붙은 세 자리 숫자("10번 했나요" 같은 횟수와 "로트 205번"은 뺀다). 자료에 있을 때만
//   3) 그 둘에 "과", "와", 쉼표, "~"로 이어진 숫자. "850~855"는 양 끝이 같은 제품이면 사이의 배치를 모두 읽는다
// 97.684의 684, 2021의 202, "로트 205와 208", "212분과 203분", "24,254정"은 배치가 아니다
// 단위가 붙은 숫자("203분", "8회는")는 배치가 아니다. 단위 글자로 시작하는 다른 낱말("정지", "시운전", "분석")은 단위가 아니다
const UNIT = String.raw`\s*(?:분|정|회|개|년|월|일|시)(?![가-힣]|\w)|\s*(?:분|정|회|개|년|월|일|시)(?=이|가|은|는|을|를|과|와|의|에|도|만|으로)|\s*%|\s*(?:번\s*)?로트`
const END = String.raw`(?!\d|[.,]\d|${UNIT})`
const HEAD = new RegExp(
  String.raw`(?:batch|배치)\s*(\d{2,3})(?!\d|[.,]\d)|(?<![\d.,]|로트\s*)(\d{3})\s*번(?!\s*(?:했|있|이나|씩|째|쯤|정도|넘|타정기|설비|호기|로트))`,
  'gi',
)
const NEXT = new RegExp(String.raw`^(?:\s*번)?\s*(과|와|,|이랑|하고|및|vs|~|-|부터)\s*(?:batch|배치)?\s*(\d{2,3})${END}`, 'i')
const BEFORE = /(?<![\d.,]|로트\s*)(\d{2,3})\s*(?:과|와|,|이랑|하고|및|vs)\s*$/i
const RANGE = ['~', '-', '부터']
function batchesIn(q) {
  const nos = new Set()
  const missing = new Set()
  const add = (n) => index.has(n) && nos.add(n)
  for (const head of q.matchAll(HEAD)) {
    let last = Number(head[1] ?? head[2])
    if (index.has(last)) nos.add(last)
    else if (head[1]) missing.add(last)
    // "번"이 붙은 숫자의 앞으로 이어진 숫자("850과 851번")
    let front = q.slice(0, head.index)
    for (let m = !head[1] && front.match(BEFORE); m; m = front.match(BEFORE)) {
      add(Number(m[1]))
      front = front.slice(0, m.index)
    }
    // 뒤로 이어진 숫자
    let rest = q.slice(head.index + head[0].length)
    for (let m = rest.match(NEXT); m; m = rest.match(NEXT)) {
      const n = Number(m[2])
      const from = index.get(last)
      const to = index.get(n)
      // 범위는 양 끝이 자료에 있고 같은 제품일 때만 사이를 펼친다. 아니면 양 끝만 읽는다
      if (RANGE.includes(m[1]) && from && to && from.code === to.code) for (let k = Math.min(last, n); k <= Math.max(last, n); k++) add(k)
      else if (to) nos.add(n)
      else if (head[1] && m[2].length === 3) missing.add(n) // "Batch 850과 999"
      last = n
      rest = rest.slice(m[0].length)
    }
  }
  return { nos: [...nos], missing: [...missing] }
}
// "Code 13", "Code 13과 17"
function codesIn(q) {
  const part = q.match(/code\s*(?:13|17|23)(?:\s*(?:과|와|,)\s*(?:code\s*)?(?:13|17|23))*/i)?.[0]
  return [...new Set(part?.match(/13|17|23/g) ?? [])]
}

const row = (x) =>
  x.state !== 'done'
    ? `Batch ${x.no}(Code ${x.code}) ${x.state === 'running' ? '타정 중' : '타정 전'}, 값 없음`
    : `Batch ${x.no}(Code ${x.code}) 타정 수율 ${pct(x.yield)}, 셋업 ${num(x.m.setup)}분, 셋업 폐기 ${num(x.m.waste)}정, 주성분 로트 ${x.lot}`

// 질문에서 배치 번호, 제품, 뜻을 읽어 자료에서 답을 만든다. 맞는 것이 없으면 null(그때는 api.js가 Batch 851 이야기에서 답을 찾는다)
export function lookup(q) {
  const { nos, missing } = batchesIn(q)
  const none = missing.length ? ` 자료에 없는 번호: ${missing.map((n) => 'Batch ' + n).join(', ')}.` : ''
  if (nos.length >= 2) {
    // 한 번에 열 배치까지 적는다
    const more = nos.length > 10 ? ` 읽은 배치 ${nos.length}개 중 앞의 10개만 적었습니다.` : ''
    const rows = nos.slice(0, 10).map((n) => row(index.get(n)) + '.')
    return { text: rows.join(' ') + more + none, sources: SOURCES, link: LINK(nos[0]) }
  }
  // Batch 851 하나만 물으면 조사 내용에서 답한다(src/data/chat.js)
  if (nos.length === 1 && (nos[0] !== 851 || none)) {
    const a = describe(index.get(nos[0]))
    return { ...a, text: a.text + none }
  }
  if (nos.length === 1) return null
  if (none) return { text: none.trim(), sources: SOURCES, link: ['수율 대시보드 보기', '/monitoring'] }

  const codes = codesIn(q)
  // "2021년 1월"처럼 달을 적으면 그 달에 끝난 배치만 본다
  const ym = q.match(/(20\d{2})년\s*(\d{1,2})월/)
  const month = ym && `${ym[1]}-${ym[2].padStart(2, '0')}`
  const pool = done.filter((b) => (!codes.length || codes.includes(b.code)) && (!month || b.end.startsWith(month)))
  const scope =
    (codes.length ? codes.map((c) => 'Code ' + c).join(', ') : '세 제품') + (month ? `에서 ${ym[1]}년 ${Number(ym[2])}월에 끝난 배치` : '의 끝난 배치')
  const home = ['수율 대시보드 보기', '/monitoring']
  if (!pool.length) return month ? { text: `${scope}가 없습니다.`, sources: SOURCES, link: home } : null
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
      link: low[0] ? ['Batch ' + low[0].no + ' 보기', '/monitoring?batch=' + low[0].no] : home,
    }
  }
  if (codes.length && !month) {
    // 평균은 적지 않는다. 다른 화면의 평소 수율(가운데 값)과 세는 배치가 달라 헷갈린다
    const one = (c) => {
      const mine = pool.filter((b) => b.code === c)
      return `Code ${c}: 지금까지 타정을 마친 배치 ${mine.length}개, 그중 하한 아래 ${mine.filter((b) => b.yield < b.limit).length}개, 하한 ${pct(products[c].limit)}.`
    }
    return { text: codes.map(one).join(' '), sources: SOURCES, link: home }
  }
  return null
}
