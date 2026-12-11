<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { auth } from '../auth'
import { api } from '../api'
import { toast } from '../toast'
import { createPlanWriteActions } from '../capaPlanWriteActions'
import { planWriteState, planSnapshot, acceptPlan, planApprovalReason } from '../capaPlanWriteData'
import { reportListChanges } from '../reportListChanges'
const props = defineProps({ report: {type:Object,required:true}, reanalyze:Boolean, large:Boolean })
const emit = defineEmits(['changed'])
const state = ref(reactive(planWriteState())), notice=ref('')
let actions=null
const owner = computed(() => auth.status === 'ready' && !auth.pending && !auth.reloading && !auth.recoverable && auth.user?.role === 'quality' ? JSON.stringify([auth.user.personId,auth.version(),props.report.incident_id,props.report.capa_no]) : '')
watch(owner, key => {
 actions?.dispose();state.value=reactive(planWriteState());notice.value=''
 if(!key)return
 const input=state.value
 acceptPlan(input,props.report,planSnapshot(input))
 actions=createPlanWriteActions(input,props.report.incident_id,{get:api.capaReport,save:api.saveCapaPlan,approve:api.approveCapaPlan},{isCurrent:()=>owner.value===key,onConfirmed:()=>reportListChanges.invalidate(),onCompleted:()=>{notice.value='CAPA 계획 승인 완료 · 조치 시행 단계로 전환했습니다.';emit('changed')}})
},{immediate:true,flush:'sync'})
onBeforeUnmount(()=>{actions?.dispose()})
const restartDisabled=computed(()=>!owner.value||state.value.processing||state.value.server?.status!=='CAPA 보고서 작성 중'||!state.value.server?.can_edit||!!state.value.server?.sections.plan.approved_date)
const disabled=computed(()=>!owner.value||state.value.processing||!!planApprovalReason(state.value))
async function approve(){if(disabled.value)return;await actions.complete()}
function restart(){
 if(restartDisabled.value || !props.reanalyze)return
 toast.show('fail', '현재 지원하지 않는 기능입니다.')
}

</script>
<template><div class="capa-plan-decision"><button v-if="reanalyze" class="btn" :class="{ 'btn-lg': large }" type="button" :disabled="restartDisabled" @click="restart">다시 분석</button><button class="btn primary" :class="{ 'btn-lg': large }" type="button" :disabled="disabled" :title="planApprovalReason(state)" @click="approve">{{state.processing?'승인 확인 중':'승인하기'}}</button><span v-if="state.error || notice" role="status">{{state.error || notice}}</span></div></template>
<style scoped>.capa-plan-decision{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-8)}.capa-plan-decision [role='status']{flex-basis:100%;font-size:var(--font-14)}</style>
