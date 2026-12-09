import { http } from './http'
import { readCapaEffectiveness, readCapaActions, readCapaAction, requireCapaIncident, requireCapaAction } from './capaQueryData'

export function createCapaQueryApi(transport = http) {
  const path = id => `/capa/${requireCapaIncident(id)}`
  return {
    effectiveness: async (id, options) => readCapaEffectiveness(await transport.get(`${path(id)}/effectiveness`, undefined, options), id),
    actions: async (id, options) => readCapaActions(await transport.get(`${path(id)}/actions`, undefined, options), id),
    action: async (id, action, options) => readCapaAction(await transport.get(`${path(id)}/actions/${encodeURIComponent(requireCapaAction(action))}`, undefined, options), action),
  }
}
export const capaQueryApi = createCapaQueryApi()
