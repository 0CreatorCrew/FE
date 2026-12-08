import { reactive } from 'vue'
import { mergeNotifications, requireNotificationId } from './notificationData'

const PAGE = 'page', COUNT = 'count'
const FLAGS = { [PAGE]: 'loading', [COUNT]: 'unreadLoading' }
const ERRORS = { [PAGE]: 'error', [COUNT]: 'unreadError' }
const initial = () => ({ personId: null, items: [], unreadCount: null, nextBeforeId: null, loaded: false,
  loading: false, unreadLoading: false, readingIds: [], error: null, unreadError: null, readErrors: {} })

export function createNotificationState(transport) {
  const session = { state: reactive(initial()), transport, epoch: 0, version: null, sequence: 0, countSequence: 0,
    reads: new Map(), writes: new Map(), tail: Promise.resolve(), limit: undefined }
  return Object.assign(session.state, {
    setUser: (personId, version = null) => setUser(session, personId, version),
    dispose: () => reset(session, null, null),
    load: ({ limit } = {}) => read(session, PAGE, { limit }),
    loadMore: () => session.state.loaded && session.state.nextBeforeId !== null
      ? read(session, PAGE, { limit: session.limit, beforeId: session.state.nextBeforeId }) : Promise.resolve(null),
    refreshUnread: () => read(session, COUNT),
    markRead: (id) => markRead(session, id),
  })
}

function cancelReads(session) {
  for (const call of session.reads.values()) call.controller.abort()
  session.reads.clear()
  session.state.loading = session.state.unreadLoading = false
}

function reset(session, personId, version) {
  ++session.epoch
  cancelReads(session)
  for (const call of session.writes.values()) call.controller.abort()
  session.writes.clear()
  session.tail = Promise.resolve()
  session.version = version
  session.limit = undefined
  Object.assign(session.state, initial(), { personId })
}

function setUser(session, personId, version) {
  if (personId !== null) requireNotificationId(personId)
  if (personId !== session.state.personId || version !== session.version) reset(session, personId, version)
}

function current(session, call) {
  return call.epoch === session.epoch && !call.controller.signal.aborted
}

function owned(session, items) {
  if (items.some((item) => item.recipientId !== session.state.personId)) throw new Error('다른 사용자의 알림 응답입니다')
}

function count(session, value, sequence) {
  if (sequence < session.countSequence) return
  session.countSequence = sequence
  session.state.unreadCount = value
  session.state.unreadError = null
}

function read(session, kind, query) {
  if (session.state.personId === null) return Promise.resolve(null)
  const key = JSON.stringify(query), previous = session.reads.get(kind)
  if (previous && previous.key === key) return previous.promise
  previous?.controller.abort()
  const call = { key, query, epoch: session.epoch, controller: new AbortController() }
  session.reads.set(kind, call)
  session.state[FLAGS[kind]] = true
  session.state[ERRORS[kind]] = null
  call.promise = receive(session, kind, call, session.tail)
  return call.promise
}

async function receive(session, kind, call, writes) {
  try {
    // 읽음 요청과 동시에 찍힌 서버 건수에는 순서 정보가 없어, 쓰기가 끝난 뒤 조회한다.
    await writes
    if (!current(session, call)) return null
    call.sequence = ++session.sequence
    const options = { signal: call.controller.signal }
    const result = kind === PAGE ? await session.transport.notificationPage(call.query, options)
      : await session.transport.notificationUnreadCount(options)
    if (!current(session, call)) return null
    if (kind === PAGE) acceptPage(session, result, call.query)
    count(session, kind === PAGE ? result.unreadCount : result, call.sequence)
    return result
  } catch (error) {
    if (current(session, call) && (kind === PAGE || call.sequence >= session.countSequence)) session.state[ERRORS[kind]] = error
    return null
  } finally {
    if (session.reads.get(kind) === call) {
      session.reads.delete(kind)
      session.state[FLAGS[kind]] = false
    }
  }
}

function acceptPage(session, page, query) {
  owned(session, page.items)
  session.state.items = mergeNotifications(query.beforeId ? session.state.items : [], page.items)
  session.state.nextBeforeId = page.nextBeforeId
  session.state.loaded = true
  session.limit = query.limit
}

function markRead(session, id) {
  requireNotificationId(id)
  if (session.writes.has(id)) return session.writes.get(id).promise
  if (!session.state.items.some((item) => item.id === id && item.recipientId === session.state.personId)) return Promise.resolve(null)
  cancelReads(session)
  const call = { epoch: session.epoch, controller: new AbortController() }
  session.writes.set(id, call)
  session.state.readingIds = [...session.writes.keys()]
  delete session.state.readErrors[id]
  call.promise = session.tail.then(() => receiveRead(session, id, call))
  // 서로 다른 읽음 응답의 전체 건수가 역전되지 않게 같은 사용자의 쓰기만 순서대로 보낸다.
  session.tail = call.promise
  return call.promise
}

async function receiveRead(session, id, call) {
  try {
    if (!current(session, call)) return null
    call.sequence = ++session.sequence
    const result = await session.transport.readNotification(id, { signal: call.controller.signal })
    if (!current(session, call)) return null
    owned(session, [result.notification])
    if (result.notification.id !== id || !result.notification.read) throw new Error('알림 읽음 응답을 확인해 주세요')
    session.state.items = session.state.items.map((item) => item.id === id ? result.notification : item)
    count(session, result.unreadCount, call.sequence)
    return result.notification
  } catch (error) {
    if (current(session, call)) session.state.readErrors[id] = error
    return null
  } finally {
    if (session.writes.get(id) === call) {
      session.writes.delete(id)
      session.state.readingIds = [...session.writes.keys()]
    }
  }
}
