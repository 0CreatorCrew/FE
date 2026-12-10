import { reportListChanges } from './reportListChanges'
import { reactive, watch } from 'vue'
import { notificationVisible, visibleNotificationTransport } from './notificationVisibility'
import { createNotificationState } from './notificationState'
import { notificationRow, notificationEntryMessage, supportedNotificationReport } from './notificationPresentation'
import { createNotificationSubscription } from './notificationSubscription'
import { createNotificationAlarm } from './notificationAlarm'

const SESSION_REQUIRED = new Error('실제 서버 로그인을 먼저 확인해 주세요')

export function createNotificationCenter(transport, { live = false } = {}) {
  let context
  const visibleApi = visibleNotificationTransport(transport, () => ({ personId: context?.requests.personId, role: context?.role }))
  const requests = createNotificationState(visibleApi)
  const subscription = live ? createNotificationSubscription(visibleApi, requests, { received: item => { reportListChanges.invalidate(); if (item?.type !== 'CAPA 보고서' && notificationVisible(item, context.role) && !(context.role === 'process' && ['RCA 승인', 'CAPA 승인', 'CAPA 보고서 승인', '완료보고서 승인'].includes(item?.type))) context.alarm.receive(item) } }) : null
  const load = () => {
    if (!context.ui.active) return Promise.resolve(null)
    const pending = requests.load(); subscription?.start(); return pending
  }
  context = { requests, transport, subscription, load, version: null, role: null, epoch: 0, entry: null,
    ui: reactive({ open: false, active: false, processing: false, messages: {} }) }
  context.alarm = createNotificationAlarm(requests, context.ui, (item, navigation) => visit(context, item, navigation), id => requests.readErrors[id]?.message || context.ui.messages[id])
  watch(() => requests.items.filter(item => item.reviewRequestConfirmed === true && !item.read).map(item => item.id).join(','), () => {
    if (!context.ui.active || context.role !== 'quality') return
    for (const item of requests.items) if (item.reviewRequestConfirmed === true && notificationVisible(item, context.role)) context.alarm.receive(item)
  }, { flush: 'sync' })
  return reactive({
    server: true,
    alarm: context.alarm,
    get open() { return context.ui.open },
    get items() { return context.ui.active ? requests.items.filter(item => notificationVisible(item, context.role)).map(notificationRow) : [] },
    get unread() { return context.ui.active ? requests.unreadCount : null },
    get loading() { return requests.loading && !requests.loaded },
    get updating() { return requests.loading },
    get countError() { return requests.error || requests.unreadError },
    get error() { return context.ui.active ? requests.error || requests.unreadError || subscription?.error : SESSION_REQUIRED },
    get failed() { return Boolean(this.error) && !requests.items.length },
    get processing() { return context.ui.processing },
    get hasMore() { return requests.nextBeforeId !== null },
    setUser: (id, version, role = null) => bindUser(context, id, version, role),
    suspend: (id, version, role = context.role) => {
      if (requests.personId !== id || context.version !== version || context.role !== role) { bindUser(context, null, version); return }
      ++context.epoch; context.subscription?.pause(); requests.suspend(); context.alarm.suspend()
      context.entry?.controller.abort(); context.entry = null
      Object.assign(context.ui, { open: false, active: false, processing: false, messages: {} })
    },
    load, loadMore: () => context.ui.active ? requests.loadMore() : Promise.resolve(null),
    toggle: () => { if (context.ui.active) { context.ui.open = !context.ui.open; if (context.ui.open) void load() } },
    close: () => { context.ui.open = false },
    visit: (item, navigation) => visit(context, item, navigation),
    message: (id) => requests.readErrors[id]?.message || context.ui.messages[id],
    dispose: () => { resetUi(context); requests.dispose() },
  })
}

function resetUi(context) {
  ++context.epoch
  context.subscription?.reset()
  context.alarm.reset()
  context.entry?.controller.abort()
  context.entry = null
  Object.assign(context.ui, { open: false, active: false, processing: false, messages: {} })
}

function bindUser(context, id, version, role = null) {
  if (context.requests.personId === id && context.version === version && context.role === role) {
    if (id !== null && !context.ui.active) {
      context.ui.active = true
      if (context.subscription) context.subscription.start()
      else void context.requests.reconcile()
    }
    return
  }
  resetUi(context)
  if (context.role !== role) context.requests.setUser(null, version)
  context.version = version; context.role = role
  context.requests.setUser(id, version)
  context.ui.active = id !== null
  if (context.ui.active) void context.load()
}

function visit(context, item, navigation) {
  if (navigation && !navigation.valid()) return Promise.resolve(null)
  if (!context.ui.active || !notificationVisible(item, context.role)) return Promise.resolve(null)
  if (context.entry) return context.entry.id === item.id ? context.entry.promise : Promise.resolve(null)
  const entry = { id: item.id, navigation, epoch: context.epoch, controller: new AbortController() }
  context.entry = entry
  context.ui.processing = true
  delete context.ui.messages[item.id]
  entry.promise = openEntry(context, entry)
  return entry.promise
}

async function openEntry(context, entry) {
  const current = () => context.epoch === entry.epoch && !entry.controller.signal.aborted && (!entry.navigation || entry.navigation.current())
  try {
    const item = await context.requests.markRead(entry.id)
    if (!item || !current()) return null
    if (entry.navigation) {
      const target = await entry.navigation.resolve(item, { signal: entry.controller.signal })
      if (!current() || !entry.navigation.valid()) return null
      if (target && await entry.navigation.navigate(target)) {
        if (!current()) return null
        context.ui.open = false
        context.alarm.remove(item.id)
        return item
      } else if (current() && entry.navigation.valid()) context.ui.messages[item.id] = notificationEntryMessage(item)
      return current() ? item : null
    }
    const batch = item.target.incidentId === null && supportedNotificationReport(item)
      ? await context.transport.notificationBatch(item.target.batchNo, { signal: entry.controller.signal }) : null
    if (!current()) return null
    context.ui.messages[item.id] = notificationEntryMessage(item, batch)
    return item
  } catch (error) {
    if (current() && error.name !== 'AbortError') context.ui.messages[entry.id] = error.message || '알림의 이동 대상을 확인하지 못했습니다'
    return null
  } finally {
    if (context.entry === entry) { context.entry = null; context.ui.processing = false }
  }
}
