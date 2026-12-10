import { afterEach, expect, it, vi } from 'vitest'
import { readIncidentPage, readIncidentSummary, incidentReportRows, reportProductCatalog } from './incidentReports'
import { incidentFilterChange } from './incidentStatusFilter'
import { readIncidentQuery } from './incidentQuery'
import { INCIDENT_DISPLAY_STATUSES } from './incidentQuery'

const item = (overrides = {}) => ({ incident_id: 2, incident_no: 'INC-server', incident_type: '수율 이상', incident_type_label: '이상 추세',
  product_code: '013', product_name: '제품', batch_no: '00851', order_id: 9001, step_no: 3, process_name: '타정', status: 'RCA 보고서 작성 중', display_status: 'RCA 보고서 검토 중',
  assignee: { role: '공정 엔지니어', person_id: 7, person_name: null }, updated_at: '2026-12-08T09:00:00', pending: true,
  documents: [{ kind: 'incident', title: '발생 보고서', document_no: 'INC-server', status_label: '공정 엔지니어 확인 완료', available: true },
    { kind: 'capa', title: 'CAPA 보고서', document_no: null, status_label: '작성 전', available: false }], ...overrides })
const page = (items = [item()], overrides = {}) => ({ items, total: items.length, limit: 20, offset: 0, ...overrides })
const summary = () => ({ role: '공정 엔지니어', total: 100, cards: [{ key: 'rca_writing', label: 'RCA 보고서 작성', pending: 42, total: 100 }] })
const productPage = () => ({ items: [{ product_id: 1, product_code: '013', product_name: '제품' }], total: 1, limit: 100, offset: 0 })
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status })
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

