import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createProcessIncidentFocus, processIncidentBackLink, processIncidentSelection, processIncidentTarget } from './processIncidentNavigation'

const report = { code: 13, batch: 851, docNo: 'INC-2021-0122-851' }
const identity = { code: '13', batch: '851', docNo: report.docNo }
const data = { products: { 13: { runs: [{ batches: [{ no: 851, state: 'done' }, { no: 852, state: 'running' }] }] } } }
it('직접 URL도 같은 제품·배치·발생 문서의 공정 대시보드로 복귀한다', () => {
  const back = processIncidentBackLink(report, { query: {} })
  expect(back).toEqual({ label: '수율 대시보드', to: { path: '/monitoring', query: { code: '13', batch: '851' }, state: { processIncidentFocus: identity } } })
  expect(processIncidentSelection(data, back.to, back.to.state)).toMatchObject({ identity, path: '/monitoring' })
  const past = structuredClone(data); past.products[13].runs[0].batches[1].state = 'done'
  expect(processIncidentSelection(past, back.to, back.to.state)).toMatchObject({ path: '/monitoring/history' })
})
it('과거 이력·기간·달·선택 문맥은 보존하며 다른 actor·사건·문서는 출처로 쓰지 않는다', () => {
  const context = { path: '/monitoring/history', query: { month: '2021-01', from: '2021-01-01', to: '2021-01-22', span: '3' } }
  const target = processIncidentTarget(report, context), back = processIncidentBackLink(report, target, target.state)
  expect(target.path).toBe('/reports/851')
  expect(back.to.path).toBe(context.path)
  expect(back.to.query).toEqual({ ...context.query, code: '13', batch: '851' })
  expect(processIncidentSelection(data, back.to, back.to.state)).toMatchObject({ month: '2021-01', period: { from: '2021-01-01', to: '2021-01-22', span: 3 } })
  for (const path of ['/qa/monitoring', 'https://example.com', '/reports']) expect(processIncidentTarget(report, { ...context, path }).state).toBeUndefined()
  for (const field of ['code', 'batch', 'docNo']) expect(processIncidentBackLink({ ...report, [field]: field === 'docNo' ? 'other' : 17 }, { query: {} }, target.state).to.path).toBe('/monitoring')
})
it('데이터·펼침·DOM·사건이 준비되기 전에는 이동 요청을 소비하지 않고 일반 배치 스크롤도 막는다', () => {
  const focus = createProcessIncidentFocus(), state = { processIncidentFocus: identity, other: true }, selection = { code: '13', batch: '851' }
  expect(processIncidentSelection(null, { path: '/monitoring', query: selection }, state)).toBeNull()
  expect(processIncidentSelection(data, { path: '/qa/monitoring', query: selection }, state)).toBeNull()
  expect(focus.blocksBatchScroll(state, selection)).toBe(true)
  expect(focus.consume(state, selection, identity, false)).toBeNull()
  for (const field of ['code', 'batch', 'docNo']) expect(focus.consume(state, selection, { ...identity, [field]: 'other' }, true)).toBeNull()
  const rest = focus.consume(state, selection, identity, true)
  expect(rest).toEqual({ other: true })
  expect(focus.blocksBatchScroll(rest, selection)).toBe(true)
  expect(focus.consume(rest, selection, identity, true)).toBeNull()
  expect(focus.blocksBatchScroll(rest, { code: '13', batch: 850 })).toBe(false)
  focus.reset(); expect(focus.blocksBatchScroll(rest, selection)).toBe(false)
})
it('준비된 일탈 발생 제목으로 스크롤·포커스하며 배치 카드 상단을 대상으로 사용하지 않는다', () => {
  const batch = readFileSync(new URL('./components/BatchCase.vue', import.meta.url), 'utf8')
  const dashboard = readFileSync(new URL('./views/Monitoring.vue', import.meta.url), 'utf8')
  expect(batch).toContain('ref="incidentTitle" class="bcase-incident-title" tabindex="-1">일탈 발생</h3>')
  expect(batch).toContain('element?.isConnected')
  expect(batch).toContain("emit('incident-ready', { identity, element })")
  expect(dashboard).toContain('@incident-ready="focusProcessIncident"')
  expect(dashboard).toContain('const state = incidentFocus.consume')
  expect(dashboard).toContain("element.scrollIntoView({ behavior:")
  expect(dashboard).toContain('element.focus({ preventScroll: true })')
  expect(dashboard).toContain('if (stageFocus || processStage || !props.readOnly && blocksProcessScroll()) return')
})
