import { http } from './http'
import { requireCapaIncident } from './capaQueryData'
import { readCapaFinalReport, readCapaCompletion } from './capaFinalReportData'
import { requireCompletionPatch, validateCompletion } from './completionWriteData'
import { requirePlanPatch } from './capaPlanFields'
import { validatePlan } from './capaPlanWriteData'

export function createCapaFinalReportApi(transport = http) {
  const path = id => `/capa/${requireCapaIncident(id)}`
  return {
    report: async (id, options) => readCapaFinalReport(await transport.get(path(id), undefined, options), id),
    approve: async (id, options) => readCapaFinalReport(await transport.post(`${path(id)}/report/approve`, undefined, options), id),
    savePlan: async (id, patch, options) => validatePlan(readCapaFinalReport(await transport.patch(path(id), requirePlanPatch(patch), options), id), id),
    approvePlan: async (id, options) => validatePlan(readCapaFinalReport(await transport.post(`${path(id)}/approve`, undefined, options), id), id),
    completion: async (id, options) => readCapaCompletion(await transport.get(`/completion/${requireCapaIncident(id)}`, undefined, options), id),
    saveCompletion: async (id, patch, options) => validateCompletion(readCapaCompletion(await transport.patch(`/completion/${requireCapaIncident(id)}`, requireCompletionPatch(patch), options), id), id),
    approveCompletion: async (id, options) => validateCompletion(readCapaCompletion(await transport.post(`/completion/${requireCapaIncident(id)}/approve`, undefined, options), id), id),
  }
}
export const capaFinalReportApi = createCapaFinalReportApi()

export async function restartCapaAnalysis(id, options) {
 const incident = requireCapaIncident(id)
 const result = await http.post(`/capa/${incident}`, undefined, { ...options, expectedStatus: 202 })
 if (result?.incident_id !== incident || !(result.run === null || typeof result.run?.run_id === 'string')) throw new Error('CAPA 재분석 접수 결과를 확인하지 못했습니다.')
 return result
}
