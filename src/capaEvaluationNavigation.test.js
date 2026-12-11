import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { computed } from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'
import { capaEvaluationBack } from './capaEvaluationNavigation'
import { capaIncidentTarget } from './capaFinalReportNavigation'
import { incidentRouteQuery, readIncidentQuery, incidentOpened } from './incidentQuery'
import { readIncidentPage, incidentReportRows } from './incidentReports'
import { rawEffectiveness, effectiveness } from '../tools/fixtures/capaEffectivenessWrite'

const user = { personId: 8, role: 'quality' }, fallback = { label: 'CAPA', to: '/qa/capa' }
const context = () => ({ q: '검색', status: ['CAPA 진행 중'], display_status: ['완료'], product_code: ['0013', '0017'],
  pending_only: 'true', sort: 'batch', order: 'asc', limit: '50', offset: '100', opened: ['incident:29'] })
const origin = (query = context()) => ({ personId: 8, role: 'quality', incidentId: 29, path: '/qa/reports', query,
  identity: { code: '0013', batch: '851' } })
const state = (query = context()) => ({ qaReportOrigin: origin(query) })
const routeQuery = { code: '0013', batch: '851', incidentId: '29', q: '경로의 다른 검색어' }
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  return value
}
let fetch
beforeEach(() => {
  fetch = vi.fn(() => { throw new Error('평가 복귀 검사는 서버 요청을 하지 않는다') })
  vi.stubGlobal('fetch', fetch); vi.stubEnv('VITE_API_REAL', 'capaReport,completionReport')
})
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

function screenBack(data, history, current = user, real = true) {
  const descriptor = parse(readFileSync(new URL('./views/QaCapaEvaluation.vue', import.meta.url), 'utf8')).descriptor
  const compiled = compileScript(descriptor, { id: 'evaluation-return-contact' })
  const declaration = compiled.scriptSetupAst.filter(node => node.type === 'VariableDeclaration').flatMap(node => node.declarations).find(node => node.id.name === 'back')
  const expression = descriptor.scriptSetup.content.slice(declaration.init.start, declaration.init.end)
  const mockBack = vi.fn(() => ({ label: '기존 mock 복귀', to: '/mock-original' }))
  const values = { processMode: { value: false }, computed, realQuery: { value: real }, data: { value: data }, route: { query: routeQuery, params: { old: 'identity' } },
    window: { history: { state: history } }, auth: { user: current }, capaEvaluationBack, capaEvaluationBackLink: mockBack }
  const result = new Function(...Object.keys(values), `return (${expression}).value`)(...Object.values(values))
  return { result, mockBack }
}