it('사건·배치·문서·order·step을 혼용하지 않고 서버 담당자/문서 상태만 표시한다', () => {
  const mapped = readIncidentPage(page()), [row] = incidentReportRows(mapped, { offset: '20' }, 7)
  expect(mapped.items[0]).toMatchObject({ incidentId: 2, batchNo: '00851', orderId: 9001, stepNo: 3, pending: true })
  expect(row.values).toMatchObject({ incident_type: '이상 추세', batch: '00851', assignee: '기록 없음', status: 'RCA 보고서 검토 중' })
  expect(mapped.items[0].status).toBe('RCA 보고서 작성 중')
  expect(mapped.items[0].updatedAt).toBe('2026-12-08T09:00:00')
  expect(row.values.updated_at).toBe('2026-12-08 09:00')
  expect(row.documents[0].status).toBe('공정 엔지니어 확인 완료')
  expect(row.documents[0].action.to).toMatchObject({ path: '/reports/incidents/2/incident', state: { reportQueryTarget: { incidentId: 2, documentNo: 'INC-server', orderId: 9001, batchNo: '00851', personId: 7 } } })
  expect(row.documents[0]).not.toHaveProperty('changed')
  expect(row.documents[0].reference).not.toHaveProperty('reportId')
  expect(row.documents).toHaveLength(1)
  expect(mapped.items[0].documents).toHaveLength(2)
  expect(mapped.items[0].documents[1].documentNo).toBeNull()
  expect(incidentReportRows(mapped, {}, 7, true)[0].documents[0].action.to.path).toBe('/qa/reports/incidents/2/incident')
})
it.each([item({ incident_id: null }), item({ batch_no: 851 }), item({ display_status: undefined }), item({ display_status: '임의 상태' }), item({ documents: [{ kind: 'incident' }] })])('잘못된 계약은 배치로 사건을 추측하거나 정상 빈 값으로 바꾸지 않는다', value => {
  expect(() => readIncidentPage(page([value]))).toThrow('응답 형식')
})
it('전체 요약은 현재 페이지 건수에서 만들지 않으며 빈 목록도 정상 반환한다', () => {
  expect(readIncidentPage(page([]))).toEqual({ items: [], total: 0, limit: 20, offset: 0 })
  expect(readIncidentSummary(summary()).cards[0]).toMatchObject({ count: 42, total: 100 })
  expect(() => readIncidentSummary({ ...summary(), cards: [{ key: 'invented', pending: 1, total: 1 }] })).toThrow('응답 형식')
})
it.each(Object.entries(INCIDENT_DISPLAY_STATUSES).flatMap(([display, statuses]) => statuses.map(status => [status, display])))('업무 상태 %s는 표시 상태 %s와 분리해 보존한다', (status, display) => {
  const mapped = readIncidentPage(page([item({ status, display_status: display, pending: false })]))
  const [row] = incidentReportRows(mapped, {}, 7)
  expect(mapped.items[0]).toMatchObject({ status, displayStatus: display, pending: false })
  expect(row.values.status).toBe(display)
  expect(row.documents[0].status).toBe('공정 엔지니어 확인 완료')
  expect(mapped.items[0]).not.toHaveProperty('canEdit')
})
it('제품 선택지는 현재 사건 페이지가 아니라 전체 제품 페이지를 순회한다', async () => {
  const first = Array.from({ length: 100 }, (_, index) => ({ code: String(index) }))
  const read = vi.fn().mockResolvedValueOnce({ items: first, total: 101, limit: 100, offset: 0 })
    .mockResolvedValueOnce({ items: [{ code: 'last' }], total: 101, limit: 100, offset: 100 })
  const controller = new AbortController()
  expect(await reportProductCatalog(read, { signal: controller.signal })).toEqual([...first, { code: 'last' }])
  expect(read.mock.calls.map(args => args[0])).toEqual([{ limit: 100, offset: 0 }, { limit: 100, offset: 100 }])
  expect(read.mock.calls.every(args => args[1].signal === controller.signal)).toBe(true)
})
it('API 계층은 세 실제 GET에 접두어·반복 쿼리·쿠키·취소를 적용하고 mock 상태를 섞지 않는다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_API_REAL', ''); vi.resetModules()
  vi.stubGlobal('sessionStorage', { getItem: key => key === 'yield-auth-business-owner' ? '7' : null, setItem: vi.fn() })
  const fetch = vi.fn(async url => reply(url.startsWith('/api/v1/incidents/summary') ? summary() : url.startsWith('/api/v1/products') ? productPage() : page()))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api'), { flow } = await import('./flow')
  flow.confirmed = true; flow.sent = true
  const controller = new AbortController(), data = await api.reportQuery(readIncidentQuery({ status: ['RCA 보고서 작성 중', '완료'], product_code: ['013', '17'], offset: 0 }), { signal: controller.signal })
  expect(data.items[0]).toMatchObject({ incidentId: 2, status: 'RCA 보고서 작성 중', pending: true })
  expect(data.summary.cards[0].count).toBe(42)
  expect(fetch.mock.calls).toHaveLength(3)
  const list = fetch.mock.calls.find(([url]) => url.startsWith('/api/v1/incidents?'))
  expect(new URL('http://test' + list[0]).searchParams.getAll('status')).toEqual(['RCA 보고서 작성 중', '완료'])
  for (const [url, init] of fetch.mock.calls) {
    expect(url).not.toContain('/api/v1/api/v1')
    expect(init).toMatchObject({ method: 'GET', credentials: 'include', body: undefined })
    expect(init.signal.aborted).toBe(false)
  }
  await api.reportList()
  expect(fetch).toHaveBeenCalledTimes(3)
})
it.each([401, 403, 404, 422, 503])('실제 목록 HTTP %s는 mock·빈 결과로 대체하지 않는다', async status => {
  vi.resetModules(); vi.stubGlobal('fetch', vi.fn(async () => reply({ detail: '조회 실패', code: 'server_error' }, status)))
  const { api } = await import('./api')
  await expect(api.incidents(readIncidentQuery())).rejects.toMatchObject({ status, message: '조회 실패' })
})
it('실제 보호 목록 401은 기존 인증 관찰자에 요청 당시 세대로 알린다', async () => {
  vi.resetModules(); vi.stubGlobal('fetch', vi.fn(async () => reply({ detail: '만료' }, 401)))
  const { api } = await import('./api'), { observeAuthentication } = await import('./http')
  const expired = vi.fn(); observeAuthentication({ version: () => 9, expired })
  await api.incidentSummary().catch(() => {})
  expect(expired).toHaveBeenCalledExactlyOnceWith(9)
})

