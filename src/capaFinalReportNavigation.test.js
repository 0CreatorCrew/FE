import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { capaIncidentBack } from './capaFinalReportNavigation'
import { notificationCapaBack } from './notificationCapaNavigation'

const user = { personId: 8, role: 'quality' }
const data = { incident_id: 27, report: { code: '0017', batch: '00717' } }
const routeQuery = { q: '이전 계정 검색', opened: ['incident:99'], offset: '100', origin: 'old' }
const query = () => ({ q: '717 검색', product_code: ['0017', '0013'], status: ['완료'], sort: 'batch', order: 'asc', limit: '50', offset: '100', opened: ['incident:27', 'incident:31'] })
const origin = () => ({ personId: 8, incidentId: 27, path: '/qa/reports', query: query() })
const state = (value = origin(), key = 'qaReportOrigin') => ({ [key]: value, reportQueryListFocus: { personId: 99, incidentId: 99 } })
const fallback = { label: '보고서 관리', to: { path: '/qa/reports' } }
const back = (value = origin(), current = user, response = data) => capaIncidentBack(response, routeQuery, state(value), current)
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  return value
}

describe('실제 보고서의 현재 QA·사건에 속한 복귀 문맥', () => {
  it.each(['qaIncidentOrigin', 'qaReportOrigin'])('%s의 같은 사용자·사건은 검색·배열 query와 목록 행 상태를 복원한다', key => {
    const context = freeze(state(origin(), key)), before = structuredClone(context)
    const result = capaIncidentBack(data, freeze(routeQuery), context, user)
    expect(result).toEqual({ label: '보고서 관리', to: { path: '/qa/reports', query: query() } })
    result.to.query.product_code.push('9999'); result.to.query.opened.push('incident:99')
    expect(context).toEqual(before)
    expect(result.to).not.toHaveProperty('state')
  })
  it.each(['/qa/reports', '/qa/monitoring', '/qa/monitoring/history'])('허용 경로 %s와 명시된 QA 역할을 보존한다', path => {
    const value = { ...origin(), path, role: 'quality', identity: { code: '0017', batch: '00717' } }
    expect(back(value)).toEqual({ label: path === '/qa/reports' ? '보고서 관리' : '수율 대시보드', to: { path, query: query() } })
  })
  it('선택형 query가 없는 정상 기록과 URL의 null query 값도 원본 변경 없이 지원한다', () => {
    const value = origin(); delete value.query
    expect(back(value).to.query).toEqual({})
    value.query = { flag: null, flags: ['a', null] }
    expect(back(value).to.query).toEqual(value.query)
    expect(back(value).to.query.flags).not.toBe(value.query.flags)
  })
  it.each([undefined, null, {}, { role: 'quality' }, { personId: '8', role: 'quality' }, { personId: 0, role: 'quality' },
    { personId: -1, role: 'quality' }, { personId: 1.5, role: 'quality' }, { personId: NaN, role: 'quality' },
    { personId: Number.MAX_SAFE_INTEGER + 1, role: 'quality' }, { personId: 9, role: 'quality' }, { personId: 8 },
    { personId: 8, role: 'process' }, { personId: 8, role: '품질 담당자' }])('현재 사용자 형식·소유자·QA 역할이 유효하지 않으면 문맥을 버린다: %j', current => {
    expect(capaIncidentBack(data, routeQuery, state(), current)).toEqual(fallback)
  })
  it.each([
    ['소유자 누락', value => { delete value.personId }], ['문자 소유자', value => { value.personId = '8' }],
    ['이전 계정', value => { value.personId = 9 }], ['역할 불일치', value => { value.role = 'process' }],
    ['잘못된 역할', value => { value.role = null }], ['사건 누락', value => { delete value.incidentId }],
    ['문자 사건', value => { value.incidentId = '27' }], ['같은 제품·배치의 다른 사건', value => { value.incidentId = 28; value.identity = { code: '0017', batch: '00717' } }],
    ['제품 불일치', value => { value.identity = { code: '17' } }], ['배치 불일치', value => { value.identity = { batch: '717' } }],
    ['제공된 제품 null', value => { value.identity = { code: null } }], ['제품 직접 필드 불일치', value => { value.productCode = 'other' }],
    ['배치 직접 필드 불일치', value => { value.batchNo = 'other' }], ['코드 직접 필드 불일치', value => { value.code = 'other' }],
    ['identity 역할 불일치', value => { value.identity = { role: 'process' } }], ['잘못된 identity', value => { value.identity = [] }], ['잘못된 query', value => { value.query = 'q=old' }],
    ['객체 query/state 혼입', value => { value.query = { qaReportOrigin: { personId: 99 } } }],
  ])('%s이면 route query·검색·행 초점·state를 기본 복귀에 유출하지 않는다', (_, mutate) => {
    const value = origin(); mutate(value)
    expect(back(value)).toEqual(fallback)
  })
  it.each(['/reports', '/qa/reports/', '/qa/reports?opened=old', '/qa/reports#old', '/qa/monitoring/../reports', '/qa/monitoring/history/extra', 'https://example.com/qa/reports', null])('변조·허용되지 않은 경로 %s는 거절한다', path => {
    expect(back({ ...origin(), path })).toEqual(fallback)
  })
  it.each([null, undefined, [], {}, 'old'])('직접 진입·잘못된 history %j는 예외 없이 안전한 기본 경로로 간다', history => {
    expect(capaIncidentBack(data, routeQuery, history, user)).toEqual(fallback)
  })
  it.each([null, {}, { incident_id: 27 }, { incident_id: 27, report: { code: '0017' } }, { incident_id: '27', report: data.report }, { incident_id: 0, report: data.report }, { incident_id: 28, report: data.report }])('현재 실제 사건을 확인하지 못하면 복원하지 않는다: %j', response => {
    expect(back(origin(), user, response)).toEqual(fallback)
  })
  it('현재 사용자 생략과 소유자 없는 레거시 기록을 임의 보충하지 않는다', () => {
    expect(capaIncidentBack(data, routeQuery, state())).toEqual(fallback)
    expect(back({ path: '/qa/reports', identity: { code: '0017', batch: '00717' }, query: query() })).toEqual(fallback)
  })
  it('우선 origin이 잘못됐으면 다른 origin으로 우회하지 않는다', () => {
    expect(capaIncidentBack(data, routeQuery, { qaIncidentOrigin: { ...origin(), personId: 9 }, qaReportOrigin: origin() }, user)).toEqual(fallback)
  })
})

