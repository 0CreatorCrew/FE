import { processRcaOrigin, processRcaBackLink, processRcaSelection, createProcessRcaFocus } from './processRcaNavigation'

const asRcaState = state => ({ ...state, processReportOrigin: state?.processIncidentOrigin, processRcaFocus: state?.processIncidentFocus })
export function processIncidentTarget(report, context) {
  const origin = processRcaOrigin(report, { processReportOrigin: { ...context, identity: report } })
  return { path: `/reports/${report.batch}`, ...(origin ? { query: origin.query, state: { processIncidentOrigin: origin } } : {}) }
}
export function processIncidentBackLink(report, route, state = {}) {
  const back = processRcaBackLink(report, route, asRcaState(state))
  return { ...back, to: { ...back.to, state: { processIncidentFocus: back.to.state.processRcaFocus } } }
}
export const processIncidentSelection = (data, route, state) => processRcaSelection(data, route, asRcaState(state))
export function createProcessIncidentFocus() {
  const focus = createProcessRcaFocus()
  return {
    reset: () => focus.reset(),
    blocksBatchScroll: (state, selection) => focus.blocksBatchScroll(asRcaState(state), selection),
    consume(state, selection, readyIdentity, domReady) {
      if (!focus.consume(asRcaState(state), selection, readyIdentity, domReady)) return null
      const rest = { ...state }; delete rest.processIncidentFocus
      return rest
    },
  }
}
