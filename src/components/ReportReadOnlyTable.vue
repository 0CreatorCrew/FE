<script setup>
import { reportCellDisplayValue } from '../reportDatePresentation'
import { computed } from 'vue'
import { reportValueParagraphs } from '../reportEvidence'
import { WHY_TABLE_COLUMNS, ROOT_TABLE_COLUMNS, reportTableReviewMarks } from '../reportRowPresentation'
import { useTextareaFit } from '../useTextareaFit'
const { vFit, fit } = useTextareaFit()
import ReportLockedValue from './ReportLockedValue.vue'
import ReportReviewMark from './ReportReviewMark.vue'
const props = defineProps({ columns: { type: Array, required: true }, rows: { type: Array, required: true }, cellLabels: Object, showReview: { type: Boolean, default: true }, actionRecords: Boolean, evidenceTable: Boolean, paragraphValues: Boolean, rowStates: Array, rowGroups: Array, whyTable: Boolean, rcaWhyTable: Boolean, rootTable: Boolean, causeTable: Boolean, rowReviewOnly: Boolean, cellStates: Array, cellEditable: Array, reviewBusy: Boolean, highlightColumn: { type: Number, default: -1 }, actionColumn: { type: Number, default: -1 }, endActions: Boolean, emptyText: String })
defineEmits(['open-document', 'edit-cell'])
function displayCell(cell, row, column) {
  const value = reportCellDisplayValue(cell, row, column, props.columns)
  return (column === 0 ? props.cellLabels?.[cell] : undefined) ?? value?.text ?? value
}
const grouped = computed(() => props.whyTable || props.rootTable || props.causeTable)
const headings = computed(() => props.whyTable ? WHY_TABLE_COLUMNS : props.rootTable ? ROOT_TABLE_COLUMNS : props.causeTable ? ['원인', ...props.columns] : props.columns)
const displayStates = computed(() => reportTableReviewMarks(props.rows, props.rowStates, props.cellStates, props.rowReviewOnly, props.showReview))
</script>

<template>
  <div class="rreadonly-scroll">
    <table class="rreadonly-table" :class="{ 'rreadonly-action-records': actionRecords, 'rreadonly-pair': !grouped && columns.length === 2, 'rreadonly-why': grouped, 'rreadonly-with-actions': actionColumn >= 0, 'rreadonly-end-actions': endActions, 'rreadonly-evidence': evidenceTable, 'rreadonly-rca-why': rcaWhyTable }">
      <colgroup v-if="grouped"><col class="rreadonly-why-cause" /><col class="rreadonly-why-stage" /><col v-for="column in columns.slice(1)" :key="column" /></colgroup>
      <colgroup v-else-if="rcaWhyTable"><col v-for="column in columns" :key="column" /></colgroup>
      <colgroup v-else-if="actionColumn >= 0"><col v-for="column in columns" :key="column" /></colgroup>
      <thead><tr><th v-for="(column, index) in headings" :key="index" scope="col">{{ column }}</th></tr></thead>
      <tbody>
        <template v-for="(row, rowIndex) in rows" :key="rowIndex">
          <tr>
          <th v-if="grouped && (rowGroups?.[rowIndex]?.groupLabel || !rowGroups?.[rowIndex]?.causeId)" class="rreadonly-cause-cell" scope="rowgroup" :rowspan="rowGroups?.[rowIndex]?.rowSpan || 1">{{ rowGroups?.[rowIndex]?.groupLabel }}</th>
          <template v-for="(cell, index) in row" :key="index">
            <th v-if="index === 0" scope="row">
              <span class="rreadonly-label" :class="{ 'rreadonly-review-first': rowReviewOnly }">
                <textarea v-if="cellEditable?.[rowIndex]?.[index]" v-fit :value="cell" rows="1" :disabled="reviewBusy" :aria-label="columns[index] + ' ' + (rowIndex + 1)" @input="fit($event.target); $emit('edit-cell', { row: rowIndex, column: index, value: $event.target.value })"></textarea>
                <ReportLockedValue v-else-if="cellEditable">{{ displayCell(cell, row, index) }}</ReportLockedValue>
                <span v-else>{{ displayCell(cell, row, index) }}</span>
                <span v-if="showReview && displayStates[rowIndex]?.[index]" class="rreadonly-review">
                  <ReportReviewMark :label="displayStates[rowIndex][index]" />
                </span>
              </span>
            </th>
            <td v-else :class="{ 'rreadonly-emphasis': index === highlightColumn, 'rreadonly-action-cell': index === actionColumn }">
              <button v-if="index === actionColumn && cell?.documentId" class="btn small rreadonly-link" type="button" @click="$emit('open-document', { id: cell.documentId, section: cell.section })">기록 보기</button>
              <textarea v-else-if="cellEditable?.[rowIndex]?.[index]" v-fit :value="cell" rows="1" :disabled="reviewBusy" :aria-label="columns[index] + ' ' + row[0]" @input="fit($event.target); $emit('edit-cell', { row: rowIndex, column: index, value: $event.target.value })"></textarea>
              <ReportLockedValue v-else-if="cellEditable">{{ displayCell(cell, row, index) }}</ReportLockedValue>
              <span v-else-if="paragraphValues" class="rreadonly-paragraphs"><span v-for="(paragraph, pi) in reportValueParagraphs(displayCell(cell, row, index))" :key="pi" class="rreadonly-value-paragraph">{{ paragraph }}</span></span>
              <span v-else>{{ displayCell(cell, row, index) }}</span>
              <span v-if="showReview && displayStates[rowIndex]?.[index]" class="rreadonly-review">
                <ReportReviewMark :label="displayStates[rowIndex][index]" />
              </span>
            </td>
          </template>
          </tr>
        </template>
        <tr v-if="!rows.length && emptyText"><td :colspan="headings.length" class="rreadonly-empty">{{ emptyText }}</td></tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.rreadonly-paragraphs { white-space: normal; }
