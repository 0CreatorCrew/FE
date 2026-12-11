import { describe, expect, it, vi } from 'vitest'
import { createSidebarHistory, sidebarDotVisible } from './sidebarHistory'
import { readSidebarCatalog, sidebarBatchRecords, sidebarReportRecords } from './sidebarHistoryData'

const owner = (personId = 8, version = 1, role = 'quality') => ({ personId, version, role })
const material = (key, menu = 'reports', ref = 'server:case:1') => ({ key, menu, ref, documentNo: 'CAPA' })
function setup() {
  const values = new Map(),
    storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) }
  const state = createSidebarHistory(storage)
  state.bind(owner())
  return { state, storage }
}
const add = (state, records) => state.accept(records, state.token())

describe('QA 신규 자료와 실제 표시 확인', () => {
  it('없음→신규→일부 확인→해제→후속 신규를 처리한다', () => {
    const { state } = setup()
    expect(state.pending('reports')).toBe(false)
    add(state, { reports: [material('a'), material('b')] })
    expect(state.pending('reports')).toBe(true)
    state.confirm([material('a')], state.token())
    expect(state.pending('reports')).toBe(true)
    state.confirm([material('b')], state.token())
    expect(state.pending('reports')).toBe(false)
    add(state, { reports: [material('a'), material('b'), material('c')] })
    expect(state.pending('reports')).toBe(true)
  })
  it('활성 메뉴의 점은 숨기지만 메뉴 클릭으로 확인하지 않는다', () => {
    const { state } = setup()
    add(state, { reports: [material('a')] })
    expect(sidebarDotVisible('reports', 'reports', state.pending('reports'))).toBe(false)
    expect(sidebarDotVisible('reports', 'monitoring', state.pending('reports'))).toBe(true)
  })
  it('조회 중 도착한 다른 자료는 이전 표시 자료와 함께 지우지 않는다', () => {
    const { state } = setup()
    const shown = [material('a')]
    add(state, { reports: shown })
    add(state, { reports: [material('a'), material('b'), material('c', 'reports', 'server:case:2')] })
    state.confirm(shown, state.token())
    expect(state.seen).toEqual({ a: true })
    expect(state.pending('reports')).toBe(true)
  })
  it('중복·재조회·재접속·새로고침에서 같은 자료를 신규로 되돌리지 않는다', () => {
    const { state, storage } = setup()
    add(state, { reports: [material('a'), material('a')] })
    expect(state.records.reports).toHaveLength(1)
    state.confirm([material('a')], state.token())
    state.bind(owner(8, 2))
    add(state, { reports: [material('a')] })
    expect(state.pending('reports')).toBe(false)
    const restored = createSidebarHistory(storage)
    restored.bind(owner())
    add(restored, { reports: [material('a')] })
    expect(restored.pending('reports')).toBe(false)
  })
  it('사용자·역할 전환과 로그아웃에서 이전 응답·확인 요청을 버린다', () => {
    const { state } = setup()
    const old = state.token()
    state.bind(owner(9))
    expect(state.accept({ reports: [material('a')] }, old)).toBe(false)
    expect(state.confirm([material('a')], old)).toBe(false)
    add(state, { reports: [material('a')] })
    expect(state.pending('reports')).toBe(true)
    state.confirm([material('a')], state.token())
    state.bind(owner(9, 1, 'process'))
    add(state, { reports: [material('a')] })
    expect(state.pending('reports')).toBe(true)
    state.bind(null)
    expect(state.confirm([material('a')], old)).toBe(false)
  })
  it('오류/실패한 메뉴가 빠진 응답으로 미확인 자료를 지우지 않는다', () => {
    const { state } = setup()
    add(state, { reports: [material('a')] })
    add(state, { monitoring: [] })
    expect(state.pending('reports')).toBe(true)
  })
  it('저장 실패나 손상된 저장본은 확인 완료로 해석하지 않는다', () => {
    const state = createSidebarHistory({
      getItem: () => 'broken',
      setItem: () => {
        throw Error('disk')
      },
    })
    state.bind(owner())
    add(state, { reports: [material('a')] })
    expect(state.pending('reports')).toBe(true)
    expect(state.error).toBeTruthy()
  })
})

