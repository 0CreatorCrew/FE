import { describe, expect, it } from 'vitest'
import { CAPA_STATE, capaContext } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { capaCauses, capaRcaReport, selectedCapaCause, expandedCapaCauses, selectCapaCauseQuery, toggleCapaCauseQuery, hasStartedCapa, preservedCapaCause, capaActionGroups, capaEvidenceState, capaDocumentSection, toggleCapaEvidenceQuery, previewCapaEvidenceQuery, capaApprovalButton } from './qaCapaView'

const request = { id: 'submission-851', report: { code: 13, batch: 851, docNo: 'submitted-RCA' }, review: { status: QA_REVIEW.APPROVED } }
const identity = { ...request.report, submission: request.id }
const record = {
  identity,
  status: CAPA_STATE.READY,
  plan: { root: { id: 'R1', title: '이전 기록' }, progress: [{ id: 'R2', title: '기존 R2 표시' }] },
  referencePlan: {
    causes: [
      { id: 'R1', title: '흡습', actions: [{ id: 'CA', content: '밀폐' }], documents: [{ id: 'instruction' }] },
      { id: 'R2', title: '다른 실제 원인', missing: true, actions: [], documents: [] },
    ],
  },
  source: { analysis: { result: { cards: [{ id: 'R2', name: '보관된 RCA 분석' }] } } },
}

