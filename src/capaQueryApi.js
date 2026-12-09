import { http } from './http'
import { readCapaEffectiveness, readCapaActions, readCapaAction, requireCapaIncident, requireCapaAction } from './capaQueryData'
import { requireEvaluationPatch, validateEvaluationServer } from './capaEvaluationWriteData'

export function createCapaQueryApi(transport = http) {
  const path = id => `/capa/${requireCapaIncident(id)}`
  return {
    effectiveness: async (id, options) => readCapaEffectiveness(await transport.get(`${path(id)}/effectiveness`, undefined, options), id),
    saveEffectiveness: async (id, patch, options) => validateEvaluationServer(readCapaEffectiveness(await transport.patch(`${path(id)}/effectiveness`, requireEvaluationPatch(patch), options), id), id),
    approveEffectiveness: async (id, options) => validateEvaluationServer(readCapaEffectiveness(await transport.post(`${path(id)}/effectiveness/approve`, undefined, options), id), id),
    actions: async (id, options) => readCapaActions(await transport.get(`${path(id)}/actions`, undefined, options), id),
    action: async (id, action, options) => readCapaAction(await transport.get(`${path(id)}/actions/${encodeURIComponent(requireCapaAction(action))}`, undefined, options), action),
  }
}
export const capaQueryApi = createCapaQueryApi()