describe('알림 복귀 우선 처리와 실제 호출 경로', () => {
  it.each([8, 9])('알림 소유자 %s의 기존 결과를 일반 origin으로 덮어쓰지 않는다', personId => {
    const context = state({ ...origin(), path: '/qa/monitoring' })
    context.notificationDocumentOrigin = { personId, role: 'quality', incidentId: 27, productCode: '0017', batchNo: '00717', kind: 'completion', returnTo: { path: '/qa/reports', query: query() } }
    const result = notificationCapaBack(data, context, user) ?? capaIncidentBack(data, routeQuery, context, user)
    expect(result).toEqual(personId === 8 ? { label: '보고서 관리', to: { path: '/qa/reports', query: query(), state: { reportQueryListFocus: { personId: 8, incidentId: 27 } } } } : fallback)
  })
  it.each(['QaCapaReport', 'QaCompletionReport'])('%s의 두 호출은 현재 사용자를 전달하고 기존 알림 우선순위를 유지한다', name => {
    const source = readFileSync(new URL(`./views/${name}.vue`, import.meta.url), 'utf8')
    const calls = source.match(/capaIncidentBack\(data\.value, route\.query, window\.history\.state, auth\.user\)/g)
    expect(calls).toHaveLength(2)
    expect(source.match(/notificationCapaBack\(data\.value, window\.history\.state, auth\.user\) \?\? capaIncidentBack/g)).toHaveLength(2)
  })
})

it('최상위 undefined만 생략하고 빈 문자열·null·빈 배열·배열 순서를 보존한다', () => {
  const history = freeze(state({ ...origin(), query: { omitted: undefined, q: '', flag: null, empty: [], ordered: ['b', null, 'a'] } }))
  const before = structuredClone(history), result = capaIncidentBack(data, routeQuery, history, user)
  expect(result.to).toEqual({ path: '/qa/reports', query: { q: '', flag: null, empty: [], ordered: ['b', null, 'a'] } })
  expect(result.to.query.empty).not.toBe(history.qaReportOrigin.query.empty)
  expect(result.to.query.ordered).not.toBe(history.qaReportOrigin.query.ordered)
  expect(Object.hasOwn(history.qaReportOrigin.query, 'omitted')).toBe(true)
  expect(history).toEqual(before)
})
it.each([{}, 0, false, () => {}, [['nested']], [undefined], ['valid', undefined], [1], [false]])('undefined와 허용하지 않은 값 %j가 공존하면 전체 query를 거부한다', value => {
  expect(back({ ...origin(), query: { omitted: undefined, bad: value, q: '검색' } })).toEqual(fallback)
})
