import { afterEach, expect, it, vi } from 'vitest'
import { createRcaReadApi, readRcaResult, readRcaEvidence } from './rcaReadApi'
import { RCA_CATEGORIES, rcaIncidentId } from './rcaReadContract'

const point = (batch_no, value, is_focus = false) => ({ batch_no, value, is_focus, is_outlier: false })
function resultBody() {
  return { incident_id: 9, rca_id: 40, rca_no: 'RCA-TEST', run: null, steps: [],
    focus: { batch_no: '00717', process_name: '타정', yield_pct: '94.2', yield_lower_limit: '95', shortfall_pct: null },
    cause_candidates: ['R1', '?', '?'].map((label, i) => ({ label, process_tag: '타정', title: `가설 ${i}`, subtitle: '서버 설명', value: null,
      value_number: null, value_unit: null, review_status: i ? '보류' : '채택', hypothesis_codes: [`H${i}`], priority: i + 1, score: 0 })),
    factors: [{ order: 1, variable: 'time', label: '시간', unit: '분', category_6m: '방법', current_value: '10분', usual_value: null,
      current_number: 10, usual_number: null, related_causes: ['보류'], series: [point('716', null), point('00717', 10, true)] }],
    six_m: RCA_CATEGORIES.map(item => ({ category_6m: item.name, status: '결과', title: null, detail: null, cause_label: null, review_status: '기각' })),
    five_whys: [{ hypothesis_code: 'H0', cause_label: 'R1', title: '확인 가설', review_status: '채택', stop_reason: null,
      steps: [{ seq: 1, question: '<script>질문</script>', answer: '서버 답변', confirmation: '추정', evidence: [{ kind: 'domain', summary: '문서 미제공', ref: null }] }] }],
    hypotheses: [], similar_cases: [], limitations: null }
}
function evidenceBody(name = '방법') {
  return { incident_id: 9, category_6m: name, summary: '가설 설명', current_label: '이번', usual_label: '평소',
    series: [{ variable: 'time', label: '시간', unit: '분', points: [point('716', null), point('00717', 10, true)] }],
    rows: [{ data_item: '시간', current_value: null, usual_value: '3분', source_system: 'MES', data_detail: null, related_causes: ['R1', '기각'], variable: 'time' }] }
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
it('사건·RCA·배치 식별자와 점수·실행 기록 부재를 구분해 보존한다', () => {
  const r = readRcaResult(resultBody(), '9')
  expect(r).toMatchObject({ incident_id: 9, rca_id: 40, batch: '00717', rcaNo: 'RCA-TEST', run: null })
  expect(r.cards[0]).toMatchObject({ value: null, score: 0, review_status: '채택' })
  expect(new Set(r.cards.map(item => item.key)).size).toBe(3)
  expect(r.cards.slice(1).every(item => item.id === '?' && item.open)).toBe(true)
})
it('null을 0으로 바꾸지 않고 기각·보류·추정과 근거 문장을 보존한다', () => {
  const r = readRcaResult(resultBody(), 9)
  expect(r.focus.shortfall_pct).toBeNull()
  expect(r.charts[0]).toMatchObject({ values: [null, 10], focuses: [false, true], used: [], tags: ['보류'] })
  expect(r.six.every(cell => cell.review_status === '기각' && cell.result === '기각')).toBe(true)
  expect(r.whys[0].whys[0]).toMatchObject({ q: '<script>질문</script>', a: '서버 답변', confirmed: false, evidenceText: '문서 미제공' })
  expect(r).not.toHaveProperty('as_of')
})
it.each([null, 0, -1, '0', '01', '1/rca', 'abc', 1.1, Number.MAX_SAFE_INTEGER + 1])('잘못된 사건 ID %s는 경로에 넣지 않는다', id => {
  expect(() => rcaIncidentId(id)).toThrow()
})
it('요청 사건·시계열의 초점 배치가 다르면 다른 자료로 대체하지 않는다', () => {
  expect(() => readRcaResult(resultBody(), 717)).toThrow()
  const body = resultBody(); body.factors[0].series[1].batch_no = '999'
  expect(() => readRcaResult(body, 9)).toThrow()
})
it('서버 유사 사례의 null·소수·문자·차이를 보존하고 판정이나 양의 막대를 만들지 않는다', () => {
  const body = resultBody()
  body.similar_cases = [{ batch_no: '716', reason: '서버 선정 사유', work_start: null, rows: [
    { variable: 'yield', label: '수율', unit: '%', focus_value: 94.2174, case_value: 0, diff: 94.2174 },
    { variable: 'missing', label: '누락', unit: null, focus_value: null, case_value: 1, diff: null },
    { variable: null, label: '로트', unit: null, focus_text: 'LOT-A', case_text: 'LOT-A', diff: null },
    { variable: 'temperature', label: '온도', unit: '℃', focus_value: -2, case_value: -1, diff: -1 },
  ] }]
  const value = readRcaResult(body, 9).similar
  expect(value).toMatchObject({ real: true, now: { no: '00717' }, cases: [{ no: '716', when: '기록 없음' }] })
  expect(value.cases[0].rows).toMatchObject([
    { current: '94.2174', previous: '0', difference: '+94.2174', widths: ['100%', '0%'], bad: false },
    { current: '기록 없음', difference: '기록 없음', widths: null },
    { current: 'LOT-A', previous: 'LOT-A', difference: '기록 없음', widths: null },
    { current: '-2', previous: '-1', difference: '-1', widths: null },
  ])
})
it.each([null, 'no-number', Infinity, ''])('잘못된 숫자 %s와 누락 필수 목록을 빈 결과로 가장하지 않는다', value => {
  const body = resultBody(); body.factors = null
  expect(() => readRcaResult(body, 9)).toThrow()
  if (value !== null) {
    const b = resultBody(); b.factors[0].series[0].value = value
    expect(() => readRcaResult(b, 9)).toThrow()
  }
})
it('유효하지 않은 실행 상태와 실행 ID를 거부한다', () => {
  const body = resultBody(); body.run = { run_id: '9', run_no: 1, status: 'done' }
  expect(() => readRcaResult(body, 9)).toThrow()
  body.run = { run_id: '12345678-1234-1234-1234-123456789abc', run_no: 1, status: 'succeeded' }
  expect(() => readRcaResult(body, 9)).toThrow()
})
it.each(RCA_CATEGORIES)('$name 범주는 명시적인 서버 쿼리로 보낸다', async ({ id, name }) => {
  const get = vi.fn().mockResolvedValue(evidenceBody(name)), signal = new AbortController().signal
  const api = createRcaReadApi({ get })
  await api.evidence(9, id, readRcaResult(resultBody(), 9), { signal })
  expect(get).toHaveBeenCalledWith('/rca/9/evidence', { category_6m: name }, { signal, expectedStatus: 200 })
})
it('근거의 사건·범주·초점 배치를 대조하고 없는 범주는 호출하지 않는다', async () => {
  const result = readRcaResult(resultBody(), 9), body = evidenceBody()
  expect(() => readRcaEvidence({ ...body, incident_id: 1 }, 9, 'method', result)).toThrow()
  expect(() => readRcaEvidence(body, 9, 'machine', result)).toThrow()
  body.series[0].points[1].batch_no = '999'
  expect(() => readRcaEvidence(body, 9, 'method', result)).toThrow()
  const get = vi.fn(); await expect(createRcaReadApi({ get }).evidence(9, 'unknown', result)).rejects.toThrow()
  expect(get).not.toHaveBeenCalled()
})
it('빈 근거와 기록 부재는 보존하며 가설의 기각 판정을 채택 근거로 바꾸지 않는다', () => {
  const r = readRcaResult(resultBody(), 9), body = evidenceBody()
  const value = readRcaEvidence(body, 9, 'method', r)
  expect(value.table.rows[0]).toMatchObject({ used: ['R1'], statuses: ['기각'], cells: ['시간', '기록 없음', '3분'] })
  expect(value.extra.rows[0].k).toBe('가설 (기각)')
  expect(value.charts[0].values).toEqual([null, 10])
  expect(readRcaEvidence({ ...body, rows: [], series: [], summary: null }, 9, 'method', r)).toMatchObject({ charts: [], usedBy: [], table: { rows: [] } })
})
it.each([401, 403, 404, 422, 503, 0])('결과·근거 HTTP %s를 mock이나 빈 결과로 바꾸지 않는다', async status => {
  const failure = { status }, get = vi.fn().mockRejectedValue(failure), api = createRcaReadApi({ get })
  await expect(api.result(9)).rejects.toBe(failure)
  await expect(api.evidence(9, 'method', readRcaResult(resultBody(), 9))).rejects.toBe(failure)
})
it('실제 API 계층은 정확한 /api/v1 접두어와 세션 쿠키로 두 GET만 호출한다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(resultBody()))).mockResolvedValueOnce(new Response(JSON.stringify(evidenceBody())))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  const r = await api.rcaResult(9); await api.rcaEvidence(9, 'method', r)
  expect(fetch.mock.calls.map(call => call[0])).toEqual(['/api/v1/rca/9', '/api/v1/rca/9/evidence?category_6m=%EB%B0%A9%EB%B2%95'])
  for (const [, options] of fetch.mock.calls) expect(options).toMatchObject({ method: 'GET', credentials: 'include' })
})
it('계약 밖의 mock 렌더링 필드를 소비하지 않고 원본 자료로만 보존한다', () => {
  const body = resultBody(); body.reference = { symbols: 'unknown' }; body.actions = ['unknown']
  body.factors[0].plot = { line: 'unknown' }
  const result = readRcaResult(body, 9)
  expect(result).not.toHaveProperty('reference'); expect(result).not.toHaveProperty('actions')
  expect(result.charts[0]).not.toHaveProperty('plot')
  expect(result.raw).toBe(body); expect(result.charts[0].raw).toBe(body.factors[0])
  delete body.run; expect(() => readRcaResult(body, 9)).toThrow()
})
it('all만으로 실제 RCA 읽기를 켜거나 mock 읽기로 대체하지 않는다', async () => {
  vi.stubEnv('VITE_API_REAL', 'all'); vi.stubEnv('VITE_RCA_READ_API', '')
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  await expect(api.rcaResult(9)).rejects.toThrow('준비되지')
  expect(fetch).not.toHaveBeenCalled()
})
it('HTTP 제한 시간에 실제 요청을 취소하고 통신 오류와 다른 시간 초과 메시지를 유지한다', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn((_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('abort', 'AbortError')), { once: true })
  })))
  const pending = createRcaReadApi().result(9, { timeout: 25 })
  const check = expect(pending).rejects.toMatchObject({ status: 0, message: '서버가 제때 답하지 않았습니다' })
  await vi.advanceTimersByTimeAsync(25)
  await check
})
