import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { reportTableRowStates } from './reportTableReview'
import { FIELD_REVIEW } from './reportFieldPolicy'
const { FILLED, NEEDED } = FIELD_REVIEW
it('비교표는 셀 중 하나라도 검토 필요이면 행을 검토 필요로 표시한다', () => {
  const table = { rows: [['수율', '93.8%', '98.3%', '4.5%p 증가']] }, before = structuredClone(table)
  expect(reportTableRowStates(table, [[FILLED, FILLED, NEEDED, FILLED]])).toEqual([NEEDED])
  expect(reportTableRowStates(table, [[FILLED, FILLED, FILLED, FILLED]])).toEqual([FILLED])
  expect(table).toEqual(before)
})
it.each(['', '기록 없음', '값 없음', null])('누락 값 %s는 셀 분류가 채움이어도 행을 채움으로 표시하지 않는다', value => {
  const table = { rows: [['변동 항목', '3분', value]] }
  expect(reportTableRowStates(table, [[FILLED, FILLED, FILLED]])).toEqual([NEEDED])
})
it('실행 증빙의 자료·관련 조치·배치·기록·문서 연결을 함께 확인하고 원본을 보존한다', () => {
  const cells = ['배치 제조기록', 'R7 CA', 'Batch 852', '기록 본문', { documentId: 'records', section: 2 }]
  const table = { actionColumn: 4, rows: [cells] }, before = structuredClone(table)
  expect(reportTableRowStates(table, [[FILLED, FILLED, FILLED, FILLED, FILLED]])).toEqual([FILLED])
  for (const index of [0, 1, 2, 3, 4]) {
    const missing = structuredClone(table); missing.rows[0][index] = index === 4 ? {} : '기록 없음'
    expect(reportTableRowStates(missing, [[FILLED, FILLED, FILLED, FILLED, FILLED]])).toEqual([NEEDED])
  }
  expect(table).toEqual(before)
})
it('CAPA 행 검토 표시는 편집기에 전달하고 미리보기에서는 모든 본문 배지를 숨긴다', () => {
  const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
  const editor = read('./components/ReportEditor.vue'), table = read('./components/ReportReadOnlyTable.vue')
  const body = read('./components/CapaReportBody.vue')
  expect(editor).toContain("const bodyReviewVisible = computed(() => reviewVisible.value && mode.value !== 'preview')")
  expect(editor).toContain(':review-visible="bodyReviewVisible"')
  expect(body).toContain('rowReviewOnly: true')
  expect(body).toContain(':show-review="reviewVisible"')
  expect(body.match(/<ReportReviewMark\b/g)).toHaveLength(3)
  expect(table).toContain('showReview && displayStates[rowIndex]?.[index]')
  expect(table).toContain('vertical-align: middle;')
  const capa = read('./views/QaCapaReport.vue'), completion = read('./views/QaCompletionReport.vue')
  expect(capa).toContain(':read-only="readOnly"')
  expect(capa).toContain(':disabled="completeDisabled" @click="complete">{{ planStage ? \'CAPA 계획 승인\' : \'작성 완료\' }}</button>')
  expect(capa).toContain('planStage.value ? planActual.completeDisabled.value : actual.disabled.value')
  expect(capa).toContain('loading.value || state.value.processing || readOnly.value')
  expect(capa).toContain('realQuery.value ? planStage.value ? planActual.complete() : actual.complete() : actions?.complete()')
  expect(completion).toContain(':disabled="completeDisabled" @click="complete">작성 완료</button>')
  expect(completion).toContain('realQuery.value ? actual.complete() : actions?.complete()')
  expect(completion).toContain('loading.value || state.value.processing || readOnly.value')
  expect(completion).toContain(':busy="editorBusy"')
  expect(capa).toContain('!canWrite.value ? false :')
  expect(completion).toContain('if (!canWrite.value) return false')
})

it('근거가 미확인인 표는 값과 개별 셀 확인이 있어도 채움으로 축소하지 않는다', () => {
  expect(reportTableRowStates({ reviewOrigin: 'generated', rows: [['타정 수율', '93.8%', '98.3%']] }, [[FILLED, FILLED, FILLED]])).toEqual([NEEDED])
})
