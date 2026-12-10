<script setup>
import { capaReportVisible } from '../capaReportVisibility'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { qaServerWorkflowTarget } from '../qaServerWorkflowNavigation'
import { auth } from '../auth'
import { capaCauseHeading } from '../capaCauseHeading'
import { api } from '../api'
import { useCapaQueryLoad } from '../useCapaQuery'
import CapaPlanDecision from '../components/CapaPlanDecision.vue'
import TopBar from '../components/TopBar.vue'
import QaCapaDetail from '../components/QaCapaDetail.vue'
import LoadFail from '../components/LoadFail.vue'
import Sk from '../components/Sk.vue'
const route = useRoute(), router = useRouter()
const quality = computed(() => route.meta.qa === true)
const selection = computed(() => auth.user?.role === (quality.value ? 'quality' : 'process') ? [route.params.incidentId, route.query.code, route.query.batch] : null)
const load = useCapaQueryLoad(selection, async signal => {
 const data = await api.capaReport(route.params.incidentId, { signal })
 if (!data.real || data.incident_id !== Number(route.params.incidentId) || data.report.code !== route.query.code || data.report.batch !== route.query.batch) throw new Error('선택한 사건·제품·배치와 CAPA 분석 자료가 일치하지 않습니다.')
 let rca = null
 try { rca = await api.rcaResult(route.params.incidentId, { signal }) } catch (error) { if (signal.aborted || error.status === 401) throw error }
 return { ...data, sourceRca: rca }
})
const data = load.data, loading = load.loading, error = load.error
const record = computed(() => data.value ? { real: true, identity: { code: data.value.report.code, batch: data.value.report.batch, docNo: data.value.capa_no }, plan: { causes: data.value.sections.plan.root_causes.map(cause => ({ id: cause.label, title: capaCauseHeading(cause.label, data.value, data.value.sourceRca, { real: true, code: data.value.report.code, no: data.value.report.batch, incident: { incident_id: data.value.incident_id } }), description: cause.cause_desc, actions: data.value.sections.plan.actions.filter(action => action.cause_label === cause.label).map(action => ({ id: action.action_type === '시정조치' ? 'CA' : 'PA', actionId: action.action_id, content: action.action_desc, scope: action.scope ?? '기록 없음', reason: action.risk_desc ?? '기록 없음' })) })) } } : null)
const back = computed(() => ({ path: quality.value ? '/qa/monitoring' : '/monitoring', query: { code: route.query.code, batch: route.query.batch } }))
async function approved() {
 const report = data.value
 if (!quality.value || !report || auth.status !== 'ready' || auth.pending || auth.reloading || auth.recoverable) return
 const target = qaServerWorkflowTarget({ incidentId: report.incident_id, code: report.report.code, batch: report.report.batch }, auth.user, {}, 'capa')
 if (target) await router.push(target)
}
const reportTo = computed(() => data.value ? { path: quality.value ? `/qa/capa/incidents/${data.value.incident_id}/report` : `/reports/incidents/${data.value.incident_id}/capa`, query: { code: data.value.report.code, batch: data.value.report.batch, docNo: data.value.capa_no } } : null)
</script>
<template>
 <TopBar :crumbs="[{label:'수율 대시보드',to:back},{label:'CAPA 분석'}]"><CapaPlanDecision v-if="quality && data?.status === 'CAPA 보고서 작성 중'" :report="data" reanalyze @changed="approved" /><RouterLink v-else-if="reportTo && capaReportVisible(data)" class="btn btn-lg" :to="reportTo">CAPA 보고서 보기</RouterLink></TopBar>
 <div class="body"><LoadFail v-if="error" :error="error" @retry="load.reload" /><Sk v-else-if="loading" h="420px" /><section v-else-if="record" class="card rca-analysis-panel"><h2>CAPA 분석</h2><QaCapaDetail :record="record" /></section></div>
</template>

<style src="../styles/rcaAnalysis.css"></style>
