import { expect, it } from 'vitest'
import { capaPlan, capaPlanMatches, planForRequest, processRcaScenario } from './data/qaCapa'
import { rcaReport } from './data/reports'
import { rca } from './data/rca'
import { batchCase } from './data/batchCase'

function current() {
  const { report } = processRcaScenario(rcaReport[851], rca[851], batchCase[851])
  const { analysis, ...body } = structuredClone(report)
  return { report: body, analysis }
}

it('신규 생성은 제공 문서의 원인 연결을 보고서·분석에 함께 보관하고 기존 로트·셋업 관측 자료를 수정하지 않는다', () => {
  const before = JSON.stringify([rcaReport, rca, batchCase]), request = current()
  const plan = planForRequest(request)
  expect(plan.causes.map(cause => [cause.id, cause.title])).toEqual([['R1', '개방 대기 중 혼합분말 흡습']])
  expect(plan.causes[0].reference).toEqual({ document: 'RCA-SIM-02', version: 'v1.0', id: 'R1' })
  expect(request.analysis.causes[0].reference).toEqual(plan.causes[0].reference)
  const whyText = [
    '치핑 5,200정을 선별하면서 수율이 하한에 미달했다.',
    '모서리 손상은 금형 배출 직후 확인됐으며 배출력이 상승한 구간에 집중됐다.',
    '재현시험에서 투입 전 수분이 높은 개방 조건의 배출력과 치핑률이 높았다.',
    '개방 대기 중 수분이 0.6%p 증가했고 밀폐 조건에서는 0.1%p 증가했다.',
    '당시 제조지시와 작업 절차는 개방·밀폐 대기를 모두 허용했다.',
  ]
  expect(request.analysis.causes[0].whys).toEqual(whyText.map(q => ({ q, confirmed: true })))
  expect(request.report.sections.find(section => section.no === 5).rows.map(row => row.v)).toEqual(whyText)
  expect(JSON.stringify([rcaReport, rca, batchCase])).toBe(before)
  expect(rca[851].causes.map(cause => cause.short)).toEqual(['주성분 로트 205', '셋업 장기화'])
})

it('같은 제품·배치와 같은 R1 번호·문구만으로 기존 제출본이나 분석 없는 자료에 흡습 CAPA를 연결하지 않는다', () => {
  const old = { report: structuredClone(rcaReport[851]), analysis: { code: 13, batch: 851, causes: structuredClone(rca[851].causes) } }
  expect(planForRequest(old)).toBeNull()
  old.report.sections.find(section => section.no === 4).rows[0].v = capaPlan.root.title
  old.analysis.causes[0].short = capaPlan.root.title
  expect(planForRequest(old)).toBeNull()
  expect(planForRequest({ report: current().report })).toBeNull()
  expect(planForRequest(null)).toBeNull()
})

it('다른 사건·다른 분석 문서·다른 원인 버전·변경된 확정 본문은 연결을 거부한다', () => {
  for (const edit of [
    request => request.report.code = 23,
    request => request.report.batch = 850,
    request => request.analysis.code = 23,
    request => request.analysis.causes[0].reference.document = 'other-document',
    request => request.analysis.causes[0].reference.version = 'other-version',
    request => request.report.sections.find(section => section.no === 4).rows.find(row => row.cause).v = '다른 확정 원인',
    request => request.report.sections.find(section => section.no === 4).rows.find(row => row.k === 'R1 채택 이유 및 검증 근거').v = '제출 전에 바뀐 다른 원인 설명',
  ]) {
    const request = current()
    edit(request)
    expect(planForRequest(request)).toBeNull()
  }
})

it('여러 실제 원인은 순서와 무관하게 연결하며 조치 없는 실제 원인을 지우거나 R1 조치를 재사용하지 않는다', () => {
  const request = current()
  request.analysis.causes.unshift({ id: 'other-root', short: '다른 실제 원인' })
  const plan = planForRequest(request)
  expect(plan.causes.map(cause => cause.id)).toEqual(['other-root', 'R1'])
  expect(plan.causes[0]).toMatchObject({ missing: true, actions: [], documents: [] })
  expect(plan.causes[1].actions.map(action => action.actionId)).toEqual(['ACT-001', 'ACT-002'])
  expect(capaPlanMatches(request, { ...plan, causes: [...plan.causes].reverse() })).toBe(true)
  const changed = structuredClone(plan)
  changed.causes[1].reference.document = 'other-document'
  expect(capaPlanMatches(request, changed)).toBe(false)
  expect(capaPlanMatches(request, { root: plan.root, actions: plan.actions })).toBe(false)
})

it('720의 기존 비교 원인·조치를 복원하고 684·563과 미제공 문서 본문은 비워 둔다', () => {
  const plan = planForRequest(current()), cases = plan.causes[0].similar.cases
  expect(cases.find(item => item.no === 720).causes.map(cause => cause.title)).toEqual(['타정압 저하', '과립 수분 저하'])
  expect(cases.find(item => item.no === 720).actions).toEqual({ CA: '타정압 설정값 · 교정 이력 확인', PA: '설정 확인 절차 보완 · 작업자 교육' })
  for (const no of [684, 563]) expect(cases.find(item => item.no === no).causes).toBeUndefined()
  for (const doc of plan.causes[0].documents) expect(doc.sections.find(section => section.no === 1).body).toEqual([])
})
