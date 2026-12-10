import { afterEach, expect, it } from 'vitest'
import { h } from 'vue'
import { compileView, mount, nodes, text, unmountViews } from '../tools/fixtures/vueMemory'
import { capaCauseCandidate } from './capaCauseHeading'
import * as presentation from './capaQueryPresentation'
import * as result from './qaCapaResult'
afterEach(unmountViews)
it('RCA 공통 카드가 배지·원인명·태그·설명·지표를 한 블록으로 표시한다', () => {
 const candidate={label:'R1',id:'R1',title:'원인명',name:'원인명',stage:'타정',sub:'서버 설명',value:'최대 288',unit:'N'}
 const report={incident_id:3,report:{code:'13',batch:'851'},sections:{plan:{rca_no:'RCA-3'}}}
 const rca={incident_id:3,rca_no:'RCA-3',batch:'851',focus:{product_code:'13'},cards:[candidate]}
 expect(capaCauseCandidate('R1',report,rca)).toBe(candidate)
 const view=compileView('components/RcaCauseCard',{'./RcaCauseBadge.vue':{default:{props:['label'],setup:p=>()=>h('span',p.label)}}})
 const root=mount(view,{candidate})
 for(const value of ['R1','원인명','타정','서버 설명','최대 288','N']) expect(text(root)).toContain(value)
 expect(nodes(root).filter(n=>n.tag==='article')).toHaveLength(1)
})
it('큰 지표는 수치·단위만 표시하고 지표명·조치 후 배치 행을 보존한다', () => {
 const view=compileView('components/QaCapaMetricComparison',{'../capaQueryPresentation':presentation,'../qaCapaResult':result})
 const root=mount(view,{metric:{causeId:'R1',label:'배출력 평균',unit:'N',before:170.325,after:141.142,after_batches:[{batch_no:'852',value:141.142}],acceptance_criteria:[],met:true},comparison:{points:[],incidentBatch:'851'}})
 expect(text(root)).not.toContain('조치 후 평균'); expect(text(root)).toContain('배출력 평균'); expect(text(root)).toContain('Batch 852 조치 후'); expect(text(root)).toContain('141.142 N')
})
