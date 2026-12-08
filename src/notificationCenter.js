import { reactive } from 'vue'
import { createNotificationState } from './notificationState'
import { notificationRow, notificationEntryMessage, supportedNotificationReport } from './notificationPresentation'
import { createNotificationSubscription } from './notificationSubscription'

const SESSION_REQUIRED = new Error('실제 서버 로그인을 먼저 확인해 주세요')

export function createNotificationCenter(transport, { live = false } = {}) {
  const requests = createNotificationState(transport)
  const subscription = live ? createNotificationSubscription(transport, requests) : null
  const load = () => { const pending = requests.load(); subscription?.start(); return pending }
  const context = { requests, transport, subscription, load, version: null, epoch: 0, entry: null,
    ui: reactive({ open: false, active: false, processing: false, messages: {} }) }
  return reactive({
    server: true,
    get open() { return context.ui.open },
    get items() { return requests.items.map(notificationRow) },
    get unread() { return requests.unreadCount },
    get loading() { return requests.loading && !requests.loaded },
    get updating() { return requests.loading },
    get countError() { return requests.error || requests.unreadError },
    get error() { return context.ui.active ? requests.error || requests.unreadError || subscription?.error : SESSION_REQUIRED },
    get failed() { return Boolean(this.error) && !requests.items.length },
    get processing() { return context.ui.processing },
    get hasMore() { return requests.nextBeforeId !== null },
    setUser: (id, version) => bindUser(context, id, version),
    load, loadMore: () => requests.loadMore(),
    toggle: () => { context.ui.open = !context.ui.open; if (context.ui.open) void load() },
    close: () => { context.ui.open = false },
    visit: (item) => visit(context, item),
    message: (id) => requests.readErrors[id]?.message || context.ui.messages[id],
    dispose: () => { resetUi(context); requests.dispose() },
  })
}

function resetUi(context) {
  ++context.epoch
  context.subscription?.reset()
  context.entry?.controller.abort()
  context.entry = null
  Object.assign(context.ui, { open: false, active: false, processing: false, messages: {} })
}

function bindUser(context, id, version) {
  if (context.requests.personId === id && context.version === version) return
  resetUi(context)
  context.version = version
  context.requests.setUser(id, version)
  context.ui.active = id !== null
  if (context.ui.active) void context.load()
}

function visit(context, item) {
  if (context.entry) return context.entry.id === item.id ? context.entry.promise : Promise.resolve(null)
  const entry = { id: item.id, epoch: context.epoch, controller: new AbortController() }
  context.entry = entry
  context.ui.processing = true
  delete context.ui.messages[item.id]
  entry.promise = openEntry(context, entry)
  return entry.promise
}

async function openEntry(context, entry) {
  const current = () => context.epoch === entry.epoch && !entry.controller.signal.aborted
  try {
    const item = await context.requests.markRead(entry.id)
    if (!item || !current()) return null
    const batch = item.target.incidentId === null && supportedNotificationReport(item)
      ? await context.transport.notificationBatch(item.target.batchNo, { signal: entry.controller.signal }) : null
    if (!current()) return null
    context.ui.messages[item.id] = notificationEntryMessage(item, batch)
    return item
  } catch (error) {
    if (current()) context.ui.messages[entry.id] = error.message || '알림의 이동 대상을 확인하지 못했습니다'
    return null
  } finally {
    if (context.entry === entry) { context.entry = null; context.ui.processing = false }
  }
}
