const MAX_FRAME_SIZE = 1024 * 1024

export class NotificationStreamError extends Error {
  constructor(message = '알림 실시간 응답 형식을 확인해 주세요') {
    super(message)
    this.name = 'NotificationStreamError'
  }
}

export function createNotificationFrames() {
  const state = { buffer: '', frame: fresh(), size: 0 }
  return text => {
    state.buffer += text
    const result = { events: [], retry: null }
    consumeLines(state, result)
    if (state.buffer.length + state.size > MAX_FRAME_SIZE) throw new NotificationStreamError()
    return result
  }
}

const fresh = () => ({ event: '', id: null, data: [] })

function consumeLines(state, result) {
  let start = 0
  for (let i = 0; i < state.buffer.length; ++i) {
    const char = state.buffer[i]
    if (char !== '\r' && char !== '\n') continue
    if (char === '\r' && i === state.buffer.length - 1) break
    consumeLine(state, state.buffer.slice(start, i), result)
    if (char === '\r' && state.buffer[i + 1] === '\n') ++i
    start = i + 1
  }
  state.buffer = state.buffer.slice(start)
}

function consumeLine(state, line, result) {
  state.size += line.length
  if (state.size > MAX_FRAME_SIZE) throw new NotificationStreamError()
  if (!line) {
    if (state.frame.data.length) result.events.push({ ...state.frame, data: state.frame.data.join('\n') })
    state.frame = fresh()
    state.size = 0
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
