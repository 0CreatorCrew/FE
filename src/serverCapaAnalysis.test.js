import { afterEach, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { compileView, mount, nodes, unmountViews } from '../tools/fixtures/vueMemory'
import { planData } from '../tools/fixtures/capaPlanWrite'
afterEach(unmountViews)
it('실제 CAPA 분석은 같은 사건 GET의 원인·조치만 기존 상세 컴포넌트로 전달한다', async () => {
 const api={capaReport:vi.fn(async()=>planData()),rcaResult:vi.fn(async()=>({incident_id:29,rca_no:'RCA-plan-fixture',batch:'851',cards:[{label:'R4',title:'시험 원인명'}]}))}, route={params:{incidentId:'29'},query:{code:'0013',batch:'851'},meta:{qa:true}}
 const block={default:{render:()=>null}}
 const view=compileView('views/ServerCapaAnalysis',{
 'vue-router':{useRoute:()=>route,useRouter:()=>({push:vi.fn()})},'../qaServerWorkflowNavigation':await import('./qaServerWorkflowNavigation'),'../capaReportVisibility':await import('./capaReportVisibility'),'../capaCauseHeading':await import('./capaCauseHeading'),'../auth':{auth:{user:{role:'quality'}}},'../api':{api},
 '../useCapaQuery':{useCapaQueryLoad:(selection,fetch)=>{const data=ref(null),error=ref(null);if(selection.value)void fetch(new AbortController().signal).then(value=>{data.value=value}).catch(e=>{error.value=e});return{data,error,loading:ref(false),reload:vi.fn()}}},
 '../components/CapaPlanDecision.vue':block,'../components/TopBar.vue':block,'../components/LoadFail.vue':block,'../components/Sk.vue':block,'../styles/rcaAnalysis.css':{},
 '../components/QaCapaDetail.vue':{default:{props:['record'],setup:props=>()=>h('article',{'data-record':props.record})}},
 })
 const root=mount(view)
 await vi.waitFor(()=>expect(nodes(root).some(n=>n.tag==='article')).toBe(true))
 const record=nodes(root).find(n=>n.tag==='article').props['data-record']
 expect(record.plan.causes[0].title).toBe('시험 원인명');expect(record.real).toBe(true);expect(record.plan.causes[0].id).toBe('R4')
 expect(record.plan.causes[0].actions[0]).toMatchObject({actionId:'CA-R4-01',content:'CA-R4-01 조치',scope:'CA-R4-01 범위'})
 expect(api.capaReport).toHaveBeenCalledTimes(1)
})