.rreadonly-value-paragraph { display: block; white-space: pre-wrap; word-break: keep-all; }
.rreadonly-value-paragraph + .rreadonly-value-paragraph { margin-top: var(--space-16); }
.rreadonly-table.rreadonly-rca-why { table-layout: fixed; min-width: calc(var(--space-20) * 40); }
.rreadonly-rca-why col:first-child { width: calc(var(--space-16) * 4); }
.rreadonly-rca-why col:nth-child(2) { width: 22%; }
.rreadonly-rca-why col:nth-child(3) { width: 36%; }
.rreadonly-rca-why col:nth-child(4) { width: calc(var(--space-16) * 5); }
.rreadonly-rca-why tbody th { min-width: 0; }
.rreadonly-rca-why thead th:first-child, .rreadonly-rca-why thead th:nth-child(4) { white-space: nowrap; }
.rreadonly-table.rreadonly-why { table-layout: fixed; min-width: calc(var(--space-20) * 24); }
.rreadonly-why-cause { width: calc(var(--space-20) * 4); }
.rreadonly-why-stage { width: calc(var(--space-20) * 8); }
.rreadonly-table.rreadonly-why tbody th { width: auto; min-width: 0; }
.rreadonly-why .rreadonly-cause-cell { border-right: 1px solid var(--border-line); vertical-align: middle; text-align: center; font-weight: 700; }
.rreadonly-why .rreadonly-review-first { justify-content: flex-start !important; }
.rreadonly-review-first > .rreadonly-review { order: -1; flex: none; }
.rreadonly-label { min-width: 0; }
.rreadonly-why .rreadonly-review { flex: none; }
.rreadonly-table textarea { display: block; width: 100%; min-width: 0; padding: var(--space-8); border: 1px solid var(--border-line); border-radius: var(--radius-10); background: var(--surface-card); color: var(--text-primary); font: inherit; line-height: 1.6; resize: none; overflow: hidden; }
.rreadonly-table textarea:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 1px; }
.rreadonly-review { display: inline-flex; align-items: center; gap: var(--space-8); }
.rreadonly-review-first { justify-content: flex-start !important; }
.rreadonly-review-first > .rreadonly-review { order: -1; flex: none; }
.rreadonly-label { display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); }
.rreadonly-scroll { min-width: 0; overflow-x: auto; }
.rreadonly-table { width: 100%; border-collapse: collapse; font-size: var(--font-14); line-height: 1.6; text-align: left; }
.rreadonly-table th, .rreadonly-table td { padding: var(--space-12) var(--space-16); border-bottom: 1px solid var(--border-line); vertical-align: middle; white-space: pre-wrap; overflow-wrap: anywhere; }
.rreadonly-table thead th { border-bottom-color: var(--text-sub-strong); color: var(--text-secondary); font-weight: 500; background: var(--surface-card); }
.rreadonly-table tbody th { font-weight: 400; color: var(--text-secondary); min-width: 100px; }
.rreadonly-pair tbody th { width: 216px; }
.rreadonly-table .rreadonly-emphasis { background: var(--action-primary-tint); color: var(--action-primary-pressed); }
.rreadonly-table td > span { display: block; }
.rreadonly-with-actions { --rreadonly-action-width: 104px; table-layout: fixed; min-width: 760px; }
.rreadonly-with-actions col:first-child { width: 140px; }
.rreadonly-with-actions col:nth-child(2) { width: 104px; }
.rreadonly-with-actions col:nth-child(3) { width: 112px; }
.rreadonly-with-actions col:last-child { width: 136px; }
.rreadonly-with-actions thead th:nth-child(2), .rreadonly-with-actions th:nth-child(3), .rreadonly-with-actions td:nth-child(3) { white-space: nowrap; }
.rreadonly-with-actions td:nth-child(4) { word-break: keep-all; }
.rreadonly-with-actions thead th:last-child { text-align: center; }
.rreadonly-table .rreadonly-action-cell { vertical-align: middle; text-align: center; white-space: nowrap; }
.rreadonly-link { width: var(--rreadonly-action-width); }
.rreadonly-table .rreadonly-empty { color: var(--text-secondary); }
.rreadonly-end-actions { min-width: 0; }
.rreadonly-end-actions col:not(:last-child) { width: auto; }
.rreadonly-end-actions col:last-child { width: calc(var(--rreadonly-action-width) + var(--space-16) * 2); }
.rreadonly-end-actions tbody th { min-width: 0; }
.rreadonly-end-actions thead th:nth-child(2), .rreadonly-end-actions th:nth-child(3), .rreadonly-end-actions td:nth-child(3) { white-space: normal; }
.rreadonly-end-actions thead th:last-child, .rreadonly-end-actions .rreadonly-action-cell { text-align: right; vertical-align: middle; }
.rreadonly-table.rreadonly-evidence { min-width: 0; table-layout: fixed; }
.rreadonly-evidence col:first-child { width: calc(var(--space-20) * 8); }
.rreadonly-evidence col:nth-child(2) { width: auto; }
.rreadonly-evidence col:last-child { width: calc(var(--rreadonly-action-width) + var(--space-16) * 2); }
.rreadonly-evidence tbody th { min-width: 0; }
.rreadonly-evidence thead th:nth-child(2), .rreadonly-evidence th:nth-child(3), .rreadonly-evidence td:nth-child(3) { white-space: normal; }
.rreadonly-evidence thead th:last-child, .rreadonly-evidence .rreadonly-action-cell { text-align: left; }
@media (max-width: 760px) { .rreadonly-evidence col:first-child { width: calc(var(--space-16) * 7); } }
@media (max-width: 760px) { .rreadonly-pair tbody th { width: 110px; } }
.rreadonly-table.rreadonly-action-records { table-layout: fixed; min-width: 900px; }
.rreadonly-action-records col:first-child { width: 150px; }
.rreadonly-action-records col:nth-child(2) { width: auto; }
.rreadonly-action-records col:nth-child(3) { width: 112px; }
.rreadonly-action-records col:nth-child(4) { width: 100px; }
.rreadonly-action-records col:nth-child(5) { width: 132px; }
.rreadonly-action-records col:last-child { width: 136px; }
.rreadonly-action-records tbody th, .rreadonly-action-records td:not(:nth-child(2)) { white-space: nowrap; overflow-wrap: normal; }
.rreadonly-action-records td:nth-child(2) { white-space: pre-wrap; word-break: keep-all; }
</style>
