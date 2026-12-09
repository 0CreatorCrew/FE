<script setup>
import { reportRowDisplayValue } from '../reportDatePresentation'
import { computed } from 'vue'
import { capaContentBlocks, capaItemReview } from '../capaReportLayout'
import { capaLinkedTablePresentation, capaEvidenceTable, capaTableRowStates } from '../capaReportPresentation'
import { policyRowReview, policyCellReview, canEditReportField } from '../reportFieldPolicy'
import { useTextareaFit } from '../useTextareaFit'
import ReportReviewMark from './ReportReviewMark.vue'
import ReportLockedValue from './ReportLockedValue.vue'
import ReportReadOnlyTable from './ReportReadOnlyTable.vue'

const props = defineProps({ report: { type: Object, required: true }, items: { type: Array, required: true }, policy: { type: Object, required: true }, scope: String, actor: String, editable: Boolean, reviewVisible: Boolean, busy: Boolean, validationError: Object, tableLabels: Object })
const emit = defineEmits(['edit-row', 'edit-cell', 'open-document'])
const { vFit, fit } = useTextareaFit()
function rowModel(entry) {
  const state = policyRowReview(entry.row, entry.section, props.policy, props.scope)
  return { ...entry, state, displayValue: reportRowDisplayValue(entry.row), editable: props.editable && canEditReportField(props.actor, 'capa', false, state),
    edited: entry.row.first !== undefined && entry.row.v !== entry.row.first,
    error: props.validationError?.section === entry.section && props.validationError?.key === entry.key ? props.validationError.message : '' }
}
function tableModel(entry) {
  const cells = entry.table.rows.map((row, ri) => row.map((_, ci) => policyCellReview(props.report, entry.section, entry.index, ri, ci, props.policy, props.scope)))
  return capaEvidenceTable({ ...entry.table, ...capaLinkedTablePresentation(props.report, entry.table), cellStates: cells, rowStates: capaTableRowStates(entry.table, cells), rowReviewOnly: true,
    cellEditable: props.editable ? cells.map(row => row.map(state => canEditReportField(props.actor, 'capa', false, state))) : undefined })
}
const models = computed(() => props.items.map(item => ({ ...item, state: capaItemReview(item, props.report, props.policy, props.scope),
  blocks: capaContentBlocks(item.entries).map(block => block.kind === 'causes' ? { ...block, entries: block.entries.map(rowModel) }
    : block.kind === 'row' ? { ...block, entry: rowModel(block.entry) } : { ...block, ...tableModel(block.entry) }) })))
function editCell(block, event) {
  emit('edit-cell', { ...event, section: block.entry.section, table: block.entry.index, column: block.sourceColumns[event.column] })
}
function input(entry, event) {
  if (!entry.editable || props.busy) return
  fit(event.target)
  emit('edit-row', { section: entry.section, key: entry.key, value: event.target.value })
}
</script>