const row = (id, status = '검토 중') => ({
  id,
  incident: { incidentId: id },
  documents: [{ id: 'rca', number: `RCA-${id}`, status, action: { to: '/report' } }],
})
describe('표시 자료·후보 데이터 계약', () => {
  it('보고서의 펼친 현재 페이지 문서만 확인 대상으로 만든다', () => {
    expect(sidebarReportRecords([row(1), row(2)], 'server', new Set([1]))).toHaveLength(1)
    expect(sidebarReportRecords([row(1)], 'server', new Set())).toEqual([])
    expect(sidebarReportRecords([{ ...row(1), documents: [{ id: 'rca', number: 'X', status: '검토 중' }] }], 'server')).toEqual([])
  })
  it('업데이트 시각·알림 읽음은 무시하고 문서의 실제 식별/상태 변경만 신규로 만든다', () => {
    expect(sidebarReportRecords([row(1)], 'server')[0].key).toBe(sidebarReportRecords([{ ...row(1), updatedAt: 'later', read: true }], 'server')[0].key)
    expect(sidebarReportRecords([row(1, '승인')], 'server')[0].key).not.toBe(sidebarReportRecords([row(1)], 'server')[0].key)
  })
  it('서버·mock 모드는 같은 표시 계산을 사용하되 식별자를 섞지 않는다', () => {
    expect(sidebarReportRecords([row(1)], 'server')[0].key).not.toBe(sidebarReportRecords([row(1)], 'mock')[0].key)
  })
  it('미수신·시연·합성 줄은 실제 수율 신규 자료가 아니다', () => {
    const runs = [
      {
        id: 1,
        live: true,
        batches: [
          { no: '850', yield: 0, state: 'done' },
          { no: '851', demoCurrent: true, state: 'running' },
          { no: '852', state: 'planned' },
        ],
      },
      { filler: true, batches: [{ no: '884', state: 'running' }] },
    ]
    expect(sidebarBatchRecords(runs, '13', 'server')).toHaveLength(1)
  })
  it('서버 전체 페이지를 읽고 읽기 실패를 mock으로 대체하지 않는다', async () => {
    const api = { yieldProducts: vi.fn().mockRejectedValue(Error('offline')), incidents: vi.fn().mockRejectedValue(Error('401')), qaReports: vi.fn() }
    await expect(readSidebarCatalog(api, { realYield: true, realReports: true })).rejects.toThrow('offline')
    expect(api.qaReports).not.toHaveBeenCalled()
  })
  it('보고서 조회가 실패해도 성공한 다른 메뉴와 기존 보고서 미확인은 분리한다', async () => {
    const api = {
      yieldProducts: async () => ({}),
      incidents: async () => {
        throw Error('500')
      },
      qaReports: vi.fn(),
    }
    expect(await readSidebarCatalog(api, { realYield: true, realReports: true })).toEqual({ monitoring: [] })
  })
})

it('전체 보고서 후보 조회는 현재 페이지 필터와 독립적으로 모든 페이지를 읽는다', async () => {
  const calls = []
  const api = {
    yieldProducts: async () => ({}),
    incidents: async (query) => {
      calls.push(query)
      const n = query.offset + 1
      return {
        total: 2,
        limit: 1,
        offset: query.offset,
        items: [
          {
            incidentId: n,
            incidentNo: 'I' + n,
            incidentType: '수율 일탈',
            productCode: '13',
            batchNo: String(n),
            assignee: { name: 'QA' },
            documents: [{ kind: 'incident', documentNo: 'D' + n, title: '발생 보고서', status: '완료', available: true }],
          },
        ],
      }
    },
  }
  const result = await readSidebarCatalog(api, { realYield: true, realReports: true })
  expect(calls.map((query) => query.offset)).toEqual([0, 1])
  expect(result.reports).toHaveLength(2)
  expect(calls.every((query) => !query.q && !query.pending_only)).toBe(true)
})

it('같은 CAPA 사건의 다른 문서·보관본을 실제 확인한 문서와 함께 해제하지 않는다', () => {
  const { state } = setup()
  const a = { ...material('a'), documentId: 'v1' },
    b = { ...material('b'), documentId: 'v2' }
  add(state, { reports: [a, b] })
  state.confirm([a], state.token())
  expect(state.seen).toEqual({ a: true })
  expect(state.pending('reports')).toBe(true)
})

