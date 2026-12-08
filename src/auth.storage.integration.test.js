import { afterEach, expect, it, vi } from 'vitest'

const OWNER = 'yield-auth-business-owner'
const legacyKeys = ['yield-incident-reports', 'yield-report-draft-sources', 'yield-report-field-reviews', 'yield-report-field-versions', 'yield-rca-drafts', 'yield-rca-chats', 'yield-rca-chat']
const target = report => report.sections.find(s => s.no === 4).rows.find(row => row.k === '초기 원인 추정 및 공정 영향')
function setup() {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubEnv('VITE_API_REAL', '')
  const values = new Map(legacyKeys.map(key => [key, '소유자 없는 기존 자료: ' + key]))
  vi.stubGlobal('sessionStorage', { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) })
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('업무 API는 mock이어야 합니다') }))
  return values
}
async function documentFor(values, owner) {
  values.set(OWNER, String(owner))
  vi.resetModules()
  const [{ api }, { role }, { drafts }, { chat }, { flow }, vue, { businessStorage }, review, source, incident] = await Promise.all([
    import('./api'), import('./role'), import('./drafts'), import('./chat'), import('./flow'), import('vue'),
    import('./businessStorage'), import('./reportReview'), import('./reportDraftSource'), import('./incidentReport'),
  ])
  role.login('process')
  return { api, role, drafts, chat, flow, vue, businessStorage, review, source, incident }
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

it('새 발생보고서·원문·검토 버전·초안과 늦은 승인은 이전 사용자 영역에만 남는다', async () => {
  const values = setup(), originals = new Map(values)
  const first = await documentFor(values, 7)
  const report = await first.api.incidentReport(851)
  first.review.editReportRow(target(report), '사용자 7의 영향 의견', true)
  const saved = await first.api.saveIncidentReport(report)
  const rca = await first.api.rcaReport(851)
  rca.sections[0].rows[0].v = '사용자 7의 원문'
  await first.api.rememberReportSource(rca)
  const version = await first.api.beginReportFieldReview(851)
  await first.api.confirmReportField('scope', 'field', '사용자 7의 확인')
  first.drafts.set('doc', 'field', '사용자 7의 초안')
  expect(JSON.parse(values.get('yield-user:7:yield-rca-drafts'))['doc|field']).toBe('사용자 7의 초안')
  await first.vue.nextTick()

  const lateApproval = first.api.approveIncidentReport(saved)
  const second = await documentFor(values, 8)
  await lateApproval
  expect(first.flow.confirmed).toBe(true)
  expect(second.flow.confirmed).toBe(false)
  expect(second.incident.incidentIsApproved(report)).toBe(false)
  const opened = await second.api.incidentReport(851)
  expect(opened.incidentApproved).toBe(false)
  expect(target(opened).v).not.toBe('사용자 7의 영향 의견')
  expect(second.drafts.get('doc', 'field')).toBeUndefined()
  expect(second.source.createReportDraftSourceStore(second.businessStorage).get(rca)).toBeNull()
  expect(await second.api.reportFieldReviews('scope')).toEqual({})
  expect(second.review.createReportFieldReviewStore(second.businessStorage).version(first.review.processReportReviewKey(rca))).toBeNull()
  expect((await second.api.rcaReport(851)).fieldReviewVersion).not.toBe(version)

  second.drafts.set('doc', 'field', '사용자 8의 초안')
  await second.api.confirmReportField('scope', 'field', '사용자 8의 확인')
  await first.api.invalidateReportField('scope', 'field')
  first.drafts.set('doc', 'field', '사용자 7의 늦은 저장')
  await first.vue.nextTick(); await second.vue.nextTick()
  expect(await second.api.reportFieldReviews('scope')).toEqual({ field: { value: '사용자 8의 확인' } })
  expect(second.drafts.get('doc', 'field')).toBe('사용자 8의 초안')

  const restored = await documentFor(values, 7)
  expect((await restored.api.incidentReport(851)).incidentApproved).toBe(true)
  expect(target(await restored.api.incidentReport(851)).v).toBe('사용자 7의 영향 의견')
  expect(restored.source.createReportDraftSourceStore(restored.businessStorage).get(rca).sections[0].rows[0].v).toBe('사용자 7의 원문')
  expect(restored.review.createReportFieldReviewStore(restored.businessStorage).version(first.review.processReportReviewKey(rca))).toBe(version)
  expect(restored.drafts.get('doc', 'field')).toBe('사용자 7의 늦은 저장')
  for (const [key, value] of originals) expect(values.get(key)).toBe(value)
  expect(fetch).not.toHaveBeenCalled()
}, 20000)

it('여러 대화·출처·복원과 계정 변경 뒤 늦은 답은 사용자별로 분리한다', async () => {
  const values = setup(), originals = new Map(values)
  values.set('yield-user:7:yield-rca-chat', JSON.stringify([{ me: true, text: '사용자 7의 기존 질문' }, { text: '기존 답', sources: '타정 기록, 보고서 목록' }]))
  const first = await documentFor(values, 7)
  expect(first.chat.threads).toHaveLength(1)
  expect(first.chat.log[1].sources).toHaveLength(2)
  first.chat.fresh()
  const waiting = first.chat.ask('사용자 7의 새 질문'), turn = first.chat.turn
  await first.vue.nextTick()
  expect(first.chat.threads).toHaveLength(2)
  expect(values.has('yield-user:7:yield-rca-chats')).toBe(true)
  const second = await documentFor(values, 8)
  expect(second.chat.threads).toEqual([])
  const active = second.chat.ask('사용자 8의 질문')
  second.chat.settle(active, second.chat.turn, { text: '사용자 8의 답', sources: [{ kind: 'DB', label: '기록' }] })
  first.chat.settle(waiting, turn, { text: '사용자 7의 늦은 답', sources: [{ kind: '문서', label: '원문' }] })
  await first.vue.nextTick(); await second.vue.nextTick()
  expect(second.chat.log.map(item => item.text)).toEqual(['사용자 8의 질문', '사용자 8의 답'])
  const restored = await documentFor(values, 7)
  expect(restored.chat.threads).toHaveLength(2)
  expect(restored.chat.log.at(-1)).toMatchObject({ text: '사용자 7의 늦은 답', sources: [{ kind: '문서', label: '원문' }] })
  for (const [key, value] of originals) expect(values.get(key)).toBe(value)
  expect(fetch).not.toHaveBeenCalled()
})