<template>
  <table class="ccbody-table">
    <colgroup><col class="ccbody-label-column" /><col /></colgroup>
    <thead><tr><th scope="col">항목</th><th scope="col">내용</th></tr></thead>
    <tbody>
      <tr v-for="item in models" :key="item.label" class="ccbody-item">
        <th scope="row"><span class="ccbody-label">{{ item.label }}<ReportReviewMark v-if="reviewVisible" :label="item.state" /></span></th>
        <td>
          <template v-for="(block, index) in item.blocks" :key="index">
            <div v-if="block.kind === 'causes'" class="ccbody-scroll ccbody-block">
              <table class="ccbody-causes"><colgroup><col class="ccbody-cause-column" /><col class="ccbody-detail-column" /><col /></colgroup><thead><tr><th scope="col">원인</th><th scope="col">구분</th><th scope="col">내용</th></tr></thead>
                <tbody><tr v-for="entry in block.entries" :key="entry.section + ':' + entry.key">
                  <th v-if="entry.groupLabel" scope="rowgroup" class="ccbody-cause" :rowspan="entry.rowSpan">{{ entry.groupLabel }}</th>
                  <th scope="row"><span class="ccbody-label">{{ entry.detailLabel }}<ReportReviewMark v-if="reviewVisible" :label="entry.state" /></span></th>
                  <td><textarea v-if="entry.editable" v-fit :value="entry.row.v" rows="1" :disabled="busy" :data-row-key="entry.key" :aria-label="entry.label" :aria-invalid="!!entry.error || undefined" @input="input(entry, $event)"></textarea><ReportLockedValue v-else :muted="editable">{{ entry.displayValue }}</ReportLockedValue><small v-if="entry.error" class="ccbody-error" role="alert">{{ entry.error }}</small><small v-if="entry.edited" class="ccbody-edited">고침</small></td>
                </tr></tbody>
              </table>
            </div>
            <div v-else-if="block.kind === 'row'" class="ccbody-block">
              <p v-if="block.entry.label !== item.label" class="ccbody-source-label">{{ block.entry.label }}<ReportReviewMark v-if="reviewVisible" :label="block.entry.state" /></p>
              <textarea v-if="block.entry.editable" v-fit :value="block.entry.row.v" rows="1" :disabled="busy" :data-row-key="block.entry.key" :aria-label="block.entry.label" :aria-invalid="!!block.entry.error || undefined" @input="input(block.entry, $event)"></textarea>
              <ReportLockedValue v-else :muted="editable">{{ block.entry.displayValue }}</ReportLockedValue><small v-if="block.entry.error" class="ccbody-error" role="alert">{{ block.entry.error }}</small><small v-if="block.entry.edited" class="ccbody-edited">고침</small>
            </div>
            <div v-else class="ccbody-block"><p v-if="block.table.title" class="ccbody-source-label">{{ block.table.title }}</p><ReportReadOnlyTable v-bind="block.table" :show-review="reviewVisible" :cell-labels="tableLabels" :review-busy="busy" @edit-cell="editCell(block, $event)" @open-document="emit('open-document', $event)" /></div>
          </template>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.ccbody-table { width: 100%; table-layout: fixed; border-collapse: collapse; text-align: left; font-size: var(--font-14); line-height: 1.6; }
.ccbody-label-column { width: calc(var(--space-24) * 9); }
.ccbody-table > thead > tr > th { padding: var(--space-12) var(--space-16); border-bottom: 1px solid var(--text-primary); color: var(--text-secondary); font-weight: 500; }
.ccbody-item > th, .ccbody-item > td { padding: var(--space-12) var(--space-16); border-bottom: 1px solid var(--border-line); vertical-align: middle; overflow-wrap: anywhere; }
.ccbody-item > th { color: var(--text-sub-strong); font-weight: 500; }
.ccbody-label { display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); }
.ccbody-block + .ccbody-block { margin-top: var(--space-16); }
.ccbody-block p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.ccbody-block .ccbody-source-label { margin-bottom: var(--space-8); color: var(--text-secondary); font-size: var(--font-13); }
.ccbody-block textarea { display: block; width: 100%; min-width: 0; padding: var(--space-8) var(--space-12); border: 1px solid var(--border-line); border-radius: var(--radius-10); background: var(--surface-card); color: var(--text-primary); font: inherit; line-height: inherit; overflow: hidden; resize: none; }
.ccbody-block textarea:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 1px; }
.ccbody-scroll { min-width: 0; overflow-x: auto; }
.ccbody-causes { width: 100%; min-width: calc(var(--space-20) * 24); table-layout: fixed; border-collapse: collapse; }
.ccbody-cause-column { width: calc(var(--space-20) * 4); }
.ccbody-detail-column { width: calc(var(--space-20) * 8); }
.ccbody-causes th, .ccbody-causes td { padding: var(--space-12) var(--space-16); border-bottom: 1px solid var(--border-line); vertical-align: middle; font-weight: 400; }
.ccbody-causes thead th { color: var(--text-secondary); }
.ccbody-causes .ccbody-cause { text-align: center; border-right: 1px solid var(--border-line); font-weight: 700; }
.ccbody-error { display: block; margin-top: var(--space-8); color: var(--status-danger-strong); }
.ccbody-edited { display: block; color: var(--text-secondary); font-size: var(--font-12); }
@media (max-width: 900px) { .ccbody-label-column { width: calc(var(--space-16) * 7); } .ccbody-item > th, .ccbody-item > td { padding-inline: var(--space-8); } }
</style>
