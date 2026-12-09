import { http } from './http'
import { requireCapaIncident } from './capaQueryData'
import { readCapaFinalReport, readCapaCompletion } from './capaFinalReportData'
import { requireCompletionPatch, validateCompletion } from './completionWriteData'

export function createCapaFinalReportApi(transport = http) {
  const path = id => `/capa/${requireCapaIncident(id)}`
  return {
    report: async (id, options) => readCapaFinalReport(await transport.get(path(id), undefined, options), id),
    approve: async (id, options) => readCapaFinalReport(await transport.post(`${path(id)}/report/approve`, undefined, options), id),
    completion: async (id, options) => readCapaCompletion(await transport.get(`/completion/${requireCapaIncident(id)}`, undefined, options), id),
    saveCompletion: async (id, patch, options) => validateCompletion(readCapaCompletion(await transport.patch(`/completion/${requireCapaIncident(id)}`, requireCompletionPatch(patch), options), id), id),
    approveCompletion: async (id, options) => validateCompletion(readCapaCompletion(await transport.post(`/completion/${requireCapaIncident(id)}/approve`, undefined, options), id), id),
  }
}
export const capaFinalReportApi = createCapaFinalReportApi()
