import { expect, it } from 'vitest'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'
import source from './components/BatchCase.vue?raw'
import { currentBatchSteps, isCurrentBatch } from './currentBatchDetail'
import { isYieldPlaceholder } from './yieldCampaignDisplay'

it('배치 번호나 수율로 현재 공정을 추정하지 않고 기존 상태를 사용한다', () => {
  expect(isCurrentBatch({ no: 999, serverState: '현재 공정', yield: 98 })).toBe(true)
  expect(isCurrentBatch({ no: 851, state: 'done', serverState: '정상' })).toBe(false)
  expect(isCurrentBatch({ state: 'running' })).toBe(true)
  expect(isCurrentBatch({ state: 'running', serverState: '조치 필요', incidentId: 12 })).toBe(false)
  expect(isYieldPlaceholder({ state: 'running', yield: null })).toBe(false)
  expect(isYieldPlaceholder({ state: 'planned', yield: null })).toBe(true)
})
it('칭량·혼합의 실제 상태만 유지하고 후속 공정을 미확정으로 표시하며 원본을 보존한다', () => {
  const card = { steps: [
    { name: '칭량', state: '진행 중', yield: null },
    { name: '혼합', state: '수행 전', yield: null },
    { name: '타정', state: '완료', yield: 99 },
    { name: '코팅', state: '완료', yield: 99 },
    { name: '포장', state: '완료', yield: 99 },
  ] }
  const before = structuredClone(card)
  const steps = currentBatchSteps(card)
  expect(steps.slice(0, 2).map(step => step.tone)).toEqual(['going', 'wait'])
  expect(steps.slice(2)).toEqual(['타정', '코팅', '포장'].map(name => ({ name, tone: 'wait', value: '', note: '수행 전' })))
  expect(card).toEqual(before)
  expect(currentBatchSteps(null).every(step => step.tone === 'wait')).toBe(true)
})
const render = template => new Function('Vue', compile(template, { mode: 'function' }).code)(Vue)
const text = vnode => vnode?.type === Vue.Comment ? '' : typeof vnode === 'string' ? vnode : Array.isArray(vnode) ? vnode.map(text).join('') : typeof vnode?.children === 'string' ? vnode.children : text(vnode?.children ?? [])
it('정상 → 현재 공정 → 정상 전환에서 우측의 모든 값과 단위가 사라졌다 복원된다', () => {
  const template = source.match(/<dl class="kv">[\s\S]*?<\/dl>/)[0]
  const show = render(template)
  const ctx = { currentProcess: false, processName: '타정', need: 95000, short: 0, summary: {}, quantityText: value => `${value}정`, g: { press: 'PRESS', start: ['12.11', '10:00'], end: ['12.11', '11:00'], lot: 'LOT' }, extraInfo: [{ label: '생산 기간', value: 'DATE', note: 'NOTE' }] }
  expect(text(show(ctx, []))).toContain('PRESS')
  ctx.currentProcess = true
  const blank = show(ctx, [])
  const collect = vnode => Array.isArray(vnode) ? vnode.flatMap(collect) : vnode && typeof vnode === 'object' ? [vnode, ...collect(vnode.children)] : []
  expect(collect(blank).filter(node => node.type === 'dd').every(node => text(node) === '')).toBe(true)
  ctx.currentProcess = false
  expect(text(show(ctx, []))).toContain('95000정')
})

it('시연과 mock은 칭량·혼합 완료를 표시하고 실제 배치의 미제공 상태는 만들지 않는다', () => {
  for (const batch of [{ real: true, filler: true }, { real: true, demoCurrent: true }, { state: 'running' }]) {
    const steps = currentBatchSteps(null, batch)
    expect(steps.slice(0, 2)).toEqual(['칭량', '혼합'].map(name => ({ name, tone: 'done', note: '완료' })))
    expect(steps.slice(2).every(step => step.tone === 'wait' && step.note === '수행 전' && !step.value)).toBe(true)
  }
  expect(currentBatchSteps(null, { real: true }).every(step => step.tone === 'wait')).toBe(true)
  expect(currentBatchSteps({ steps: [{ name: '칭량', state: '진행 중', yield: null }] }, { real: true, filler: true })[0].tone).toBe('going')
})
