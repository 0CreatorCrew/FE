import * as rcaPresentation from './rcaReportPresentation'
import { afterEach, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { compileView, mount, nodes, text, unmountViews } from '../tools/fixtures/vueMemory'
import * as timeline from './batchTimeline'
import * as targets from './yieldDocumentTargets'
const block={default:{render:()=>null}}
afterEach(() => { unmountViews(); vi.unstubAllGlobals() })
function common(){return compileView('components/BatchTimeline',{'../batchTimeline':timeline,'../assets/qa-stage-current.svg':{default:''},'../assets/qa-stage-done.svg':{default:''},'../assets/qa-stage-wait.svg':{default:''}})}
it('공정 공통 단계 안에 RCA/CAPA/완료 본문을 한 번씩 배치하고 자체 API/구독을 열지 않는다',async()=>{
 const events = new EventTarget()
 vi.stubGlobal('window', { history: { state: {} }, addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events) })
 const api={batchCase:vi.fn(),qaBatchCase:vi.fn()},marker=key=>({default:{render:()=>h('p',{'data-body':key},key+' 본문')}})
 const view=compileView('components/BatchCase',{'../rcaReportPresentation':rcaPresentation,
 vue:{defineAsyncComponent:()=>({render:()=>null})},'vue-router':{useRoute:()=>({path:'/monitoring',query:{code:'13',batch:'851'}})},'../auth':{auth:{user:{personId:7,role:'process'}}},'../api':{api,useLoad:()=>({data:ref(null),loading:ref(false),error:ref(null),reload:vi.fn()})},
 '../agent':{agent:{running:false,batch:0}},'../flow':{flow:{}},'../similar':{similar:{no:null}},'../yieldDocumentTargets':targets,
 '../yieldPresentation':{yieldAnalysisState:()=>({running:false,done:true})},'../yieldBatchCard':{yieldGaugePosition:()=>50,yieldSummaryGlance:()=>({y:94,limit:95,theory:100,minGoodQty:95,shortQty:1,start:['기록 없음',''],end:['기록 없음','']})},
 './CapaGenerationPending.vue':marker('pending'),'./Sk.vue':block,'./LoadFail.vue':block,'./SimilarTable.vue':block,'./BatchTimeline.vue':{default:common()},'../qaTimelineRca':{qaTimelineRca:()=>({remote:{}})},'./RcaExecutionPanel.vue':marker('rca'),'./RcaPanel.vue':block,'./QaCapaSummary.vue':marker('capa'),'./TimelineCompletionSummary.vue':marker('complete'),
 })
 const stages=['incident','rca','capa','complete'].map(id=>({id,label:id,state:'done'})),card={real:true,code:'13',no:'851',incident:{incident_id:3},capaExpected:true,capa:{},rca:{expected:true,steps:[]},result:{},six:[]}
 const root=mount(view,{code:'13',no:'851',recordState:{data:card,loading:false,error:null},timelineStages:stages})
 await nextTick()
 const sections=nodes(root).filter(n=>String(n.props.class).includes('btimeline-stage'))
 expect(sections).toHaveLength(4)
 for(const id of ['rca','capa','complete']){
  const index=stages.findIndex(s=>s.id===id)
  expect(nodes(sections[index]).filter(n=>n.props['data-body']===id)).toHaveLength(1)
  expect(nodes(root).filter(n=>n.props['data-body']===id)).toHaveLength(1)
 }
 expect(api.batchCase).not.toHaveBeenCalled();expect(api.qaBatchCase).not.toHaveBeenCalled()
 const qaIncident=mount(view,{readOnly:true,code:'13',no:'851',recordState:{data:card,loading:false,error:null}})
 expect(nodes(qaIncident).filter(n=>n.props['data-body']==='rca')).toHaveLength(0)
})
it('순수 공통 타임라인은 확정된 단계와 슬롯만 렌더한다',()=>{
 const root=mount(common(),{stages:[]})
 expect(text(root)).toBe('');expect(nodes(root).filter(n=>n.tag==='section')).toHaveLength(0)
})