it('mock의 종료된 과거 연속 생산과 서버 종료 캠페인은 실시간 확인 대상으로 삼지 않는다', () => {
  const past = { id: 1, live: false, batches: [{ no: '1', yield: 98, state: 'done' }] }
  expect(sidebarBatchRecords([past], '13', 'mock')).toEqual([])
  expect(sidebarBatchRecords([past], '13', 'server')).toEqual([])
})
it('mock 후보도 실제 기존 조회 함수와 공통 보고서 표시 계산으로 만든다', async () => {
  const group = {
    id: 'case-1',
    code: '13',
    batch: '851',
    identity: { code: '13', batch: '851', docNo: 'RCA', submission: 's1' },
    documents: [{ id: 'v1', kind: 'capa', docNo: 'CAPA-1', exists: true, completed: true, current: true, to: '/qa/capa', label: 'CAPA 보고서' }],
  }
  const api = { monitoring: async () => ({ products: {} }), qaReports: async () => [group] }
  const result = await readSidebarCatalog(api, { realYield: false, realReports: false })
  expect(result.reports).toHaveLength(1)
  expect(result).not.toHaveProperty('capa')
  expect(result.reports[0]).toMatchObject({ documentNo: 'CAPA-1', documentId: 'v1', menu: 'reports' })
})

it('mock 예정 시각은 실제 시작으로 판단하지 않고 저장된 문서 revision은 구분한다', () => {
  const run = { batches: [{ no: '1', state: 'planned', start: 'future' }] }
  expect(sidebarBatchRecords([run], '13', 'mock')).toEqual([])
  const old = row(1),
    fresh = row(1)
  old.documents[0].sidebarRevision = 1
  fresh.documents[0].sidebarRevision = 2
  expect(sidebarReportRecords([old], 'mock')[0].key).not.toBe(sidebarReportRecords([fresh], 'mock')[0].key)
})

it('CAPA 문서를 보고서로만 다루고 CAPA 관리 후보·점·확인은 비활성화한다', () => {
  const { state } = setup()
  const report = material('report-capa')
  add(state, { reports: [report], capa: [material('old-capa', 'capa')] })
  expect(state.records).not.toHaveProperty('capa')
  expect(state.pending('capa')).toBe(false)
  expect(sidebarDotVisible('capa', 'reports', true)).toBe(false)
  expect(state.pending('reports')).toBe(true)
  state.confirm([material('old-capa', 'capa')], state.token())
  expect(state.seen).not.toHaveProperty('old-capa')
  expect(state.pending('reports')).toBe(true)
  state.confirm([report], state.token())
  expect(state.pending('reports')).toBe(false)
})

it('CAPA 본문 조회는 해당 보고서만 확인하고 같은 사건의 다른 문서와 도중 도착 자료는 남긴다', () => {
  const { state } = setup()
  const capa = { ...material('capa-report'), documentNo: 'CAPA-1', documentId: 'v1' }
  const other = { ...material('rca-report'), documentNo: 'RCA-1', documentId: 'r1' }
  add(state, { reports: [capa, other] })
  const snapshot = state.capture()
  const later = { ...capa, key: 'capa-report-v2', documentId: 'v2' }
  add(state, { reports: [capa, other, later] })
  state.confirmDocument({ ref: capa.ref, documentId: 'v1' }, snapshot)
  expect(state.seen).toEqual({ 'capa-report': true })
  expect(state.pending('reports')).toBe(true)
  expect(state.pending('capa')).toBe(false)
  state.bind(owner(9))
  expect(state.confirmDocument({ ref: capa.ref, documentId: 'v1' }, snapshot)).toBe(false)
})


it('Batch 717은 두 모드의 사이드바 신규 표시에서만 제외하고 다른 배치는 유지한다', () => {
  for (const mode of ['server', 'mock']) {
    const run = { live: true, batches: [717, 851].map(no => ({ no, state: 'running', yield: 94 })) }
    const batches = sidebarBatchRecords([run], '17', mode)
    expect(batches).toHaveLength(1)
    expect(batches[0].ref).toBe(`${mode}:batch:17:851`)
    const past = { ...row(1), incident: { incidentId: 1, batchNo: '717' }, values: { batch: 717 } }
    const current = { ...row(2), incident: { incidentId: 2, batchNo: '851' }, values: { batch: 851 } }
    const before = JSON.stringify([past, current])
    expect(sidebarReportRecords([past, current], mode)).toHaveLength(1)
    expect(JSON.stringify([past, current])).toBe(before)
    delete past.incident
    expect(sidebarReportRecords([past], mode)).toEqual([])
  }
})