it('BE 문서 5종과 미지원 종류에서 허용된 4종만 표시·이동하고 원본·사건 total·상태는 보존한다', () => {
  const kinds = ['incident', 'rca', 'capa', 'effectiveness', 'completion', 'future']
  const source = page([item({ status: 'CAPA 진행 중', display_status: 'CAPA 진행 중', documents: kinds.map(kind => ({ kind, title: '서버 제목', document_no: 'DOC-' + kind, status_label: '서버 문서 상태', available: true })) })], { total: 25 })
  const before = structuredClone(source), mapped = readIncidentPage(source)
  for (const quality of [false, true]) {
    const [row] = incidentReportRows(mapped, {}, 7, quality)
    expect(row.documents.map(document => document.kindLabel)).toEqual(['발생 보고서', 'RCA 보고서', 'CAPA 보고서', '완료 보고서'])
    expect(row.documents.map(document => document.reference.kind)).toEqual(['incident', 'rca', 'capa', 'completion'])
    expect(row.documents.filter(document => document.action).map(document => document.reference.kind)).toEqual(quality ? ['incident'] : ['incident', 'capa', 'completion'])
    expect(row.documents.slice(1).filter(document => document.action).length).toBe(quality ? 0 : 2)
    expect(row.documents[2].reference).toMatchObject({ incidentId: 2, kind: 'capa', documentNo: 'DOC-capa', status: '서버 문서 상태' })
    expect(row.values.status).toBe('CAPA 진행 중')
  }
  expect(mapped.total).toBe(25)
  expect(source).toEqual(before)
})
it('기존 UI 다중 선택은 실제 API에 반복 display_status로 보내며 요약에는 필터를 보내지 않는다', async () => {
  const fetch = vi.fn(async () => reply(page()))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  await api.incidents(readIncidentQuery(incidentFilterChange({ key: 'status', values: ['RCA 보고서 검토 중', '완료'] })))
  const params = new URL('http://test' + fetch.mock.calls[0][0]).searchParams
  expect(params.getAll('display_status')).toEqual(['RCA 보고서 검토 중', '완료'])
  expect(params.has('status')).toBe(false)
  fetch.mockResolvedValueOnce(reply(summary()))
  await api.incidentSummary()
  expect(fetch.mock.calls[1][0]).toBe('/api/v1/incidents/summary')
})
it('Batch 851 mock 승인은 로컬 저장과 갱신 신호만 만들고 실제 목록에는 합치지 않는다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_API_REAL', ''); vi.resetModules()
  const values = new Map([['yield-auth-business-owner', '7']])
  vi.stubGlobal('sessionStorage', { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) })
  const fetch = vi.fn(async () => reply(page([item({ incident_id: 1, batch_no: '717', status: '완료' })])))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api'), { role } = await import('./role'), { reportListChanges } = await import('./reportListChanges')
  role.value = 'process'
  const before = reportListChanges.version.value
  const approved = await api.approveIncidentReport(await api.incidentReport(851))
  expect(approved.incidentApproved).toBe(true)
  expect(fetch).not.toHaveBeenCalled()
  expect(reportListChanges.version.value).toBeGreaterThan(before)
  expect(values.has('yield-user:7:yield-incident-reports')).toBe(true)
  const actual = await api.incidents(readIncidentQuery())
  expect(actual.items.map(value => [value.incidentId, value.batchNo])).toEqual([[1, '717']])
  expect(fetch).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[0][1].method).toBe('GET')
}, 10000)


it.each([false,true].flatMap(quality=>[null,'','   '].map(number=>[quality,number])))('목록 QA=%s는 미발급 번호 %j 행만 숨기고 발급됐지만 unavailable인 문서와 원본을 유지한다',(quality,number)=>{
  const raw=page([item({documents:[
    {kind:'incident',title:'발생',document_no:'INC-server',status_label:'확인 완료',available:true},
    {kind:'capa',title:'CAPA',document_no:number,status_label:'작성 전',available:true},
    {kind:'rca',title:'RCA',document_no:'RCA-issued',status_label:'기존 상태',available:false},
    {kind:'completion',title:'완료',document_no:number,status_label:'작성 전',available:false},
  ]})]),beforeRaw=JSON.stringify(raw),mapped=readIncidentPage(raw),beforeMapped=JSON.stringify(mapped)
  const context={q:'717',product_code:['17','13'],sort:'batch',order:'asc',limit:'20',offset:'40',opened:['incident:2']}
  const rows=incidentReportRows(mapped,context,quality?8:7,quality)
  expect(rows).toHaveLength(1);expect(rows[0].documents.map(d=>d.number)).toEqual(['INC-server','RCA-issued'])
  expect(rows[0].documents[1]).toMatchObject({number:'RCA-issued',action:null,status:'기존 상태'})
  expect(rows[0].documents[0].action.to.state.reportQueryTarget.returnTo).toEqual({path:quality?'/qa/reports':'/reports',query:context})
  expect(mapped.items[0].documents).toHaveLength(4);expect(JSON.stringify(mapped)).toBe(beforeMapped);expect(JSON.stringify(raw)).toBe(beforeRaw)
  expect(mapped.total).toBe(1);expect(rows[0].id).toBe('incident:2')
})
it('문서가 전부 발급 전이어도 사건 행·건수·펼침 키는 유지하고 하위 보고서 행만 비운다',()=>{
  const mapped=readIncidentPage(page([item({documents:[{kind:'capa',title:'CAPA',document_no:null,status_label:'작성 전',available:false}]})]))
  for(const quality of [false,true]){
    const [row]=incidentReportRows(mapped,{},7,quality)
    expect(row.id).toBe('incident:2');expect(row.documents).toEqual([]);expect(mapped.total).toBe(1);expect(mapped.items[0].documents).toHaveLength(1)
  }
})
