import { reactive } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { capaAnalysisReportOrigin, capaAnalysisReportBack, capaListTarget, capaListBack, mockCapaListRow, serverCapaListRow, uniqueCapaRows, readServerCapaList } from './qaCapaList'
import { createQaCapaList } from './qaCapaListState'
import { CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { INCIDENT_STATUS } from './incidentQuery'

const request = (submission = 'submission-a') => ({ id: submission, report: { code: '0013', batch: '851', docNo: 'RCA/A' }, incident: { type: '수율 일탈' }, review: { status: QA_REVIEW.APPROVED } })
const incident = (id = 1) => ({ incidentId: id, productCode: '0013', batchNo: '851', incidentTypeLabel: '수율 일탈', status: INCIDENT_STATUS.CAPA_WRITING, updatedAt: '2026-12-10T00:00:00Z', documents: [] })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }

describe('CAPA 목록 의미와 식별자', () => {
  it('미승인 RCA와 공정 분석 단계는 CAPA 대상이 아니다', () => {
    expect(mockCapaListRow({ ...request(), review: { status: QA_REVIEW.PENDING } }, null)).toBeNull()
    expect(serverCapaListRow({ ...incident(), status: INCIDENT_STATUS.RCA_REVIEW })).toBeNull()
  })
  it('승인됐지만 시작 기록이 없으면 원인·시각·완료를 만들지 않는다', () => {
    expect(mockCapaListRow(request(), null)).toMatchObject({ at: '기록 없음', cause: '', statusLabel: '분석 기록 없음', to: '/qa/capa/0013/851/RCA%2FA/submission-a' })
  })
  it.each([[CAPA_STATE.RUNNING, '분석 중'], [CAPA_STATE.FAILED, '분석 실패'], [CAPA_STATE.EMPTY, '분석 자료 없음'], [CAPA_STATE.READY, '분석 끝'], [CAPA_STATE.ACTIVE, '조치 중']])('%s 업무 상태를 보존한다', (status, label) => {
    expect(mockCapaListRow(request(), { status }).statusLabel).toBe(label)
  })
  it('완료된 CAPA 계획의 원인과 그 분석 완료 시각만 사용한다', () => {
    const record = { status: CAPA_STATE.READY, readyAt: 0, plan: { causes: [{ id: 'R4', title: 'CAPA 원인' }] } }
    expect(mockCapaListRow(request(), record)).toMatchObject({ cause: 'CAPA 원인', at: '1970-01-01 09:00' })
    expect(mockCapaListRow(request(), { ...record, status: CAPA_STATE.RUNNING })).toMatchObject({ cause: '', at: '기록 없음' })
  })
  it('같은 배치의 서로 다른 제출/사건은 유지하고 동일 식별자만 제거한다', () => {
    const a = mockCapaListRow(request(), null), b = mockCapaListRow(request('submission-b'), null)
    expect(uniqueCapaRows([a, a, b])).toHaveLength(2)
    expect(uniqueCapaRows([serverCapaListRow(incident(1)), serverCapaListRow(incident(2))])).toHaveLength(2)
  })
  it('서버 사건 수정 시각과 RCA 시각을 CAPA 시각으로 사용하지 않는다', () => {
    expect(serverCapaListRow(incident())).toMatchObject({ at: '기록 없음', cause: '', statusLabel: INCIDENT_STATUS.CAPA_WRITING, to: { path: '/qa/capa/incidents/1/analysis', query: { code: '0013', batch: '851' } } })
  })
  it('CAPA 보고서의 원인만 연결하고 다른 사건의 응답을 거부한다', () => {
    const report = { incident_id: 1, report: { code: '0013', batch: '851' }, sections: { plan: { rca_no: 'RCA-1', root_causes: [{ label: 'R1', cause_desc: '긴 비교시험 설명' }] } } }
    const rca = { incident_id: 1, rca_no: 'RCA-1', batch: '851', cards: [{ label: 'R1', title: '투입 수분 상승' }] }
    expect(serverCapaListRow(incident(), report, rca).cause).toBe('투입 수분 상승')
    expect(serverCapaListRow(incident(), report).cause).toBe('')
    expect(serverCapaListRow(incident(), report, { ...rca, incident_id: 2 }).cause).toBe('')
    expect(() => serverCapaListRow(incident(2), report)).toThrow('일치하지')
  })
  it('100개 이후 페이지까지 읽고 동일 사건의 기존 상세를 연결한다', async () => {
    const api = { incidents: vi.fn(async query => ({ offset: query.offset, limit: 100, total: 101, items: [incident(query.offset + 1)] })), capaReport: vi.fn() }
    expect(await readServerCapaList(api, {})).toHaveLength(2)
    expect(api.incidents.mock.calls[1][0].offset).toBe(100)
    expect(api.capaReport).not.toHaveBeenCalled()
  })
  it('서버 조회 및 보고서 오류를 mock이나 빈 성공으로 바꾸지 않는다', async () => {
    const api = { incidents: vi.fn(async () => { throw new Error('서버 실패') }) }
    await expect(readServerCapaList(api, {})).rejects.toThrow('서버 실패')
    api.incidents.mockResolvedValue({ offset: 0, limit: 100, total: 1, items: [{ ...incident(), documents: [{ kind: 'capa', available: true }] }] })
    api.capaReport = vi.fn(async () => { throw new Error('보고서 실패') })
    await expect(readServerCapaList(api, {})).rejects.toThrow('보고서 실패')
  })
})

