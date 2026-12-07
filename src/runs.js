// RCA Agent가 돈 기록. 배치 하나에 가장 최근 분석 하나만 둔다(다시 분석하면 갈아 끼우고 몇 번째인지만 센다). 배치 하나를 한 줄로 묶어 RCA 분석 목록과 옆 메뉴에서 보여 준다.
// 지금은 화면 안에서만 쌓인다. 백엔드가 붙으면 list를 받아 오기만 하면 된다.
import { reactive } from 'vue'
import { api } from './api'
import { flow } from './flow'

export const runs = reactive({
  list: [],
  gone: [], // 지운 배치. 다시 채우지 않는다
  loading: false,
  loaded: false,
  // 처음 한 번만 불러온다. 불러오는 동안 생긴 기록(방금 끝난 분석)은 앞에 그대로 둔다
  async load() {
    if (this.loaded || this.loading) return
    this.loading = true
    try {
      const got = await api.rcaRuns()
      this.list = [...this.list, ...got.filter((g) => !this.list.some((r) => r.id === g.id))]
      this.loaded = true
    } finally {
      this.loading = false // 실패해도 다시 부를 수 있게 내린다
    }
    // 가짜 응답 보정: Batch 851의 분석이 이미 끝난 상태면 서버 목록에도 그 기록이 있어야 한다
    if (flow.analysed) this.seed(851, DEFAULT_LOG)
  },
  // 분석이 끝나면 한 줄 더한다. 유형, 제품, 원인은 서버가 분석 결과와 같이 주는 값이다
  add(batch, took, log) {
    const before = this.of(batch)[0]?.count ?? 0
    this.list = this.list.filter((r) => r.batch !== batch)
    this.gone = this.gone.filter((b) => b !== batch)
    this.list.unshift({ count: before + 1, id: `r${batch}-${Date.now()}`, batch, ...MOCK_META[batch], at: '2021.01.22 04:13', took, log })
  },
  // 분석은 끝났는데 기록이 없으면(새로 고침 등) 한 줄 채워 둔다
  seed(batch, log) {
    if (!this.gone.includes(batch) && !this.list.some((r) => r.batch === batch))
      this.list.unshift({ id: `r${batch}-0`, batch, ...MOCK_META[batch], at: '2021.01.22 04:13', took: 12, log })
  },
  // 처음으로 되돌릴 때: 화면 안에서 쌓인 기록을 비우고 다시 받게 한다
  reset() {
    Object.assign(this, { list: [], gone: [], loaded: false })
  },
  // 그 배치의 분석 기록을 지운다
  remove(batch) {
    this.list = this.list.filter((r) => r.batch !== batch)
    if (!this.gone.includes(batch)) this.gone.push(batch)
  },
  // 기록이 아직 없는 배치(분석 중)의 유형과 제품
  meta(batch) {
    return MOCK_META[batch] ?? {}
  },
  of(batch) {
    return this.list.filter((r) => r.batch === batch)
  },
  // 배치 하나가 한 줄. 유형, 원인, 완료 여부는 그 배치의 가장 최근 분석 것을 쓴다
  get batches() {
    const by = new Map()
    for (const r of this.list) {
      if (!by.has(r.batch)) by.set(r.batch, { batch: r.batch, type: r.type, code: r.code, cause: r.cause, closed: !!r.closed, at: r.at, count: 0 })
      by.get(r.batch).count += r.count ?? 1
    }
    return [...by.values()].sort((a, b) => b.at.localeCompare(a.at) || b.batch - a.batch)
  },
})
const MOCK_META = { 851: { type: '수율 일탈', code: 13, cause: '주성분 로트 205, 셋업 장기화' } }
export const DEFAULT_LOG = [
  '자료 모으기, Code 13의 끝난 배치와 비교',
  '가설 세우기, 6개 남김',
  '5 Why, 6개 항목',
  '수율과의 관계 확인',
  '겹치는지 확인, 원인 후보 2개',
  '원인 번호, R1 자재, R2 방법과 설비',
  '분석 끝, 조사 보고서 초안 작성',
]
