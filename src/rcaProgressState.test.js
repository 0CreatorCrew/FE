import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRcaProgressState } from './rcaProgressState'
import { RCA_CONNECTION as C, RCA_RECONNECT_DELAYS, readRcaProgress } from './rcaProgressContract'
import { RCA_CATEGORIES } from './rcaReadContract'

const uuid = '00112233-4455-6677-8899-aabbccddeeff'
const at = '2026-12-09T00:00:00Z'
const step = text => ({ stage: 1, text, at, data: {} })
const snapshot = (status = 'running', extra = {}) => ({ incident_id: 1, run: { run_id: uuid, run_no: 1, status, started_at: at, finished_at: null },
  stage: 1, stage_label: '자료 모으기', five_why_done: 0, five_why_total: 0,
  six_m: RCA_CATEGORIES.map(c => ({ category_6m: c.name, status: '대기', title: null, detail: null, cause_label: null, review_status: null })), steps: [step('서버 기록')], ...extra })
const event = value => ({ type: 'progress', content: value })
const states = []
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }
function setup() {
  let user = [1, 'process', 1]
  const calls = [], onSnapshot = vi.fn(), onDone = vi.fn()
  const subscribe = vi.fn((id, receive, { signal }) => new Promise((resolve, reject) => {
    calls.push({ id, signal, resolve, reject, emit: value => { try { return receive(value) } catch (error) { reject(error) } } })
  }))
  const state = createRcaProgressState(subscribe, () => user, { onSnapshot, onDone })
  states.push(state)
  return { state, calls, subscribe, onSnapshot, onDone, user: next => { user = next } }
}
beforeEach(() => vi.useFakeTimers())
afterEach(() => { states.splice(0).forEach(s => s.dispose()); vi.useRealTimers() })
it('최초 전체 스냅샷과 반복 스냅샷은 기록을 이어 붙이지 않는다', async () => {
  const h = setup(); h.state.start(1); await flush()
  const body = snapshot(); h.calls[0].emit(event(body)); h.calls[0].emit(event(structuredClone(body)))
  expect(h.state.snapshot).toEqual(body)
  expect(h.state.snapshot.steps).toHaveLength(1)
  expect(h.onSnapshot).toHaveBeenCalledTimes(1)
  expect(h.state.connection).toBe(C.CONNECTED)
  expect(h.onDone).not.toHaveBeenCalled()
})
it.each(['done', 'failed', 'cancelled'])('running → %s는 DONE·연결 종료 없이 서버 상태로 확정한다', async status => {
  const h = setup(); h.state.start(1); await flush()
  const call = h.calls[0]; call.emit(event(snapshot())); call.emit(event(snapshot(status)))
  call.emit(event(snapshot('running'))); call.emit(event(snapshot(status))); call.resolve(); await flush()
  expect(h.state.snapshot.run.status).toBe(status)
  expect(h.state.connection).toBe(C.FINISHED)
  expect(call.signal.aborted).toBe(true)
  expect(h.onDone).toHaveBeenCalledTimes(status === 'done' ? 1 : 0)
  expect(vi.getTimerCount()).toBe(0)
})
it('연결 종료 후 재접속의 전체 스냅샷이 진행 기록을 교체하고 중복 구독을 만들지 않는다', async () => {
  const h = setup(); const first = h.state.start(1)
  expect(h.state.start('1')).toBe(first)
  await flush(); h.calls[0].emit(event(snapshot())); h.calls[0].resolve(); await flush()
  h.state.start(1); expect(vi.getTimerCount()).toBe(1)
  await vi.advanceTimersByTimeAsync(3000)
  expect(h.calls).toHaveLength(2)
  const restored = snapshot('running', { stage: 3, stage_label: '5 Why', five_why_done: 1, five_why_total: 2, steps: [step('첫 기록'), step('두 번째 기록')] })
  h.calls[1].emit(event(restored)); h.calls[1].emit(event(restored))
  expect(h.state.snapshot.steps.map(s => s.text)).toEqual(['첫 기록', '두 번째 기록'])
  expect(h.state.snapshot.stage).toBe(3)
  expect(h.calls[0].signal.aborted).toBe(true)
  h.calls[0].emit(event(snapshot('done'))); h.calls[0].reject({ status: 503 }); await flush()
  expect(h.state.snapshot.run.status).toBe('running'); expect(vi.getTimerCount()).toBe(0)
})
it.each([false, true])('terminal 없는 EOF 또는 DONE(marker=%s)은 성공을 만들지 않고 3회만 재확인한다', async marker => {
  const h = setup(); h.state.start(1); await flush()
  h.calls[0].emit(event(snapshot()))
  for (let i = 0; i <= RCA_RECONNECT_DELAYS.length; i++) {
    h.calls[i].resolve({ marker }); await flush()
    if (i < RCA_RECONNECT_DELAYS.length) {
      expect(vi.getTimerCount()).toBe(1)
      await vi.advanceTimersByTimeAsync(RCA_RECONNECT_DELAYS[i])
    }
  }
  expect(h.calls).toHaveLength(4)
  expect(h.state.connection).toBe(C.ERROR)
  expect(h.state.snapshot.run.status).toBe('running')
  expect(h.state.reconnects).toBe(3)
  expect(h.onDone).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0)
})
it.each([401, 403, 404, 422])('HTTP %s는 자동 재연결하지 않는다', async status => {
  const h = setup(); h.state.start(1); await flush()
  h.calls[0].reject({ status, message: '서버 오류' }); await flush()
  expect(h.state.connection).toBe(status === 404 ? C.MISSING : status === 422 ? C.ERROR : C.DENIED)
  expect(h.state.snapshot).toBeNull(); expect(vi.getTimerCount()).toBe(0)
  expect(h.onDone).not.toHaveBeenCalled()
})
it.each([0, 408, 503])('일시 연결 오류 %s만 지연 재연결하며 실행 실패로 바꾸지 않는다', async status => {
  const h = setup(); h.state.start(1); await flush()
  h.calls[0].emit(event(snapshot())); h.calls[0].reject({ status }); await flush()
  expect(h.state.connection).toBe(C.RECONNECTING)
  expect(h.state.snapshot.run.status).toBe('running')
  await vi.advanceTimersByTimeAsync(2999); expect(h.calls).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1); expect(h.calls).toHaveLength(2)
})
it('unknown 이벤트는 무시하고 잘못된 payload는 성공·자동 반복으로 바꾸지 않는다', async () => {
  const h = setup(); h.state.start(1); await flush()
  h.calls[0].emit({ type: 'future', content: { status: 'done' } })
  expect(h.state.snapshot).toBeNull()
  h.calls[0].emit(event({ ...snapshot('done'), incident_id: 2 })); await flush()
  expect(h.state.connection).toBe(C.ERROR); expect(h.onDone).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0)
})
it('새 실행 번호는 수락하고 이전 실행과 같은 번호의 다른 ID는 결합하지 않는다', async () => {
  const h = setup(); h.state.start(1); await flush()
  const next = snapshot('running', { run: { ...snapshot().run, run_id: '11112233-4455-6677-8899-aabbccddeeff', run_no: 2 } })
  h.calls[0].emit(event(next)); h.calls[0].emit(event(snapshot('done')))
  expect(h.state.snapshot.run.run_no).toBe(2)
  h.calls[0].emit(event({ ...next, run: { ...next.run, run_id: uuid } })); await flush()
  expect(h.state.connection).toBe(C.ERROR); expect(h.onDone).not.toHaveBeenCalled()
})
it('사건 전환은 앞 콜백과 종료를 버리고 현재 사건만 수락한다', async () => {
  const h = setup(); h.state.start(1); await flush(); h.state.start(2); await flush()
  h.calls[0].emit(event(snapshot('done'))); h.calls[0].resolve(); await flush()
  expect(h.state.snapshot).toBeNull(); expect(h.state.connection).toBe(C.CONNECTING)
  h.calls[1].emit(event({ ...snapshot(), incident_id: 2 }))
  expect(h.state.snapshot.incident_id).toBe(2); expect(h.onDone).not.toHaveBeenCalled()
})
it('계정 변경은 감시 이전의 콜백도 차단하고 로그아웃·이탈은 타이머를 정리한다', async () => {
  const h = setup(); h.state.start(1); await flush()
  h.user([2, 'quality', 2]); h.calls[0].emit(event(snapshot('done')))
  expect(h.state.snapshot).toBeNull()
  h.state.start(1); await flush(); h.calls[1].reject({ status: 0 }); await flush()
  expect(vi.getTimerCount()).toBe(1)
  h.user(null); h.state.start(1)
  h.calls[1].emit(event(snapshot('done'))); await vi.advanceTimersByTimeAsync(60000)
  expect(h.calls).toHaveLength(2)
  expect(h.state).toMatchObject({ snapshot: null, connection: C.IDLE, error: null })
  expect(h.calls.every(call => call.signal.aborted)).toBe(true)
})
it('직접 재연결은 기존 실행 GET을 새로 읽되 같은 done 처리를 반복하지 않는다', async () => {
  const h = setup(); h.state.start(1); await flush(); h.calls[0].emit(event(snapshot('done')))
  h.state.reconnect(); await flush(); h.calls[1].emit(event(snapshot('done'))); h.calls[1].resolve(); await flush()
  expect(h.onDone).toHaveBeenCalledTimes(1); expect(h.state.connection).toBe(C.FINISHED)
  expect(vi.getTimerCount()).toBe(0)
})
it('기록 없음 뒤 같은 terminal 스냅샷을 복원해도 완료 처리를 반복하지 않는다', async () => {
  const h = setup(); h.state.start(1); await flush(); h.calls[0].emit(event(snapshot('done')))
  h.state.reconnect(); await flush(); h.calls[1].reject({ status: 404 }); await flush()
  expect(h.state.snapshot).toBeNull()
  h.state.reconnect(); await flush(); h.calls[2].emit(event(snapshot('done')))
  expect(h.state.snapshot.run.status).toBe('done'); expect(h.state.connection).toBe(C.FINISHED)
  expect(h.onDone).toHaveBeenCalledTimes(1)
})
it('실제 스키마의 사건·UUID·상태·단계·기록을 검증하고 시각을 생성하지 않는다', () => {
  const body = snapshot(); expect(readRcaProgress(body, 1)).toBe(body)
  for (const invalid of [{ ...body, run: null }, { ...body, stage: 7 }, { ...body, steps: [{ stage: 1, text: '누락' }] },
    { ...body, run: { ...body.run, status: 'succeeded' } }, { ...body, run: { ...body.run, run_id: '1' } },
    { ...body, five_why_done: 1 }, { ...body, six_m: [body.six_m[0], body.six_m[0]] }]) expect(() => readRcaProgress(invalid, 1)).toThrow()
  expect(body).not.toHaveProperty('as_of'); expect(body).not.toHaveProperty('version')
})
it('잘못된 사건 ID는 구독하지 않고 확인 오류로 남긴다', () => {
  const h = setup(); expect(() => h.state.start('999999999999999999999')).not.toThrow()
  expect(h.state.connection).toBe(C.ERROR); expect(h.subscribe).not.toHaveBeenCalled()
})