describe('CAPA 원인별 표시와 복원', () => {
  it('RCA 미리보기는 참고 문서보다 승인 당시 제출 본문·목차·완성도·식별자를 우선하고 저장 자료를 변경하지 않는다', () => {
    const submitted = { ...request.report, unconfirmed: 3, toc: ['사용자가 작성한 목차'], sections: [{ rows: [{ v: '제출 당시 수정 본문' }] }] }
    const saved = { ...record, source: { ...record.source, report: submitted }, referencePlan: { ...record.referencePlan, rcaPreview: { ...submitted, sections: [{ rows: [{ v: '다른 참고 문서' }] }] } } }
    const before = JSON.stringify(saved)
    expect(capaRcaReport(saved)).toBe(submitted)
    expect(capaRcaReport(saved).sections[0].rows[0].v).toBe('제출 당시 수정 본문')
    expect(JSON.stringify(saved)).toBe(before)
  })
  it('승인 요청 중·조회 중·저장 오류는 저장된 검토 대기를 조치 중으로 바꾸지 않는다', () => {
    const ready = { record: { status: CAPA_STATE.READY } }
    expect(capaApprovalButton(ready)).toEqual({ visible: true, label: '승인하기', primary: true, disabled: false })
    for (const pending of [{ processing: true }, { loading: true }, { error: '승인 저장 실패' }])
      expect(capaApprovalButton({ ...ready, ...pending })).toEqual({ visible: true, label: '승인하기', primary: true, disabled: true })
  })
  it('저장된 조치 중 상태에만 회색 비활성 버튼을 표시하고 다른·후속 상태로 확장하지 않는다', () => {
    expect(capaApprovalButton({ record: { status: CAPA_STATE.ACTIVE } })).toEqual({ visible: true, label: '조치 중', primary: false, disabled: true })
    for (const status of [CAPA_STATE.STARTING, CAPA_STATE.RUNNING, CAPA_STATE.FAILED, CAPA_STATE.EMPTY, 'completed', undefined]) {
      const button = capaApprovalButton({ record: { status } })
      expect(button.visible).toBe(false)
      expect(button.label).not.toBe('조치 중')
    }
  })
  it('원인 안의 여러 CA·PA를 유형으로 묶고 개별 조치 ID를 순서와 무관한 key로 유지한다', () => {
    const first = { id: 'root-a', actions: [
      { id: 'PA', actionId: 'prevent-a', content: 'A 예방' },
      { id: 'CA', actionId: 'correct-a2', content: 'A 시정 둘' },
      { id: 'CA', actionId: 'correct-a1', content: 'A 시정 하나' },
      { id: 'PA', actionId: 'prevent-a2', content: 'A 예방 둘' },
    ] }, second = { id: 'root-b', actions: [{ id: 'CA', actionId: 'correct-b', content: 'B 시정' }] }
    const before = JSON.stringify([first, second]), groups = capaActionGroups(first)
    expect(groups.map((g) => [g.type, g.actions.map((a) => a.key)])).toEqual([
      ['CA', ['correct-a2', 'correct-a1']], ['PA', ['prevent-a', 'prevent-a2']],
    ])
    expect(capaActionGroups(second)).toMatchObject([{ type: 'CA', actions: [{ content: 'B 시정', key: 'correct-b' }] }])
    expect(capaActionGroups({ ...first, actions: [...first.actions].reverse() }).flatMap((g) => g.actions.map((a) => a.key)).sort()).toEqual(groups.flatMap((g) => g.actions.map((a) => a.key)).sort())
    expect(JSON.stringify([first, second])).toBe(before)
  })
  it('CA 또는 PA만 있는 원인과 조치 없는 실제 원인을 구분하며 빈 조치 카드를 만들지 않는다', () => {
    expect(capaActionGroups({ actions: [{ id: 'PA', actionId: 'only-pa' }] }).map((g) => g.type)).toEqual(['PA'])
    expect(capaActionGroups({ actions: [{ id: 'CA' }] })[0].actions[0].key).toBe('CA')
    expect(capaActionGroups({ id: 'real-root', actions: [] })).toEqual([])
    expect(capaActionGroups(null)).toEqual([])
    expect(capaCauses({ plan: { causes: [{ id: 'real-root', actions: [] }] } })).toHaveLength(1)
  })
  it('조치가 없는 실제 원인과 사라진 선택에 다른 원인의 자료를 대신 표시하지 않는다', () => {
    expect(selectedCapaCause(record).id).toBe('R1')
    expect(selectedCapaCause(record, 'R2')).toMatchObject({ missing: true, actions: [], documents: [] })
    expect(selectedCapaCause(record, 'removed')).toBeNull()
    expect(capaCauses(null)).toEqual([])
  })
  it('원인 선택은 펼침을 보존하면서 이전 원인의 비교·문서 문맥만 제거한다', () => {
    const query = {
      capaCause: 'R1',
      capaRoot: 'R1',
      capaDoc: 'instruction',
      capaDocSection: '5',
      capaPreview: 'instruction',
      capaSimilar: '720',
      submission: request.id,
    }
    const next = selectCapaCauseQuery(query, 'R2')
    expect(next).toMatchObject({ capaCause: 'R2', capaRoot: 'R1', submission: request.id })
    expect(next.capaPreview).toBeUndefined()
    expect(next.capaDoc).toBeUndefined()
    expect(next.capaSimilar).toBeUndefined()
    expect(query.capaCause).toBe('R1')
  })
  it('다른 원인의 펼침·접기는 선택과 아래 조치·미리보기 문맥을 바꾸지 않는다', () => {
    const query = { capaCause: 'R1', capaDoc: 'instruction', capaPreview: 'rca' }
    const expanded = toggleCapaCauseQuery(record, query, 'R2')
    expect(expanded).toEqual({ ...query, capaRoot: 'R2' })
    expect(toggleCapaCauseQuery(record, expanded, 'R2')).toEqual({ ...query, capaRoot: undefined })
    expect(expandedCapaCauses(record, '1')).toEqual(['R1'])
    expect(expandedCapaCauses(record, 'R1,removed,R2')).toEqual(['R1', 'R2'])
  })
  it('모든 시작·실패·검토·조치 상태는 같은 제품·배치·문서·제출 건의 CAPA로만 이동한다', () => {
    expect(hasStartedCapa(request, null)).toBe(false)
    for (const status of Object.values(CAPA_STATE)) expect(hasStartedCapa(request, { ...record, status })).toBe(true)
    for (const field of ['code', 'batch', 'docNo', 'submission']) {
      expect(hasStartedCapa(request, { ...record, identity: { ...identity, [field]: 'other' } })).toBe(false)
    }
    expect(hasStartedCapa(request, { ...record, status: 'unknown' })).toBe(false)
  })
  it('표시 자료와 기존 CAPA·RCA 스냅샷의 출처를 분리하고 원본을 보존한다', () => {
    const before = JSON.stringify(record)
    expect(preservedCapaCause(record, 'R2')).toEqual([
      { source: '보관된 CAPA 계획의 이전 표시 자료', text: '기존 R2 표시' },
      { source: '제출 당시 분석 스냅샷', text: '보관된 RCA 분석' },
    ])
    expect(selectedCapaCause(record, 'R2').actions).toEqual([])
    expect(JSON.stringify(record)).toBe(before)
  })
  it('원인별 형식이 없는 이전 계획은 실제로 연결된 root의 조치만 복원한다', () => {
    const legacy = { plan: { root: { id: 'R1' }, actions: [{ id: 'CA' }], progress: [{ id: 'R2' }] } }
    expect(capaCauses(legacy)).toHaveLength(1)
    expect(selectedCapaCause(legacy, 'R2')).toBeNull()
  })
  it('여러 실제 원인은 수와 순서에 제한 없이 ID별 조치·문서·유사 사례를 연결한다', () => {
    const causes = [
      { id: 'root-beta', title: '두 번째 원인', actions: [{ id: 'PA', content: '베타 조치' }], documents: [{ id: 'beta-doc' }] },
      { id: 'root-alpha', title: '첫 번째 원인', actions: [{ id: 'CA', content: '알파 조치' }], similar: { cases: [{ no: 700 }] } },
      { id: 'R9', title: '조치 없는 실제 원인', missing: true, actions: [], documents: [] },
      { id: 'blank-slot', placeholder: true, actions: [] },
    ]
    const multiple = { plan: { causes } },
      before = JSON.stringify(multiple)
    expect(capaCauses(multiple).map((c) => c.id)).toEqual(['root-beta', 'root-alpha', 'R9'])
    expect(selectedCapaCause(multiple, 'root-beta').documents).toEqual([{ id: 'beta-doc' }])
    expect(selectedCapaCause(multiple, 'root-alpha').actions[0].content).toBe('알파 조치')
    expect(selectedCapaCause(multiple, 'R9')).toMatchObject({ missing: true, actions: [], documents: [] })
    expect(selectedCapaCause(multiple, 'blank-slot')).toBeNull()
    expect(JSON.stringify(multiple)).toBe(before)
  })
  it('빈 목록과 선택 원인 소멸에서는 이전 root나 다른 원인으로 잘못 대체하지 않는다', () => {
    const empty = { plan: { causes: [], root: { id: 'old' }, actions: [{ id: 'CA' }] } }
    expect(capaCauses(empty)).toEqual([])
    expect(selectedCapaCause(empty)).toBeNull()
    const changed = { plan: { causes: [{ id: 'new', title: '새 원인', actions: [] }] } }
    expect(selectedCapaCause(changed, 'old')).toBeNull()
    expect(expandedCapaCauses(changed, 'old,new')).toEqual(['new'])
  })
})