describe('공유 CAPA 목록 조회 경합', () => {
  it('계정/역할 해제 시 요청을 취소하고 늦은 성공을 폐기한다', async () => {
    const job = deferred(); let owner = 'qa-a', signal
    const state = createQaCapaList(options => { signal = options.signal; return job.promise }, () => owner)
    const pending = state.load(); await Promise.resolve()
    owner = null; state.reset(); job.resolve([{ key: 'old' }]); await pending
    expect(signal.aborted).toBe(true); expect(state.rows).toEqual([]); expect(state.loading).toBe(false)
  })
  it('이전 계정의 늦은 실패는 새 계정의 성공을 덮지 않는다', async () => {
    const first = deferred(); let owner = 'a'
    const state = createQaCapaList(vi.fn().mockImplementationOnce(() => first.promise).mockResolvedValue([{ key: 'b' }]), () => owner)
    const pending = state.load(); await Promise.resolve(); owner = 'b'; await state.load()
    first.reject(new Error('old')); await pending
    expect(state.rows).toEqual([{ key: 'b' }]); expect(state.failed).toBe(false)
  })
  it('중복 조회를 공유하고 실패 시 이전 목록을 지운 뒤 재시도한다', async () => {
    const read = vi.fn().mockResolvedValueOnce([{ key: 'one' }]).mockRejectedValueOnce(new Error('GET 실패')).mockResolvedValueOnce([])
    const state = createQaCapaList(read, () => 'qa')
    const pending = state.load(); expect(state.load()).toBe(pending); await pending
    await state.load(); expect(state.failed).toBe(true); expect(state.rows).toEqual([])
    await state.load(); expect(state.failed).toBe(false); expect(state.loaded).toBe(true); expect(state.rows).toEqual([])
  })
})


it('목록 상세 복귀는 같은 QA 계정·사건·제품·배치에만 CAPA 관리로 연결한다', () => {
  const row = serverCapaListRow(incident()), user = { role: 'quality', personId: 7 }
  const target = reactive(capaListTarget(row, user))
  expect(() => structuredClone(target.to.state)).not.toThrow()
  const data = { incident_id: 1, report: { code: row.code, batch: row.batch } }
  expect(capaListBack(data, target.to.state, user)).toEqual({ label: 'CAPA 관리', to: { path: '/qa/capa' } })
  for (const next of [{ ...user, personId: 8 }, { ...user, role: 'process' }]) expect(capaListBack(data, target.to.state, next)).toBeNull()
  expect(capaListBack({ ...data, incident_id: 2 }, target.to.state, user)).toBeNull()
  expect(capaListBack({ ...data, report: { ...data.report, batch: 'other' } }, target.to.state, user)).toBeNull()
  expect(capaListBack(data, {}, user)).toBeNull()
})

it('신규 대상 갱신은 동일 사건을 중복하지 않고 공유 목록을 교체한다', async () => {
  const first = serverCapaListRow(incident(1)), next = serverCapaListRow(incident(2))
  const read = vi.fn().mockResolvedValueOnce([first]).mockResolvedValueOnce(uniqueCapaRows([next, first, next]))
  const state = createQaCapaList(read, () => 'qa')
  await state.load(); expect(state.rows.map(row => row.key)).toEqual(['1'])
  await state.load(); expect(state.rows.map(row => row.key)).toEqual(['2', '1'])
  expect(state.failed).toBe(false)
})


it('mock·서버 CAPA 717은 목록과 사이드바 공유 자료에서 제외한다', async () => {
  const past = { ...incident(), batchNo: '717' }
  expect(serverCapaListRow(past)).toBeNull()
  const mock = request(); mock.report.batch = '717'
  expect(mockCapaListRow(mock, { status: CAPA_STATE.READY })).toBeNull()
  const api = { incidents: vi.fn(async () => ({ offset: 0, limit: 100, total: 2, items: [{ ...past, documents: [{ kind: 'capa', available: true }] }, incident(9)] })), capaReport: vi.fn() }
  expect((await readServerCapaList(api, {})).map(row => row.batch)).toEqual(['851'])
  expect(api.capaReport).not.toHaveBeenCalled()
})


it('CAPA 분석에서 연 보고서는 동일 계정·사건·문서의 분석 화면으로 복귀한다', () => {
  const data = { incident_id: 9, capa_no: 'CAPA-9', report: { code: '13', batch: '851' } }, user = { personId: 7, role: 'quality' }
  const route = { path: '/qa/capa/incidents/9/analysis', query: { code: '13', batch: '851', capaCause: 'R1' } }
  const state = capaAnalysisReportOrigin(data, route, user)
  expect(capaAnalysisReportBack(data, state, user)).toMatchObject({ label: 'CAPA 관리', to: route })
  expect(capaAnalysisReportBack(data, state, { ...user, personId: 8 })).toBeNull()
  expect(capaAnalysisReportBack({ ...data, capa_no: 'other' }, state, user)).toBeNull()
  expect(capaAnalysisReportBack(data, {}, user)).toBeNull()
})

it('서버 목록은 상세와 동일한 RCA 원인 제목을 조회한다', async () => {
 const report = { incident_id: 1, report: { code: '0013', batch: '851' }, sections: { plan: { rca_no: 'RCA-1', root_causes: [{label:'R1',cause_desc:'긴 설명'}] } } }
 const api = { incidents: vi.fn(async () => ({offset:0,limit:100,total:1,items:[{...incident(),documents:[{kind:'capa',available:true}]}]})), capaReport: vi.fn(async()=>report), rcaResult:vi.fn(async()=>({incident_id:1,rca_no:'RCA-1',batch:'851',cards:[{label:'R1',title:'투입 수분 상승'}]})) }
 const options = { signal: new AbortController().signal }
 expect((await readServerCapaList(api,options))[0].cause).toBe('투입 수분 상승')
 expect(api.rcaResult).toHaveBeenCalledWith(1,options)
})
