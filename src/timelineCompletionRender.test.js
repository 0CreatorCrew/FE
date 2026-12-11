import { afterEach, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { compileView, mount, nodes, text, unmountViews } from '../tools/fixtures/vueMemory'
import * as policy from './timelineCompletion'
import * as focusPolicy from './processCapaFocus'
const block={default:{render:()=>null}}
afterEach(() => { unmountViews(); vi.unstubAllGlobals() })
it.each(['process','quality'])('%s 완료 단계는 확인된 보고서 링크만 표시하고 검토 본문은 보고서 페이지에서 열람한다',async role=>{
 vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
 const card={real:true,code:'13',no:'851',incident:{incident_id:3},workflow:{incident_id:3,batch_no:'851',documents:[{kind:'completion',available:true,document_no:'CR-3'}]}},data=ref(null),source={real:true,incident_id:3,completion_no:'CR-3',status:'완료',report:{code:'13',batch:'851'},sections:{qa_review:{final_disposition:'출하 승인',qa_review_comment:'서버 검토 의견'}}}
 const api={completionReport:vi.fn(async()=>source)};let read
 const view=compileView('components/TimelineCompletionSummary',{'vue-router':{useRoute:()=>({path:role==='quality'?'/qa/monitoring':'/monitoring',query:{}})},'../auth':{auth:{user:{personId:7,role}}},'../api':{api},'../timelineCompletion':policy,'../processCapaFocus':focusPolicy,
 '../useCapaQuery':{useCapaQueryLoad:(selection,fetch)=>{expect(selection.value.incidentId).toBe(3);read=fetch;return {data,loading:ref(false),error:ref(null),reload:vi.fn()}}},
 './Sk.vue':block,'./LoadFail.vue':block})
 const root=mount(view,{card}),signal=new AbortController().signal;data.value=await read(signal);await import('vue').then(v=>v.nextTick())
 expect(text(root)).toContain('완료 보고서 보기')
 expect(text(root)).not.toContain('서버 검토 의견'); expect(text(root)).not.toContain('출하 승인')
 const link = nodes(root).find(node => node.props?.['data-to'])
 expect(link.props['data-to']).toMatchObject({ path: role === 'quality' ? '/qa/capa/incidents/3/completion' : '/reports/incidents/3/completion', query: { code: '13', batch: '851', docNo: 'CR-3' } })
 expect(data.value).toEqual(source)
 expect(api.completionReport).toHaveBeenCalledExactlyOnceWith(3,{signal})
})
