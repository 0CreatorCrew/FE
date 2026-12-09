// event/id/retry와 부분 줄만 읽는다. 업무별 data 검증은 각 API가 맡는다.
const MAX_FRAME_SIZE = 1024 * 1024
const fresh = () => ({ event: '', id: null, data: [] })
export function createSseFrames(invalid) {
  const state = { buffer: '', frame: fresh(), size: 0 }
  return text => {
    state.buffer += text
    const result = { events: [], retry: null }
    consumeLines(state, result, invalid)
    if (state.buffer.length + state.size > MAX_FRAME_SIZE) throw invalid()
    return result
  }
}
function consumeLines(state, result, invalid) {
  let start = 0
  for (let i = 0; i < state.buffer.length; ++i) {
    const char = state.buffer[i]
    if (char !== '\r' && char !== '\n') continue
    if (char === '\r' && i === state.buffer.length - 1) break
    consumeLine(state, state.buffer.slice(start, i), result, invalid)
    if (char === '\r' && state.buffer[i + 1] === '\n') ++i
    start = i + 1
  }
  state.buffer = state.buffer.slice(start)
}
function consumeLine(state, line, result, invalid) {
  state.size += line.length
  if (state.size > MAX_FRAME_SIZE) throw invalid()
  if (!line) {
    if (state.frame.data.length) result.events.push({ ...state.frame, data: state.frame.data.join('\n') })
    state.frame = fresh(); state.size = 0
    return
  }
  if (line.startsWith(':')) return
  const colon = line.indexOf(':')
  const key = colon < 0 ? line : line.slice(0, colon)
  const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
  if (key === 'data') state.frame.data.push(value)
  if (key === 'event') state.frame.event = value
  if (key === 'id') state.frame.id = value
  if (key === 'retry' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value))) result.retry = Number(value)
}
