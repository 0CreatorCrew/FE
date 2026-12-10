import { afterEach, expect, it } from 'vitest'
import { h } from 'vue'
import { compileView, mount, text, unmountViews } from '../tools/fixtures/vueMemory'
import * as contract from './rcaReadContract'
import * as progress from './rcaProgressContract'
afterEach(unmountViews)
it('공정 실제 완료 영역은 실제 목적지의 보고서·자세히 보기 버튼을 복구한다', () => {
 let actionNodes
 const block={default:{render:()=>null}}
 const view=compileView('components/RcaExecutionPanel',{
  vue:{defineAsyncComponent:()=>({render:()=>null})},
  './RcaPanel.vue':{default:{setup:(_,ctx)=>()=>{ actionNodes=ctx.slots.actions?.(); return h('section',actionNodes) }}},
  './RcaSk.vue':block,'./LoadFail.vue':block,'./AgentBeam.vue':block,'../rcaReadContract':contract,'../rcaProgressContract':progress,
 })
 const report={path:'/reports/incidents/4/rca'},analysis={path:'/rca/incidents/4'}
 const root=mount(view,{dashboard:true,reportTo:report,analysisTo:analysis,remote:{data:{result:{batch:'851',run:null}},progress:{snapshot:null,connection:'missing'}}})
 expect(text(root)).toContain('RCA 보고서 보기');expect(text(root)).toContain('자세히 보기')
 const links=actionNodes[0].children.filter(n=>n.props?.to)
 expect(links.map(n=>n.props.to)).toEqual([analysis,report])
})
