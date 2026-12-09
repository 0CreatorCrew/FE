import { watch, onBeforeUnmount, onActivated, onDeactivated } from 'vue'
import { api } from './api'
import { REAL_REPORT_EVENTS } from './reportQueryConfig'
import { createReportEventsSubscription } from './reportEventsSubscription'

export function useReportEvents(identity, changed) {
  let active = true
  const owner = () => REAL_REPORT_EVENTS && active ? identity() : null
  const subscription = createReportEventsSubscription(api, owner, changed)
  const stop = watch(() => JSON.stringify(owner()), subscription.sync, { immediate: true, flush: 'sync' })
  onActivated(() => { active = true; subscription.sync() })
  onDeactivated(() => { active = false; subscription.sync() })
  onBeforeUnmount(() => { stop(); subscription.dispose() })
  return subscription
}