describe('CAPA 문서 근거의 독립 펼침과 미리보기', () => {
  const instruction = { id: 'instruction', label: '제조지시서', location: '5절', quote: '밀폐 이송', sections: [{ no: 5, title: '제조지시', body: [{ text: '제조지시 본문' }] }] }
  const kgmp = { id: 'kgmp', label: 'KGMP', location: '4.7절', quote: '공정 중 관리', sections: [{ no: 4, title: 'KGMP', body: [{ text: '기준 본문' }] }] }
  const evidenceRecord = { identity, plan: { causes: [{ id: 'R1', documents: [instruction, kgmp] }, { id: 'R2', documents: [instruction, kgmp] }] } }
  const query = { capaCause: 'R1', capaRoot: 'R1', submission: identity.submission }
  const openBoth = () => toggleCapaEvidenceQuery(evidenceRecord, toggleCapaEvidenceQuery(evidenceRecord, query, 'instruction'), 'kgmp')

  it('두 근거를 동시에 펼치고 해당 근거만 접으며 입력 자료와 다른 컨트롤을 변경하지 않는다', () => {
    const before = JSON.stringify(evidenceRecord), both = openBoth()
    expect(capaEvidenceState(evidenceRecord, both).expanded).toEqual(['instruction', 'kgmp'])
    const one = toggleCapaEvidenceQuery(evidenceRecord, both, 'instruction')
    expect(capaEvidenceState(evidenceRecord, one).expanded).toEqual(['kgmp'])
    expect(capaEvidenceState(evidenceRecord, both).expanded).toEqual(['instruction', 'kgmp'])
    expect(one).toMatchObject(query)
    expect(JSON.stringify(evidenceRecord)).toBe(before)
  })

  it('원문 열기·목차 선택·닫기·라우터 문맥 복원에도 복수 펼침을 보존하며 정확한 본문으로 연결한다', () => {
    const both = openBoth(), first = previewCapaEvidenceQuery(evidenceRecord, both, 'instruction')
    expect(capaEvidenceState(evidenceRecord, first).preview.sections).toEqual(instruction.sections)
    expect(first.capaDoc).toBe(both.capaDoc)
    const second = previewCapaEvidenceQuery(evidenceRecord, { ...first, capaDocSection: '5' }, 'kgmp')
    expect(capaEvidenceState(evidenceRecord, second).preview.sections).toEqual(kgmp.sections)
    expect(second.capaDocSection).toBeUndefined()
    const restored = capaContext(JSON.parse(JSON.stringify({ ...second, capaPreview: undefined })))
    expect(capaEvidenceState(evidenceRecord, restored).expanded).toEqual(['instruction', 'kgmp'])
    expect(capaEvidenceState(evidenceRecord, restored).preview).toBeUndefined()
  })

  it('같은 문서의 여러 인용은 위치·발췌·근거 제목으로 구분하고 재정렬해도 서로 공유하지 않는다', () => {
    const documents = [instruction, { ...instruction, location: '6절', quote: '노출 기록', sections: [{ no: 6, title: '기록', body: [] }] }, { ...instruction, label: '다른 조사 근거' }]
    const multiple = { ...evidenceRecord, plan: { causes: [{ id: 'R1', documents }] } }
    const items = capaEvidenceState(multiple, query).items
    expect(new Set(items.map((item) => item.key)).size).toBe(3)
    const first = toggleCapaEvidenceQuery(multiple, query, items[0].key)
    const both = toggleCapaEvidenceQuery(multiple, first, items[1].key)
    const preview = previewCapaEvidenceQuery(multiple, both, items[1].key)
    expect(capaEvidenceState(multiple, preview).preview.sections).toEqual(documents[1].sections)
    const reordered = { ...multiple, plan: { causes: [{ id: 'R1', documents: [...documents].reverse() }] } }
    expect(capaEvidenceState(reordered, preview).preview.location).toBe('6절')
    expect(capaEvidenceState(reordered, preview).expanded.sort()).toEqual([items[0].key, items[1].key].sort())
    expect(capaEvidenceState(multiple, toggleCapaEvidenceQuery(multiple, preview, items[0].key)).expanded).toEqual([items[1].key])
  })

  it('제품·배치·RCA 문서·제출 건·선택 원인이 달라지면 이전 펼침과 미리보기 본문을 적용하지 않는다', () => {
    const opened = previewCapaEvidenceQuery(evidenceRecord, openBoth(), 'instruction')
    for (const field of ['code', 'batch', 'docNo', 'submission']) {
      const other = { ...evidenceRecord, identity: { ...identity, [field]: 'other' } }
      expect(capaEvidenceState(other, opened)).toMatchObject({ expanded: [], preview: undefined })
    }
    expect(capaEvidenceState(evidenceRecord, { ...opened, capaCause: 'R2' })).toMatchObject({ expanded: [], preview: undefined })
    const selected = selectCapaCauseQuery(opened, 'R2')
    expect(selected.capaRoot).toBe('R1')
    expect(capaEvidenceState(evidenceRecord, selected)).toMatchObject({ expanded: [], preview: undefined })
  })

  it('사라진 근거·잘못된 선택·손상된 URL에서는 다른 본문을 대신 표시하거나 토글하지 않는다', () => {
    const opened = previewCapaEvidenceQuery(evidenceRecord, openBoth(), 'instruction')
    const removed = { ...evidenceRecord, plan: { causes: [{ id: 'R1', documents: [kgmp] }] } }
    expect(capaEvidenceState(removed, opened)).toMatchObject({ expanded: ['kgmp'], preview: undefined })
    expect(capaEvidenceState(evidenceRecord, { ...opened, capaCause: 'removed' })).toMatchObject({ items: [], expanded: [], preview: undefined })
    for (const value of ['invalid-json', '{}', '[]', 'null'])
      expect(capaEvidenceState(evidenceRecord, { ...query, capaDoc: value, capaPreview: value })).toMatchObject({ expanded: [], preview: undefined })
    expect(toggleCapaEvidenceQuery(evidenceRecord, query, 'removed')).toBe(query)
    expect(previewCapaEvidenceQuery(evidenceRecord, query, 'removed')).toBe(query)
  })
})

it('일반 문서는 첫 목차에서 열고 명시한 근거 위치만 직접 선택하며 원문 설정은 변경하지 않는다', () => {
  const document = { startSection: 3, sections: [{ no: 1, title: '첫 목차' }, { no: 2, title: '둘째 목차' }, { no: 3, title: '근거 위치' }] }
  const before = JSON.stringify(document)
  expect(capaDocumentSection(document).no).toBe(1)
  expect(capaDocumentSection(document, '3').no).toBe(3)
  expect(capaDocumentSection(document, 'missing').no).toBe(1)
  expect(capaDocumentSection(null)).toBeUndefined()
  const linked = { identity, plan: { causes: [{ id: 'R1', documents: [{ ...document, id: 'record' }] }] } }
  const query = previewCapaEvidenceQuery(linked, {}, 'record')
  expect(query.capaDocSection).toBe('3')
  expect(JSON.stringify(document)).toBe(before)
})