describe('평가 화면 일반 목록 소비 연결', () => {
  it('실제 정규화 DTO의 숫자 incident_id·문자 제품/배치를 공통 검증에 연결하고 본문·baseline을 바꾸지 않는다', () => {
    const raw = rawEffectiveness(), dto = effectiveness(), before = structuredClone(dto), history = freeze(state())
    expect(dto.report).toBeUndefined()
    expect(screenBack(freeze(dto), history).result).toEqual({ label: '보고서 관리', to: { path: '/qa/reports', query: context() } })
    expect(dto).toEqual(before); expect(rawEffectiveness()).toEqual(raw)
  })
  it('검색·배열 필터·정렬·페이지·펼침을 보존하고 반환 배열을 복사한다', () => {
    const history = freeze(state()), result = capaEvaluationBack(effectiveness(), routeQuery, history, user)
    expect(result.to.query).toEqual(context())
    expect(result.to.query.product_code).not.toBe(history.qaReportOrigin.query.product_code)
    expect(result.to.query.opened).not.toBe(history.qaReportOrigin.query.opened)
  })
  it.each([undefined, null, {}, [], 'old'])('직접 진입·목록 origin 없는 history %j는 기존 CAPA 기본 복귀를 쓴다', history => {
    expect(screenBack(effectiveness(), history).result).toEqual(fallback)
  })
  it.each([null, { personId: 9, role: 'quality' }, { personId: '8', role: 'quality' }, { personId: 8, role: 'process' }])('현재 사용자가 달라지거나 없으면 경로 query에서 사용자/권한을 추정하지 않는다: %j', current => {
    expect(screenBack(effectiveness(), state(), current).result).toEqual(fallback)
  })
  it('동일 제품·배치의 다른 사건 origin도 공통 검증으로 차단한다', () => {
    const history = state(); history.qaReportOrigin.incidentId = 30
    expect(capaEvaluationBack(effectiveness(), routeQuery, history, user)).toEqual(fallback)
  })
  it.each([
    ['문자 사건 ID', { incident_id: '29' }], ['사건 ID 누락', { incident_id: undefined }], ['사건 ID null', { incident_id: null }],
    ['숫자 제품', { product_code: 13 }], ['제품 누락', { product_code: undefined }], ['빈 제품', { product_code: '' }],
    ['숫자 배치', { batch_no: 851 }], ['배치 null', { batch_no: null }], ['배치 누락', { batch_no: undefined }],
    ['다른 제품', { product_code: '0017' }], ['다른 배치', { batch_no: '852' }],
  ])('%s는 변환·query/mock 보충 없이 거절한다', (_, change) => {
    const dto = { ...effectiveness(), ...change, report: { code: '0013', batch: '851' } }
    expect(capaEvaluationBack(dto, routeQuery, state(), user)).toEqual(fallback)
  })
  it.each([undefined, null])('DTO %j일 때 사건/제품/배치를 현재 route에서 보충하지 않는다', dto => {
    expect(capaEvaluationBack(dto, routeQuery, state(), user)).toEqual(fallback)
  })
  it.each([{ object: { value: 'invalid' } }, { number: 20 }, { boolean: false }, { product_code: ['0013', undefined] }])('잘못된 query %j는 공통 검증을 우회하지 않는다', query => {
    expect(capaEvaluationBack(effectiveness(), routeQuery, state(query), user)).toEqual(fallback)
  })
  it('명시적 빈 문자열·빈 배열은 현재 공통 helper의 허용 의미를 유지한다', () => {
    const query = { q: '', product_code: [], status: [], display_status: [], opened: [] }
    expect(capaEvaluationBack(effectiveness(), routeQuery, state(query), user).to.query).toEqual(query)
  })
  it('유효한 알림 복귀가 일반 목록 origin보다 우선하며 목록 행 초점을 보존한다', () => {
    const query = { q: '알림 출발', product_code: ['0013'] }, history = { ...state(), notificationDocumentOrigin: {
      personId: 8, role: 'quality', incidentId: 29, productCode: '0013', batchNo: '851', kind: 'effectiveness', returnTo: { path: '/qa/reports', query } } }
    expect(screenBack(effectiveness(), freeze(history)).result.to).toEqual({ path: '/qa/reports', query,
      state: { reportQueryListFocus: { personId: 8, incidentId: 29 } } })
  })
  it('다른 사용자의 알림 문맥을 유효한 일반 origin으로 우회하지 않는다', () => {
    const history = { ...state(), notificationDocumentOrigin: { personId: 9, role: 'quality', incidentId: 29, productCode: '0013', batchNo: '851',
      kind: 'effectiveness', returnTo: { path: '/qa/reports', query: { q: '이전 계정' } } } }
    expect(capaEvaluationBack(effectiveness(), routeQuery, history, user)).toEqual({ label: '보고서 관리', to: { path: '/qa/reports' } })
  })
  it('잘못된 일반 origin과 직접 진입의 기본 복귀를 유지하고 mock 경로는 기존 계산을 쓴다', () => {
    const history = state(); history.qaReportOrigin.path = '/reports'
    expect(screenBack(effectiveness(), history).result).toEqual(fallback)
    const mock = screenBack({ identity: { old: true } }, state(), user, false)
    expect(mock.result.to).toBe('/mock-original'); expect(mock.mockBack).toHaveBeenCalledOnce()
  })
})

