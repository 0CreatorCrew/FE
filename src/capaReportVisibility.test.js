import { expect, it } from 'vitest'
import { capaReportVisible } from './capaReportVisibility'
import { approvedPlan } from '../tools/fixtures/capaPlanWrite'
it('계획 승인·조치 시행 중에는 숨기고 평가 완료 이후 상태에서만 보고서를 표시한다',()=>{
 const report=approvedPlan()
 expect(capaReportVisible(report)).toBe(false)
 expect(capaReportVisible({...report,status:'CAPA 보고서 작성 중'})).toBe(false)
 expect(capaReportVisible({...report,status:'완료보고서 작성 중'})).toBe(true)
 expect(capaReportVisible({...report,status:'완료'})).toBe(true)
 expect(capaReportVisible(null)).toBe(false)
})
