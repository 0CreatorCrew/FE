import { afterEach, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { compileView, mount, text, unmountViews } from '../tools/fixtures/vueMemory'
import * as policy from './timelineCompletion'
const block={default:{render:()=>null}}
afterEach(unmountViews)
it.each(['process','quality'])('%s 완료 단계는 실제 GET 본문만 읽기 전용으로 소비한다',async role=>{
 const card={real:true,code:'13',no:'851',incident:{incident_id:3},workflow:{incident_id:3,batch_no:'851',documents:[{kind:'completion',available:true,document_no:'CR-3'}]}},data=ref(null),source={real:true,incident_id:3,completion_no:'CR-3',status:'완료',report:{code:'13',batch:'851'},sections:{qa_review:{final_disposition:'출하 승인',qa_review_comment:'서버 검토 의견'}}}
 const api={completionReport:vi.fn(async()=>source)};let read
 const view=compileView('components/TimelineCompletionSummary',{'vue-router':{useRoute:()=>({path:role==='quality'?'/qa/monitoring':'/monitoring',query:{}})},'../auth':{auth:{user:{personId:7,role}}},'../api':{api},'../timelineCompletion':policy,
 '../useCapaQuery':{useCapaQueryLoad:(selection,fetch)=>{expect(selection.value.incidentId).toBe(3);read=fetch;return {data,loading:ref(false),error:ref(null),reload:vi.fn()}}},
 './Sk.vue':block,'./LoadFail.vue':block,'./ReportReadOnlyTable.vue':{default:{props:['rows'],setup:p=>()=>h('p',p.rows.flat().join(' '))}}})
 const root=mount(view,{card}),signal=new AbortController().signal;data.value=await read(signal);await import('vue').then(v=>v.nextTick())
 expect(text(root)).toContain('서버 검토 의견');expect(text(root)).toContain('출하 승인');expect(api.completionReport).toHaveBeenCalledExactlyOnceWith(3,{signal})
})
