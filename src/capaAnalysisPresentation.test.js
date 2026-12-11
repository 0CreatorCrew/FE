import { expect, it } from 'vitest'
import { capaAnalysisRecord } from './capaAnalysisPresentation'
import { planData, rawPlan } from '../tools/fixtures/capaPlanWrite'
import { capaEvidenceState, toggleCapaEvidenceQuery, previewCapaEvidenceQuery } from './qaCapaView'
const similar = (incident_id = 91, product_code = '17') => ({ incident_id, product_code, batch_no: 'B-007', capa_no: 'CAPA-reference', matched_categories: [],
  root_causes: [{ label: 'R9', category_6m: '방법', cause_desc: '저장된 다른 사건 원인' }],
  actions: [{ action_id: 'CA-R9-01', action_type: '시정조치', cause_label: 'R9', action_desc: '기존 조치', scope: '실제 범위', rationale: null },
    { action_id: 'CA-R9-02', action_type: '시정조치', cause_label: 'R9', action_desc: '두 번째 조치', scope: '다른 범위', rationale: '저장 이유' }] })
const document = (chunk_id = 'opaque:chunk', action_ids = ['CA-R4-01']) => ({ source: 'sop', document: '동일 문서명', location: '서버 위치', excerpt: '서버 발췌 <script>문자열</script>', chunk_id, reference: false, action_ids })
const response = extra => planData(rawPlan({ similar_cases: [similar()], document_evidence: [document()], ...extra }))

it('API 두 배열을 원본 변경 없이 기존 공통 표시 자료에 전달한다', () => {
 const data=response(), before=JSON.stringify(data), record=capaAnalysisRecord(data)
 expect(record.plan.similar.cases).toHaveLength(1)
 expect(record.plan.causes[0].documents).toHaveLength(1)
 expect(record.plan.causes[1].documents).toHaveLength(0)
 expect(record.plan.similar.cases[0]).toMatchObject({no:'91',incidentId:91,code:'17',batch:'B-007',matchedCategories:[]})
 expect(record.plan.similar.cases[0].actionRows.map(a=>a.id)).toEqual(['CA-R9-01','CA-R9-02'])
 expect(record.plan.similar.cases[0].actionRows[0].reason).toBeNull()
 expect(JSON.stringify(data)).toBe(before)
})
it('같은 배치 번호·다른 제품 사례를 사건 ID로 구분한다', () => {
 const items=capaAnalysisRecord(response({similar_cases:[similar(),similar(92,'13')]})).plan.similar.cases
 expect(items.map(c=>c.no)).toEqual(['91','92']);expect(items.map(c=>c.label)).toEqual(['Code 17, Batch B-007','Code 13, Batch B-007'])
})
it('자료가 존재하는 실제 배포 계약의1사례·5문서를 누락하지 않는다', () => {
 const docs=Array.from({length:5},(_,i)=>document('opaque-'+i,['CA-R4-01','PA-R4-01']))
 const record=capaAnalysisRecord(response({document_evidence:docs}))
 expect(record.plan.similar.cases).toHaveLength(1);expect(record.plan.causes[0].documents).toHaveLength(5)
 expect(new Set(record.plan.causes[0].documents.map(d=>d.id)).size).toBe(5)
})
it('없는 필드·실제 빈 배열·잘못된 응답을 구분한다', () => {
 const absent=capaAnalysisRecord(planData())
 expect(absent.plan).toMatchObject({similarMissing:true,evidenceMissing:true})
 const empty=capaAnalysisRecord(response({similar_cases:[],document_evidence:[]}))
 expect(empty.plan).toMatchObject({similarMissing:false,evidenceMissing:false,similar:{cases:[]}})
 for(const bad of [null,{},'값']) expect(()=>capaAnalysisRecord(response({document_evidence:bad}))).toThrow('응답 형식')
 expect(()=>capaAnalysisRecord(response({similar_cases:[similar(0)]}))).toThrow('응답 형식')
})
it('null 발췌·위치·출처·참고 여부를 보존하고 전체 문서나 URL을 생성하지 않는다', () => {
 const raw={...document(),excerpt:null,location:null,source:'kgmp',reference:true}
 const doc=capaAnalysisRecord(response({document_evidence:[raw]})).plan.causes[0].documents[0]
 expect(doc).toMatchObject({quote:null,location:null,source:'kgmp',reference:true,excerptOnly:true})
 expect(doc).not.toHaveProperty('sections')
 expect(JSON.stringify(doc)).not.toContain('http');expect(JSON.stringify(doc)).not.toContain('RCA-reference')
})
it('조치 ID 관계만 연결하고 귀속 불명 근거를 특정 원인으로 보내지 않는다', () => {
 const record=capaAnalysisRecord(response({document_evidence:[document('only-R7',['CA-R7-01']),document('unlinked',[])]}))
 expect(record.plan.causes[0].documents).toEqual([]);expect(record.plan.causes[1].documents.map(d=>d.id)).toEqual(['only-R7'])
 expect(record.plan.unlinkedDocuments.map(d=>d.id)).toEqual(['unlinked'])
})
it('발췌 펼침·미리보기는 사건·원인 문맥을 넘어 재사용하지 않는다', () => {
 const record=capaAnalysisRecord(response()), query=previewCapaEvidenceQuery(record,toggleCapaEvidenceQuery(record,{},'opaque:chunk'),'opaque:chunk')
 expect(capaEvidenceState(record,query).preview.quote).toContain('서버 발췌')
 expect(capaEvidenceState({...record,incidentId:30},query).preview).toBeUndefined()
 expect(capaEvidenceState(record,{...query,capaCause:'R7'}).preview).toBeUndefined()
 expect(capaEvidenceState(record,query).expanded).toEqual(['opaque:chunk'])
})
