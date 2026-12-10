import { afterEach, expect, it, vi } from 'vitest'
import { loadWorkflowSfc, mountWorkflowSfc } from '../tools/fixtures/qaWorkflowMemory'
import { rcaVisibleCauses } from './rcaVisibleCauses'
const mounted=[]
afterEach(()=>{mounted.splice(0).forEach(view=>view.unmount());vi.unstubAllGlobals()})
it('QA 대시보드는 추가 상세 절과 간격을 만들지 않고 독립 상세 화면은 보존한다',()=>{
 const component=loadWorkflowSfc(new URL('./components/RcaPanel.vue',import.meta.url),{
 '../toast':{toast:{}},'../capa':{capa:{off:new Set(),sent:false}},'../qaDashboard':{rcaTrends:()=>[]},'../rcaVisibleCauses':{rcaVisibleCauses},'../rcaReadContract':{rcaEvidencePath:()=>''},'../styles/rcaAnalysis.css':{},
 })
 const data={real:true,charts:[],cards:[],similar:{cases:[]}}
 const dashboard=mountWorkflowSfc(component,{no:'851',data,quality:true,detail:true,dashboard:true});mounted.push(dashboard)
 const detailed=mountWorkflowSfc(component,{no:'851',data,quality:true,detail:true});mounted.push(detailed)
 const headings=view=>view.find(n=>n.type==='h4').map(n=>n.text)
 for(const title of ['유사 사례','6M','5 Whys']){expect(headings(dashboard)).not.toContain(title);expect(headings(detailed)).toContain(title)}
 expect(dashboard.find(n=>n.props.class==='gap')).toHaveLength(0)
})