async function fromList({ pending = true, q = '검색' } = {}) {
  const { reportListDocumentTargets } = await import('./reportListDocumentTargets')
  const query = incidentRouteQuery(readIncidentQuery({ q, pending_only: pending, status: ['CAPA 진행 중'], display_status: ['완료'],
    product_code: ['0013', '0017'], incident_type: ['수율 일탈'], sort: 'batch', order: 'asc', limit: '50', offset: '100' }), ['incident:29'])
  const item = { incident_id: 29, incident_no: 'INC-fixture', incident_type: '수율 일탈', incident_type_label: '수율 일탈', product_code: '0013',
    product_name: 'fixture', batch_no: '851', order_id: 12, step_no: 3, process_name: '타정', status: '완료', display_status: '완료',
    assignee: { role: '품질 담당자', person_id: 8, person_name: null }, updated_at: '2026-12-09T12:00:00+09:00', pending: false,
    documents: ['incident', 'rca', 'capa', 'completion'].map(kind => ({ kind, title: kind, document_no: kind === 'capa' ? 'CAPA-fixture' : kind+'-fixture', status_label: '완료', available: true })) }
  const page = readIncidentPage({ items: [item], total: 1, limit: 20, offset: 0 })
  const [row] = reportListDocumentTargets(incidentReportRows(page, query, 8, true), { owner: { ...user, version: 3 }, path: '/qa/reports', query })
  const capa = row.documents.find(document => document.reference.kind === 'capa').action.to
  // 현재 CAPA→평가 UI 호출은 없다. 기존 helper의 문맥 전달 계약만 연결한 fixture다.
  const evaluation = capaIncidentTarget(29, 'evaluation', capa.query, capa.state)
  return { query, capa, evaluation }
}
it('실제 목록 생성·CAPA 목적지·평가 target 전달 계약·화면 소비에서 현재 허용 문맥을 복원한다', async () => {
  const { query, capa, evaluation } = await fromList(), before = structuredClone(evaluation.state)
  expect(capa.path).toBe('/qa/capa/incidents/29/report'); expect(evaluation.path).toBe('/qa/capa/incidents/29/evaluation')
  const result = screenBack(effectiveness(), evaluation.state).result
  expect(result.to).toEqual({ path: '/qa/reports', query })
  expect(evaluation.state).toEqual(before)
})
describe('C 의존 실패: 입력을 정리하지 않은 실제 생성 query', () => {
  it.each([{ pending: false, q: '' }, { pending: false, q: '검색' }, { pending: true, q: '' }])('%j도 정상 사용자·사건의 목록 문맥을 복원해야 한다', async input => {
    const { query, evaluation } = await fromList(input), before = structuredClone(evaluation.state)
    // undefined는 입력에 그대로 둔다. 반환된 목록 의미·행 상태 보존을 요구한다.
    const result = screenBack(effectiveness(), evaluation.state).result
    expect(result.to).toHaveProperty('path', '/qa/reports')
    expect(readIncidentQuery(result.to.query)).toEqual(readIncidentQuery(query))
    expect(incidentOpened(result.to.query)).toEqual(incidentOpened(query))
    expect(evaluation.state).toEqual(before)
  })
})


it('알림에서 평가로 진입한 뒤 대시보드 복귀는 같은 사건 CAPA 영역을 지정한다', () => {
  const dto = effectiveness()
  const history = { notificationDocumentOrigin: { personId: 8, role: 'quality', incidentId: dto.incident_id, productCode: dto.product_code, batchNo: dto.batch_no, kind: 'effectiveness', returnTo: { path: '/qa/monitoring/history', query: { code: dto.product_code, batch: dto.batch_no, span: '0' } } } }
  const back = capaEvaluationBack(dto, {}, history, user)
  expect(back.label).toBe('수율 대시보드')
  expect(back.to.path).toBe('/qa/monitoring/history')
  expect(back.to.query.span).toBe('0')
  expect(back.to.state.qaServerWorkflowFocus).toEqual({ personId: 8, role: 'quality', incidentId: dto.incident_id, code: dto.product_code, batch: dto.batch_no, stage: 'capa' })
})
