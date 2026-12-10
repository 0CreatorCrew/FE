import { afterEach, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { compileView, mount, nodes, unmountViews } from '../tools/fixtures/vueMemory'
import { planData, approvedPlan } from '../tools/fixtures/capaPlanWrite'
import * as stateData from './capaPlanWriteData'
import * as actions from './capaPlanWriteActions'
afterEach(unmountViews)
it('QA 승인 버튼은 기존 계획 승인만 요청하고 실제 조치 완료를 만들지 않는다', async () => {
 let approved=false
 const api={capaReport:vi.fn(async()=>approved?approvedPlan():planData()),saveCapaPlan:vi.fn(),approveCapaPlan:vi.fn(async()=>{approved=true;return approvedPlan()})}
 const restart=vi.fn(),changed=vi.fn()
 const view=compileView('components/CapaPlanDecision',{'../auth':{auth:reactive({status:'ready',user:{personId:8,role:'quality'},version:()=>1})},'../api':{api},'../toast':{toast:{show:vi.fn()}},'../capaPlanWriteActions':actions,'../capaPlanWriteData':stateData,'../reportListChanges':{reportListChanges:{invalidate:vi.fn()}}})
 const root=mount(view,{report:planData(),reanalyze:true,onChanged:changed})
 const buttons=nodes(root).filter(n=>n.tag==='button')
 expect(buttons).toHaveLength(2);expect(api.approveCapaPlan).not.toHaveBeenCalled()
 await buttons[1].props.onClick()
 expect(api.approveCapaPlan).toHaveBeenCalledTimes(1);expect(changed).toHaveBeenCalledTimes(1)
 expect(api.saveCapaPlan).not.toHaveBeenCalled();expect(restart).not.toHaveBeenCalled()
})

it('다시 분석은 토스트만 표시하며 조회·쓰기·화면 변경 없이 승인 가능 상태를 유지한다', async () => {
 const api={capaReport:vi.fn(),saveCapaPlan:vi.fn(),approveCapaPlan:vi.fn()},show=vi.fn(),changed=vi.fn()
 const view=compileView('components/CapaPlanDecision',{'../auth':{auth:reactive({status:'ready',user:{personId:8,role:'quality'},version:()=>1})},'../api':{api},'../toast':{toast:{show}},'../capaPlanWriteActions':actions,'../capaPlanWriteData':stateData,'../reportListChanges':{reportListChanges:{invalidate:vi.fn()}}})
 const root=mount(view,{report:planData(),reanalyze:true,onChanged:changed})
 const buttons=()=>nodes(root).filter(n=>n.tag==='button')
 const approvalDisabled=buttons()[1].props.disabled
 await buttons()[0].props.onClick()
 expect(show).toHaveBeenCalledWith('fail','현재 지원하지 않는 기능입니다.')
 expect(api.capaReport).not.toHaveBeenCalled()
 expect(api.saveCapaPlan).not.toHaveBeenCalled()
 expect(api.approveCapaPlan).not.toHaveBeenCalled()
 expect(changed).not.toHaveBeenCalled()
 expect(buttons()[1].props.disabled).toBe(approvalDisabled)
 expect(nodes(root).filter(n=>n.props?.role==='status')).toHaveLength(0)
})
