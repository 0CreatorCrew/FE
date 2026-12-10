import { expect, it, vi } from 'vitest'
import { processCapaFocus, consumeProcessCapaFocus, repeatProcessCapaFocus, PROCESS_CAPA_FOCUS_EVENT } from './processCapaFocus'
const user = { personId: 7, role: 'process' }, query = { code: '13', batch: '851' }
const focus = () => ({ ...user, ...query, incidentId: 3, stage: 'capa' })
it('CAPA 렌더 전에는 보존하고 실제 사건 영역 렌더 후 한 번만 소비한다', () => {
  const history = { state: { processCapaFocus: focus(), other: 'preserve' }, replaceState: vi.fn(function (state) { this.state = state }) }
  const element = { isConnected: false, scrollIntoView: vi.fn(), focus: vi.fn() }
  expect(consumeProcessCapaFocus(history, user, query, 3, element)).toBe(false)
  expect(history.state.processCapaFocus).toBeTruthy()
  element.isConnected = true
  expect(consumeProcessCapaFocus(history, user, query, 3, element)).toBe(true)
  expect(history.state).toEqual({ other: 'preserve' }); expect(element.scrollIntoView).toHaveBeenCalledTimes(1)
  expect(consumeProcessCapaFocus(history, user, query, 3, element)).toBe(false)
})
it('다른 사용자·역할·사건·배치와 누락 식별자는 소비하지 않는다', () => {
  for (const changed of [{ personId: 8 }, { role: 'quality' }, { incidentId: 2 }, { batch: '717' }, { code: '17' }, { incidentId: undefined }])
    expect(processCapaFocus({ processCapaFocus: { ...focus(), ...changed } }, user, query, 3)).toBeNull()
})
it('동일 주소 재진입은 새 GET/승인 없이 현재 CAPA 초점 전달만 한다', () => {
  const history = { state: { back: '/reports' }, replaceState: vi.fn(function (state) { this.state = state }) }, surface = new EventTarget(), listener = vi.fn()
  surface.addEventListener(PROCESS_CAPA_FOCUS_EVENT, listener)
  const target = { path: '/monitoring', query, state: { processCapaFocus: focus() } }
  expect(repeatProcessCapaFocus(target, user, history, surface)).toBe(true)
  expect(listener).toHaveBeenCalledTimes(1); expect(history.state.back).toBe('/reports')
  expect(repeatProcessCapaFocus(target, { ...user, personId: 8 }, history, surface)).toBe(false)
})
