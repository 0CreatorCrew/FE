<script setup>
import CompletionDisposition from './CompletionDisposition.vue'
import { rcaReportLinkedTables } from '../rcaReportPresentation'
import { reportValueParagraphs } from '../reportEvidence'
import { reportRowDisplayValue, reportTableDisplayRows } from '../reportDatePresentation'
import { isAiRevision } from '../rcaRevision'
import sixFigure from '../assets/report/rca-sim02-six.png'
import { computed, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Sk from './Sk.vue'
import { skCount, skSeen } from '../skCount'
import ReportReviewMark from './ReportReviewMark.vue'
import { editReportRow, confirmReportRow, reportFieldLabel } from '../reportReview'
import { completionReportPresentation, completionFieldSection, completionReportRaw, COMPLETION_PDF_TITLE } from '../completionReportPresentation'
import { capaReportLayout, capaItemReview, capaReportRaw } from '../capaReportLayout'
import CapaReportBody from './CapaReportBody.vue'
import { useReportToc } from '../useReportToc'
import { reportRowPresentation, reportRowTables, reportDisplayTitle, reportDisplayMode, reportDisplayNotice } from '../reportRowPresentation'
import ReportLockedValue from './ReportLockedValue.vue'
import ReportReadOnlyTable from './ReportReadOnlyTable.vue'
import LoadFail from './LoadFail.vue'
import { toast } from '../toast'
import { toastFor } from '../oops'
import { statusTone } from '../status'
import { flow } from '../flow'
import { agent } from '../agent'
import { drafts } from '../drafts'
import { fieldReviewScope, figureFieldKey, figureValue, policyFigureReview, confirmFigureField, reportFieldPolicy, reportSourceReadOnly, reportReviewVisible, FIELD_REVIEW, policyRowReview, policyCellReview, policySectionFilled, canEditReportField, editTableField } from '../reportFieldPolicy'
import { role, ROLE } from '../role'
import { api, useLoad } from '../api'
import { useTextareaFit } from '../useTextareaFit'

// 입력 직후 글 칸 높이를 맞추되 입력 자체는 검토 완료로 취급하지 않는다.
const { vFit, fit } = useTextareaFit()

// 발생 보고서와 조사 보고서가 같이 쓰는 편집기. 받는 동안에는 스켈레톤, 못 받으면 다시 불러오기.
const props = defineProps({ report: Object, actor: String, reviewSource: Object, reviewType: String, reviewContext: String, rowLabels: Object, tableLabels: Object, validationError: Object, endActionsSection: Number, failed: Boolean, error: { type: null, default: null }, readOnly: Boolean, previewOnly: Boolean, managed: Boolean, busy: Boolean, initialSection: Number, showCompleteness: { type: Boolean, default: true }, notice: String, statusLabel: String })
const emit = defineEmits(['retry', 'save-row', 'edit-row', 'edit-cell', 'select-section', 'open-document'])
const router = useRouter()
const reviewType = computed(() => props.reviewType ?? (props.report?.flow === 'confirmed' ? 'incident' : 'rca'))
const actor = computed(() => props.actor ?? role.value)
const sourceReadOnly = computed(() => reportSourceReadOnly(actor.value, reviewType.value))
const reviewPolicy = computed(() => reportFieldPolicy(props.report, actor.value, reviewType.value, props.reviewSource))
const reviewScope = computed(() => props.report ? fieldReviewScope(props.report, actor.value, reviewType.value, props.reviewContext) : '')
const { data: confirmations, loading: reviewLoading, error: reviewError, reload: reloadReviews } = useLoad(() => props.managed || sourceReadOnly.value || !reviewScope.value ? {} : api.reportFieldReviews(reviewScope.value), { sk: false })
watch(reviewScope, reloadReviews)
const fieldKey = (no, key) => JSON.stringify([no, key])
watch(confirmations, fields => {
  if (props.managed || sourceReadOnly.value || !doc.value || finished.value) return
  for (const s of doc.value.sections) for (const row of s.rows) {
    if (fields?.[fieldKey(s.no, row.k)]?.value === row.v) confirmReportRow(row, reviewScope.value)
  }
  for (const s of doc.value.sections) for (const figure of s.figures ?? []) {
    if (fields?.[figureFieldKey(s.no, figure.id)]?.value === figureValue(figure)) confirmFigureField(doc.value, s.no, figure.id, reviewScope.value)
  }
})

const MODES = [
  ['edit', '편집기'],
  ['raw', '원문'],
  ['preview', '미리보기'],
]
const current = ref(1)
const root = ref(null)
const { toc, tocStyle } = useReportToc(root)
const selectedMode = ref('edit')
const mode = computed(() => reportDisplayMode(selectedMode.value, props.previewOnly, editingLocked.value))
// 받은 보고서에 사람이 고쳐 둔 칸을 얹은 것. 화면은 이것을 고친다
const doc = ref(null)
// 다음에 같은 줄 수만큼 스켈레톤을 그리려고, 본문이 그려진 뒤의 항목 줄 수를 적어 둔다
// 줄 높이는 역할과 보기 방식과 화면 폭에 따라 다르다(75, 47 등). 그래서 줄 수만으로는 높이가 맞지 않아, 그려진 조각의 높이도 같이 적어 두고 다음 방문의 스켈레톤을 그 높이로 맞춘다
// 목차는 좁은 폭(900 이하)에서만 내용만큼 높아진다. 넓은 폭에서는 화면 높이에 맞춘 값이라 기억하지 않는다
const SK_PARTS = { head: '.redit-head', toc: '.redit-toc', bar: '.redit-bar', doc: '.redit-doc' }
const narrowToc = () => window.innerWidth <= 900
const SK_MAX = 20000
const sizeKey = (part) => 'redit-' + part + ':' + reviewType.value + ':' + actor.value + ':' + window.innerWidth
const skSize = (part) => { const height = skCount(sizeKey(part), 0, SK_MAX); return height ? { height: height + 'px', boxSizing: 'border-box', overflow: 'hidden' } : null }
// 본문은 두 번에 걸쳐 그려진다(글이 먼저, 몇 ms 뒤 입력 칸). 처음 값만 적으면 실제보다 작으므로, 조각의 크기가 바뀔 때마다 다시 적는다
// 화면은 늘 같은 목차와 보기 방식으로 열린다. 다른 목차나 미리보기를 보는 동안의 높이를 적으면 다음 방문의 스켈레톤이 그 높이로 그려지므로, 열린 때의 모습일 때만 적는다
let sizeWatch = null
let sizeTimer = 0
let opened = null
function recordSizes() {
  if (!doc.value || !root.value) return
  if (!opened || current.value !== opened.section || selectedMode.value !== opened.mode) return
  skSeen('redit-rows:' + reviewType.value + ':' + actor.value, root.value.querySelectorAll('.redit-doc tbody tr').length, 40)
  for (const [part, selector] of Object.entries(SK_PARTS)) { if (part === 'toc' && !narrowToc()) continue; const height = Math.round(root.value.querySelector(selector)?.offsetHeight ?? 0); if (height) skSeen(sizeKey(part), height, SK_MAX) }
}
watch(doc, async (now) => {
  sizeWatch?.disconnect()
  sizeWatch = null
  clearTimeout(sizeTimer)
  if (!now) return
  await nextTick()
  recordSizes()
  if (typeof ResizeObserver !== 'function' || !root.value) return
  // 창 폭을 끄는 동안에는 폭마다 적지 않고, 크기가 잠잠해진 뒤 한 번만 적는다
  sizeWatch = new ResizeObserver(() => { clearTimeout(sizeTimer); sizeTimer = window.setTimeout(recordSizes, 200) })
  for (const selector of Object.values(SK_PARTS)) { const part = root.value.querySelector(selector); if (part) sizeWatch.observe(part) }
}, { flush: 'post' })
onBeforeUnmount(() => { sizeWatch?.disconnect(); clearTimeout(sizeTimer) })
const submitting = ref(false)
watch(
  [() => props.report, () => props.rowLabels],
  ([r]) => {
    if (!r) return (doc.value = null)
    const sameManagedReport = props.managed && (reviewType.value === 'incident'
      ? !!doc.value && doc.value.docNo === r.docNo && doc.value.code === r.code && doc.value.batch === r.batch
      : doc.value?.id === r.id)
    r = JSON.parse(JSON.stringify(r))
    for (const s of r.sections) {
      for (const row of s.rows) {
        row.displayLabel = reportFieldLabel(props.rowLabels?.[s.no]?.[row.k] ?? row.label ?? row.k)
        row.first = r.realRcaReport && row.serverField ? row.serverField.value ?? '' : r.realIncident && row.serverField === 'initial_assessment'
          ? r.serverIncident.sections.quality_impact.initial_assessment ?? '' : row.v
        const mine = props.managed ? undefined : drafts.get(r.docNo, row.k)
        if (!props.readOnly && mine !== undefined) editReportRow(row, mine, true)
      }
    }
    doc.value = r
    if (!sameManagedReport) current.value = props.initialSection ?? (props.readOnly ? 1 : r.startSection ?? 1)
    // 작성 가능한 초안은 편집기로 열고 완료·읽기 전용 본문은 표시 모드에서 잠근다.
    if (!sameManagedReport) selectedMode.value = props.readOnly ? 'preview' : 'edit'
    if (!sameManagedReport || !opened) opened = { section: current.value, mode: selectedMode.value }
  },
  { immediate: true },
)
watch(() => props.initialSection, value => { if (doc.value?.sections.some(section => section.no === value)) current.value = value })
function selectSection(no) { current.value = no; emit('select-section', no) }
async function focusRow(no, key) {
  const destination = reviewType.value === 'capa' ? capaLayout.value.find(s => s.items.some(item => item.entries.some(entry => entry.kind === 'row' && entry.section === no && entry.key === key)))?.no : completionFieldSection(completionSections.value, no, key)
  selectSection(destination ?? no)
  selectedMode.value = 'edit'
  await nextTick()
  const input = [...(root.value?.querySelectorAll('textarea, input[type=radio]') ?? [])].find(node => node.dataset.rowKey === key)
  input?.focus({ preventScroll: true })
  input?.scrollIntoView({ block: 'center' })
}
defineExpose({ focusRow })
function inputRow(row, event, no = current.value) {
  if (mode.value !== 'edit' || !canEditRow(row, no) || props.busy || submitting.value) return
  fit(event.target)
  if (!props.managed && row.v !== event.target.value && (row.review)) {
    void api.invalidateReportField(reviewScope.value, fieldKey(current.value, row.k)).catch(() => toast.show('fail', '변경된 본문의 확인 상태를 저장하지 못했습니다'))
  }
  editReportRow(row, event.target.value, true)
  if (props.managed) emit('edit-row', { section: no, key: row.k, value: event.target.value })
}

function canEditRow(row, no = current.value) {
  return (props.managed || !reviewLoading.value && !reviewError.value) && canEditReportField(actor.value, reviewType.value, finished.value, policyRowReview(row, no, reviewPolicy.value, reviewScope.value))
}
function cellStates(table, ti, no = current.value) {
  return table.rows.map((row, ri) => row.map((_, ci) => policyCellReview(doc.value, no, ti, ri, ci, reviewPolicy.value, reviewScope.value)))
}
function editCell(ti, { row, column, value }, no = current.value) {
  const table = doc.value.sections.find(item => item.no === no).tables[ti]
  if (mode.value !== 'edit' || editingLocked.value || props.busy || !canEditReportField(actor.value, reviewType.value, finished.value, cellStates(table, ti, no)[row][column])) return
  editTableField(doc.value, { section: no, table: ti, row, column, value })
  emit('edit-cell', { section: no, table: ti, row, column, value })
}
const figureState = figure => policyFigureReview(doc.value, current.value, figure, reviewPolicy.value, reviewScope.value)
const completionSections = computed(() => reviewType.value === 'completion' ? completionReportPresentation(doc.value, props.reviewSource) : null)
const displaySections = computed(() => completionSections.value ?? doc.value?.sections ?? [])
const capaLayout = computed(() => reviewType.value === 'capa' ? capaReportLayout(doc.value) : [])
const capaSection = computed(() => capaLayout.value.find(s => s.no === current.value))
const tocSections = computed(() => reviewType.value === 'capa' ? capaLayout.value : displaySections.value)
const section = computed(() => displaySections.value.find(s => s.no === current.value))
const sectionName = computed(() => capaSection.value?.name ?? section.value?.name)
const completionRows = computed(() => section.value?.rows.map(row => [row.k, row.v]) ?? [])
const completionRowState = row => row.parts.some(p => p.row && policyRowReview(p.row, p.section, reviewPolicy.value, reviewScope.value) === FIELD_REVIEW.NEEDED) ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED
function editCapaRow({ section: no, key, value }) {
  const row = doc.value?.sections.find(item => item.no === no)?.rows.find(item => item.k === key)
  if (!row || mode.value !== 'edit' || props.busy || submitting.value || !canEditRow(row, no)) return
  editReportRow(row, value, true)
  emit('edit-row', { section: no, key, value })
}
const leadingFigures = computed(() => section.value?.figures?.filter(figure => figure.beforeRows) ?? [])
const trailingFigures = computed(() => section.value?.figures?.filter(figure => !figure.beforeRows) ?? [])
const rowPresentation = computed(() => Object.fromEntries((doc.value?.sections ?? []).map(s => [s.no, reportRowPresentation(doc.value, s, reviewType.value)])))
const rowGroups = computed(() => completionSections.value ? [] : rowPresentation.value[current.value] ?? [])
const displayRowValue = reportRowDisplayValue
const rowTables = computed(() => reportRowTables(rowGroups.value).map(table => ({
  ...table,
  entries: table.rows.map(item => ({ ...item, row: section.value.rows[item.index] })),
  previewRows: table.rows.map(item => [item.label, displayRowValue(section.value.rows[item.index])]),
  rowStates: reviewVisible.value ? table.rows.map(item => policyRowReview(section.value.rows[item.index], current.value, reviewPolicy.value, reviewScope.value)) : undefined,
})))
const linkedTables = computed(() => rcaReportLinkedTables(doc.value, section.value).map(({ table, index, key, readOnly }) => {
  const states = reviewVisible.value && (!readOnly || doc.value.realRcaReport) ? cellStates(table, index) : undefined
  const editable = !readOnly && mode.value === 'edit' && !editingLocked.value && states
    ? states.map(row => row.map(state => canEditReportField(actor.value, reviewType.value, finished.value, state))) : undefined
  const rowStates = doc.value.realRcaReport && states ? states.map(row => row.includes(FIELD_REVIEW.NEEDED) ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED) : undefined
  return { table, index, key, states, editable, rowStates }
}))
const following = computed(() => props.readOnly && !completionSections.value ? (doc.value?.sections.filter(s => doc.value.followingSections?.[current.value]?.includes(s.no)) ?? []).map(s => ({ ...s, tableRows: s.rows.map(row => [row.displayLabel ?? row.k, displayRowValue(row)]) })) : [])
// 승인했거나 보낸 보고서는 더 고치지 못한다
const finished = computed(() => props.readOnly || !(props.managed && props.report?.revisionRequest) && Boolean(reviewType.value === 'incident' ? doc.value?.incidentApproved : doc.value?.flow && flow[doc.value.flow]))
// 승인했거나 보낸 보고서는 초안이 아니다
const editingLocked = computed(() => finished.value || sourceReadOnly.value)
const title = computed(() => reviewType.value === 'completion' ? COMPLETION_PDF_TITLE : reportDisplayTitle(doc.value, reviewType.value, finished.value))
const status = computed(() => props.statusLabel ?? (finished.value ? doc.value?.doneLabel : doc.value?.status))
const raw = computed(() => {
  const r = doc.value
  if (!r) return []
  if (completionSections.value) return completionReportRaw(completionSections.value, title.value)
  if (reviewType.value === 'capa') return capaReportRaw(r, reportDisplayNotice(r, props.notice))
  const lines = [`# ${title.value}`, '']
  const notice = reportDisplayNotice(r, props.notice)
  if (notice) lines.push(`> ${notice}`, '')
  for (const s of r.sections) {
    lines.push(`## ${s.no}. ${s.name}`, '')
    for (const figure of s.figures?.filter(item => item.beforeRows) ?? []) lines.push(`### ${figure.label}`, figure.alt, '')
    for (const table of reportRowTables(rowPresentation.value[s.no])) {
      lines.push(`| ${table.columns.join(' | ')} |`, `| ${table.columns.map(() => '---').join(' | ')} |`)
      for (const item of table.rows) {
        const value = displayRowValue(s.rows[item.index])
        lines.push(table.grouped ? `| ${item.groupLabel ?? ''} | ${item.label} | ${value} |` : `| ${item.label} | ${value} |`)
      }
    }
    for (const { table } of rcaReportLinkedTables(r, s)) {
      if (table.title) lines.push('', `### ${table.title}`)
      lines.push(`| ${table.columns.join(' | ')} |`, `| ${table.columns.map(() => '---').join(' | ')} |`)
      for (const cells of reportTableDisplayRows(table)) lines.push(`| ${cells.map((cell, i) => typeof cell === 'object' ? cell.text ?? '기록 보기' : i === 0 ? props.tableLabels?.[cell] ?? cell : cell).join(' | ')} |`)
    }
    for (const figure of s.figures?.filter(item => !item.beforeRows) ?? []) lines.push('', figure.alt)
    lines.push('')
  }
  return lines
})

// 지금 절에서 사람이 고친 칸의 이름
const edited = computed(() => new Set(section.value?.rows.filter((row) => props.managed ? row.v !== row.first || doc.value.realRcaReport && row.serverField?.state === 'edited' : drafts.get(doc.value.docNo, row.k) !== undefined).map((row) => row.k)))
// 목차의 체크: 자료가 미확인 항목이 남았다고 적지 않은 절
const reviewVisible = computed(() => reportReviewVisible(actor.value, reviewType.value, finished.value, props.showCompleteness))
const bodyReviewVisible = computed(() => reviewVisible.value && mode.value !== 'preview')
function sectionFilled(s) {
  if (props.report?.realIncident) return s.filled === true
  if (reviewType.value === 'capa') return s.items.every(item => capaItemReview(item, doc.value, reviewPolicy.value, reviewScope.value) === FIELD_REVIEW.FILLED)
  return completionSections.value ? s.rows.every(row => completionRowState(row) === FIELD_REVIEW.FILLED) : policySectionFilled(doc.value, s, reviewPolicy.value, reviewScope.value)
}
const filled = computed(() => new Set(tocSections.value.filter(sectionFilled).map(s => s.no)))
const unconfirmed = computed(() => doc.value?.sections.filter(s => !filled.value.has(s.no)).length ?? 0)

// 칸을 떠날 때 저장한다. 비운 칸은 저장하지 않고 받은 값으로 되돌린다(빈 채로 승인되거나 보내지지 않게)
function saveRow(row) {
  if (props.managed) { if (canEditRow(row)) emit('save-row'); return }
  if (!canEditRow(row)) return
  const id = doc.value.docNo
  if (!String(row.v).trim()) {
    row.v = row.first
    drafts.remove(id, row.k)
    return toast.show('fail', `${row.k}: 비울 수 없어 처음 값으로 되돌렸습니다`)
  }
  if (row.v === row.first) drafts.remove(id, row.k)
  else { void api.saveProcessReportField(doc.value.batch, current.value, row.k, row.v, reviewScope.value).then(() => toast.show('ok', '저장했습니다')).catch(error => toast.show('fail', toastFor(error, globalThis.navigator?.onLine !== false))); return }
  toast.show('ok', '저장했습니다')
}

async function submit() {
  if (props.managed) return
  const r = doc.value
  if (!r || reviewType.value === 'incident' || finished.value || submitting.value || actor.value !== ROLE.PROCESS || !['incident', 'rca'].includes(reviewType.value)) return
  submitting.value = true
  try {
    if (r.flow === 'sent') await api.submitRcaReport(r)
    else { await api.rememberReportSource(props.report); flow[r.flow] = true }
    toast.show('ok', r.doneToast)
    if (r.startAgent) agent.start(r.startAgent)
    router.push(r.submitTo)
  } catch {
    toast.show('fail', '제출본을 저장하지 못했습니다. 내용을 유지했으니 다시 보내 주세요')
  } finally { submitting.value = false }
}
</script>

<template>
  <div ref="root" class="body" :class="{ 'redit-preview-only': previewOnly }">
    <LoadFail v-if="failed" :error="error" @retry="$emit('retry')" />
    <template v-else>
      <div class="redit-head" :class="{ 'redit-head-sk': !doc }" :style="doc ? null : skSize('head')">
        <template v-if="!doc">
          <div class="redit-what" aria-hidden="true"><Sk w="78px" h="24px" /><Sk w="96px" h="30px" /><Sk w="265px" h="24px" /></div>
          <div class="redit-do" aria-hidden="true"><Sk w="96px" h="26px" shape="pill" /><Sk w="105px" h="40px" /></div>
        </template>
        <template v-else>
          <div class="redit-what">
            <span v-if="!doc.realRcaReport || doc.type !== title" class="redit-type"><i class="redit-dia" aria-hidden="true"></i>{{ doc.type }}</span>
            <h2>{{ title }}</h2>
            <span class="redit-meta num">{{ (doc.displayDocNo ?? doc.docNo) ? (doc.displayDocNo ?? doc.docNo) + ', ' : '' }}Code {{ doc.code }}, Batch {{ doc.batch }}</span>
          </div>
          <div class="redit-do">
            <span v-if="reviewVisible && doc.unconfirmed !== undefined && unconfirmed" class="status wait num">검토 필요 {{ unconfirmed }}건</span>
            <span class="status" :class="statusTone(status)">{{ status }}</span>
            <slot name="header-actions" />
            <button v-if="!finished && !managed && reviewType !== 'incident' && actor === ROLE.PROCESS && doc.submitLabel" class="btn primary" type="button" :disabled="submitting" @click="submit">{{ submitting ? '보내는 중' : doc.submitLabel }}</button>
          </div>
        </template>
      </div>

      <LoadFail v-if="reviewError && reviewVisible" plain :error="reviewError" @retry="reloadReviews" />
      <slot name="feedback" />
      <div class="card redit">
        <nav ref="toc" class="redit-toc" :style="[tocStyle, !doc && narrowToc() ? skSize('toc') : null]" aria-label="목차">
          <div class="redit-toc-content">
            <div v-if="!doc" class="redit-sk-toc" aria-hidden="true"><p><Sk w="32px" h="18px" /></p><span v-for="i in 6" :key="i"><Sk w="24px" h="24px" shape="circle" /><Sk :w="i % 2 ? '120px' : '88px'" h="18px" /></span></div>
            <template v-else>
              <p>목차</p>
              <button v-for="s in tocSections" :key="s.no" type="button" :class="{ on: s.no === current }" :aria-current="s.no === current ? 'true' : undefined" @click="selectSection(s.no)">
                <span class="redit-no num">{{ s.no }}</span>
                <span class="redit-name">{{ s.name }}</span>
                <template v-if="reviewVisible">
                  <ReportReviewMark :label="filled.has(s.no) ? FIELD_REVIEW.FILLED : FIELD_REVIEW.NEEDED" />
                </template>
              </button>
              <div v-if="$slots['toc-footer']" class="redit-toc-extra"><slot name="toc-footer" /></div>
            </template>
          </div>
          <p v-if="doc && reviewVisible" class="redit-legend">
            <ReportReviewMark :label="FIELD_REVIEW.FILLED" aria-hidden="true" />채움
            <ReportReviewMark :label="FIELD_REVIEW.NEEDED" aria-hidden="true" />검토 필요
          </p>
        </nav>

        <section>
          <header class="redit-bar" :class="{ 'redit-managed-bar': managed }" :style="doc ? null : skSize('bar')">
            <div v-if="section && (notice || $slots.related)" class="redit-context">
              <h3>{{ section.no }}. {{ sectionName }}</h3>
              <p v-if="notice" class="redit-notice">{{ notice }}</p>
              <nav v-if="$slots.related" class="redit-related" aria-label="같은 사건의 자료"><slot name="related" /></nav>
            </div>
            <h3 v-else-if="section">{{ section.no }}. {{ sectionName }}</h3>
            <Sk v-else w="160px" h="18px" />
            <Sk v-if="!previewOnly && !editingLocked && !doc" class="redit-modes-sk" w="296px" h="44px" />
            <div v-else-if="!previewOnly && !editingLocked" class="redit-modes" role="group" aria-label="보기" :style="{ '--i': MODES.findIndex((m) => m[0] === mode) }">
              <span class="redit-thumb" aria-hidden="true"></span>
              <button v-for="m in MODES" :key="m[0]" type="button" :aria-pressed="mode === m[0]" :class="{ on: mode === m[0] }" @click="selectedMode = m[0]">{{ m[1] }}</button>
            </div>
          </header>

          <div v-if="!doc" class="redit-sk-doc" :style="skSize('doc')" role="status" aria-label="보고서 불러오는 중">
            <Sk h="21px" w="46%" />
            <div class="redit-sk-table" aria-hidden="true">
              <p class="redit-sk-head"><Sk w="40px" h="14px" /><Sk w="40px" h="14px" /></p>
              <p v-for="i in skCount('redit-rows:' + reviewType + ':' + actor, reviewType === 'incident' && actor === ROLE.PROCESS ? 10 : 6, 40)" :key="i"><Sk :w="i % 3 ? '96px' : '132px'" h="18px" /><Sk h="42px" /></p>
            </div>
          </div>

          <div v-else-if="mode === 'raw'" class="redit-raw">
            <div v-for="(line, i) in raw" :key="i" class="redit-line" :class="{ strong: line.startsWith('#') }">
              <span class="redit-ln num" aria-hidden="true">{{ i + 1 }}</span><span>{{ line }}</span>
            </div>
          </div>

          <div v-else class="redit-doc">
            <p v-if="mode === 'edit' && !editingLocked" class="redit-key" aria-hidden="true"><span><i></i>수정</span><span><i class="lock"></i>잠김</span><span><i class="fixed"></i>고침</span></p>
            <CapaReportBody v-if="reviewType === 'capa'" :report="doc" :items="capaSection?.items ?? []" :policy="reviewPolicy" :scope="reviewScope" :actor="actor" :editable="mode === 'edit' && !editingLocked" :review-visible="bodyReviewVisible" :busy="submitting || busy" :validation-error="validationError" :table-labels="tableLabels" @edit-row="editCapaRow" @edit-cell="editCell($event.table, $event, $event.section)" @open-document="emit('open-document', $event)" />
            <template v-else>
            <figure v-for="figure in leadingFigures" :key="figure.id" class="redit-source-figure redit-leading-figure">
              <h4>{{ figure.label }}</h4>
              <img :src="figure.asset === 'rca-sim02-six' ? sixFigure : undefined" :alt="figure.alt" />
              <figcaption v-if="bodyReviewVisible"><ReportReviewMark :label="figureState(figure)" />{{ figureState(figure) }}</figcaption>
            </figure>
            <template v-if="completionSections">
              <ReportReadOnlyTable v-if="mode === 'preview' || editingLocked" :show-review="bodyReviewVisible" :columns="['항목', '내용']" :rows="completionRows" />
              <table v-else class="redit-completion-table">
                <thead><tr><th scope="col">항목</th><th scope="col">내용</th></tr></thead>
                <tbody><tr v-for="entry in section.rows" :key="entry.k">
                  <th scope="row"><span class="redit-row-label" :class="{ 'redit-review-first': doc.realRcaReport }">{{ entry.k }}<ReportReviewMark v-if="bodyReviewVisible" :label="completionRowState(entry)" /></span></th>
                  <td><div class="redit-completion-parts"><div v-for="(part, index) in entry.parts" :key="index" class="redit-completion-part">
                    <template v-if="part.row && canEditRow(part.row, part.section)">
                      <CompletionDisposition v-if="doc.completionQaOnly && part.section === 5 && part.key === '최종 처분 상태'" :model-value="part.row.v" :row-key="part.key" :disabled="submitting || busy" :invalid="validationError?.section === part.section && validationError?.key === part.key" @update:model-value="editCapaRow({ section: part.section, key: part.key, value: $event })" />
                      <textarea v-else v-fit :value="part.row.v" rows="1" :data-row-key="part.key" :disabled="submitting || busy" :aria-label="entry.k + ' ' + part.label" :aria-invalid="validationError?.section === part.section && validationError?.key === part.key || undefined" @input="inputRow(part.row, $event, part.section)"></textarea>
                      <small v-if="validationError?.section === part.section && validationError?.key === part.key" class="redit-row-error" role="alert">{{ validationError.message }}</small>
                      <small v-if="part.row.v !== part.row.first" class="redit-by">고침</small>
                    </template>
                    <ReportLockedValue v-else>{{ part.row ? (entry.parts.length > 1 ? part.label + ': ' : '') + displayRowValue(part.row) : part.value }}</ReportLockedValue>
                  </div></div></td>
                </tr></tbody>
              </table>
            </template>
            <template v-for="table in rowTables" :key="table.start">
              <ReportReadOnlyTable v-if="mode === 'preview' || editingLocked" :show-review="bodyReviewVisible" :columns="table.grouped ? table.columns.slice(1) : table.columns" :why-table="table.why" :root-table="table.root" :paragraph-values="doc.realRcaReport && table.root" :rows="table.previewRows" :row-states="table.rowStates" :row-groups="table.rows" />
              <div v-else class="redit-table-scroll">
                <table :class="{ 'redit-why': table.grouped }">
                  <colgroup v-if="table.grouped"><col class="redit-why-cause" /><col class="redit-why-stage" /><col /></colgroup>
                  <thead><tr><th v-for="column in table.columns" :key="column" scope="col">{{ column }}</th></tr></thead>
                  <tbody>
                    <tr v-for="item in table.entries" :key="item.key">
                      <th v-if="table.grouped && (item.groupLabel || !item.causeId)" class="redit-cause-cell" scope="rowgroup" :rowspan="item.rowSpan || 1">{{ item.groupLabel }}</th>
                      <th scope="row"><span class="redit-row-label" :class="{ 'redit-review-first': doc.realRcaReport }">{{ item.label }}<span v-if="bodyReviewVisible" class="redit-row-review"><ReportReviewMark :label="policyRowReview(item.row, current, reviewPolicy, reviewScope)" /></span></span></th>
                      <td>
                        <template v-if="!canEditRow(item.row)">
                          <ReportLockedValue><template v-if="doc.realRcaReport && item.row.evidenceValue"><span v-for="(paragraph, pi) in reportValueParagraphs(displayRowValue(item.row))" :key="pi" class="redit-value-paragraph">{{ paragraph }}</span></template><template v-else>{{ displayRowValue(item.row) }}</template></ReportLockedValue>
                          <span v-if="mode === 'edit' && !editingLocked" class="redit-hide">잠김</span>
                        </template>
                        <template v-else>
                          <textarea v-fit :value="item.row.v" rows="1" :data-row-key="item.key" :disabled="submitting || busy" :aria-label="[item.causeId, item.label].filter(Boolean).join(' ')" :aria-invalid="validationError?.section === current && validationError?.key === item.key || undefined" :class="{ edited: edited.has(item.key), 'redit-ai-revision': isAiRevision(item.row) }" @input="inputRow(item.row, $event)" @change="saveRow(item.row)"></textarea>
                          <small v-if="validationError?.section === current && validationError?.key === item.key" class="redit-row-error" role="alert">{{ validationError.message }}</small>
                          <small v-if="isAiRevision(item.row)" class="redit-ai-label">AI 보완</small>
                          <small v-if="edited.has(item.key)" class="redit-by">고침</small>
                        </template>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </template>
            <p v-if="!section.rows.length" class="redit-notice">연결된 본문 자료가 없습니다.</p>
            <section v-for="item in linkedTables" :key="item.key" class="redit-linked-table"><h3 v-if="item.table.title">{{ item.table.title }}</h3><ReportReadOnlyTable v-bind="item.table" :show-review="bodyReviewVisible" :row-review-only="doc.realRcaReport" :row-states="item.rowStates" :cell-states="item.states" :cell-editable="item.editable" :review-busy="busy" :cell-labels="tableLabels" :end-actions="section.no === endActionsSection" @edit-cell="editCell(item.index, $event)" @open-document="emit('open-document', $event)" /></section>
            <figure v-for="figure in trailingFigures" :key="figure.id" class="redit-source-figure">
              <img :src="figure.asset === 'rca-sim02-six' ? sixFigure : undefined" :alt="figure.alt" />
              <figcaption v-if="bodyReviewVisible"><ReportReviewMark :label="figureState(figure)" />{{ figureState(figure) }}</figcaption>
            </figure>
            <template v-for="next in following" :key="next.no"><h3 class="redit-following">{{ next.no }}. {{ next.name }}</h3><ReportReadOnlyTable :show-review="bodyReviewVisible" :columns="['항목', '내용']" :rows="next.tableRows" /></template>
            </template>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.redit-review-first { justify-content: flex-start !important; }
.redit-review-first > .redit-row-review { order: -1; flex: none; }
.redit-ai-label { display: inline-block; margin: var(--space-4) var(--space-16); color: var(--action-primary); font-size: var(--font-12); font-weight: 700; }
.redit-doc td textarea.redit-ai-revision { border: 2px solid var(--action-primary); }
.redit-completion-table th, .redit-completion-table td { vertical-align: middle; }
.redit-completion-parts { display: grid; gap: var(--space-8); white-space: pre-wrap; }
.redit-completion-part { position: relative; }
.redit-source-figure { margin: var(--space-24) 0 0; }
.redit-leading-figure { margin-top: 0; margin-bottom: var(--space-24); }
.redit-leading-figure h4 { margin: 0 0 var(--space-12); font-size: var(--font-16); }
.redit-source-figure img { display: block; width: 100%; height: auto; }
.redit-source-figure figcaption { display: flex; align-items: center; gap: var(--space-8); margin-top: var(--space-8); }
.redit-table-scroll { min-width: 0; overflow-x: auto; }
.redit-doc .redit-why { table-layout: fixed; min-width: calc(var(--space-20) * 24); }
.redit-why-cause { width: calc(var(--space-20) * 4); }
.redit-why-stage { width: calc(var(--space-20) * 8); }
.redit-doc .redit-why tbody th { width: auto; }
.redit-doc .redit-why .redit-cause-cell { border-right: 1px solid var(--border-line); vertical-align: middle; text-align: center; font-weight: 700; }
.redit-why .redit-row-label { min-width: 0; }
.redit-why .redit-row-review { flex: none; }
.redit-why td { overflow-wrap: anywhere; }
.redit-why textarea { min-width: 0; }
.redit-table-scroll + .redit-table-scroll, .redit-doc :deep(.rreadonly-scroll + .rreadonly-scroll) { margin-top: var(--space-16); }
.redit-row-review { display: inline-flex; align-items: center; gap: var(--space-8); }
.redit-row-label { display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); }
.redit-row-error { display: block; padding: var(--space-8) var(--space-16); color: var(--status-danger-strong); font-size: var(--font-13); }
.redit-value-paragraph { display: block; white-space: pre-wrap; word-break: keep-all; }
.redit-value-paragraph + .redit-value-paragraph { margin-top: var(--space-16); }
.redit-linked-table { min-width: 0; margin-top: var(--space-24); }
.redit-linked-table h3 { margin: 0 0 var(--space-12); font-size: var(--font-16); }
.redit-context { min-width: 0; }
.redit-following { margin-top: var(--space-24); font-size: var(--font-16); }
.redit-notice { margin: var(--space-8) 0 0; color: var(--text-sub-strong); font-size: var(--font-14); line-height: 1.6; }
.redit-related { display: flex; flex-wrap: wrap; gap: var(--space-12); margin-top: var(--space-8); font-size: var(--font-14); }
.redit-managed-bar { flex-wrap: wrap; }
.redit-managed-bar .redit-modes { grid-template-columns: repeat(3, minmax(0, 96px)); max-width: 100%; margin-left: auto; }
.redit-managed-bar .redit-thumb { width: calc((100% - var(--space-8)) / 3); }
.redit-toc-extra { margin-top: auto; }
.redit-head { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; min-height: 64px; padding: 12px 14px 12px 24px; border-radius: 20px; background: #fff; }
.redit-what { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
.redit-do { flex: none; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 10px; margin-left: auto; }
.redit-head h2 { margin: 0; font-size: 20px; font-weight: 600; }
.redit-type { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.redit-dia { width: 8px; height: 8px; transform: rotate(45deg); background: var(--danger); }
.redit-meta { color: var(--text-secondary); }
.redit-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

.redit { display: grid; grid-template-columns: 264px minmax(0, 1fr); min-height: 640px; overflow: clip; }
.redit-toc { position: sticky; top: var(--space-16); align-self: start; display: flex; flex-direction: column; height: var(--redit-toc-height, calc(100dvh - var(--space-16) * 2)); min-height: 0; padding: 10px; border-right: 1px solid var(--line); overflow-y: auto; }
.redit-toc-content { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto; }
.redit-toc p { margin: 0; padding: 14px 14px 12px; font-size: 15px; color: var(--text-secondary); }
.redit-toc button { flex: none; position: relative; display: flex; align-items: center; gap: 14px; min-height: 44px; padding: 8px 14px; border: 0; border-radius: 12px; background: none; font: inherit; color: var(--ink); text-align: left; cursor: pointer; }
.redit-toc button:hover { background: var(--soft); }
.redit-toc button.on { background: var(--soft); font-weight: 700; }
.redit-toc button:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: -2px; }
.redit-no { color: var(--text-sub-strong); font-size: 14px; font-weight: 400; }
.redit-name { flex: 1; word-break: keep-all; }
.redit-toc .redit-legend { flex: none; flex-wrap: wrap; margin-top: auto; padding: 16px 14px 10px; font-size: 14px; display: flex; gap: 8px; align-items: center; }
/* 스켈레톤은 실제 목차(제목 49, 줄 44)와 본문(머리 줄 46, 항목 줄 75)의 크기를 그대로 쓴다 */
.redit-sk-toc p { display: flex; align-items: center; height: 49px; padding: 0 14px; }
.redit-sk-toc span { display: flex; align-items: center; gap: var(--space-12); height: 44px; padding: 0 14px; }
.redit-sk-doc { display: grid; gap: var(--space-12); align-content: start; padding: var(--space-20) var(--space-24) 36px; }
.redit-sk-table p { display: grid; grid-template-columns: 184px minmax(0, 1fr); gap: var(--space-16); align-items: center; box-sizing: border-box; height: 75px; padding: 0 var(--space-16); border-bottom: 1px solid var(--border-line); }
.redit-sk-table .redit-sk-head { height: 46px; border-bottom-color: var(--border-control); }

.redit-bar { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 24px; border-bottom: 1px solid var(--line); }
.redit-bar h3 { margin: 0; font-size: 18px; font-weight: 600; }
/* 보기 단추: 고른 것 밑으로 흰 알약이 옮겨 간다 */
.redit-modes-sk { border-radius: 14px; }
.redit-modes { position: relative; display: grid; grid-template-columns: repeat(3, 96px); padding: 4px; border-radius: 14px; background: rgba(2, 32, 71, 0.06); }
.redit-modes button { position: relative; z-index: 1; height: 36px; border: 0; border-radius: 10px; background: none; font: inherit; color: var(--text-sub-strong); cursor: pointer; }
.redit-modes button.on { color: var(--ink); font-weight: 700; }
.redit-modes button:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: -2px; }
.redit-thumb { position: absolute; left: 4px; top: 4px; width: 96px; height: 36px; border-radius: 10px; background: #fff; box-shadow: 0 1px 3px rgba(0, 27, 55, 0.14); transform: translateX(calc(var(--i) * 100%)); transition: transform 0.25s ease; }

.redit-doc { padding: 20px 24px 36px; }
.redit-preview-only .redit-bar { padding-top: var(--space-12); padding-bottom: var(--space-12); }
.redit-preview-only .redit-doc { padding-top: var(--space-12); }
.redit-key { display: flex; justify-content: flex-end; gap: 16px; margin: 0 0 12px; font-size: 14px; color: var(--text-secondary); }
.redit-key span { display: inline-flex; align-items: center; gap: 6px; }
.redit-key i { width: 12px; height: 12px; border-radius: 4px; border: 1px solid var(--text-secondary); background: #fff; }
.redit-key .lock { border-color: var(--soft); background: var(--soft); box-shadow: 0 0 0 1px var(--line); }
.redit-key .fixed { border: 1.5px solid var(--accent); }
.redit-doc table { width: 100%; border-collapse: collapse; }
.redit-doc thead th { padding: var(--space-12) var(--space-16); border-bottom: 1.5px solid var(--ink); font-size: 14px; font-weight: 500; color: var(--text-secondary); text-align: left; }
.redit-doc tbody th { word-break: keep-all; width: 216px; padding: var(--space-12) var(--space-16); border-bottom: 1px solid var(--line); font-weight: 500; text-align: left; vertical-align: middle; }
.redit-doc tbody td { position: relative; padding: var(--space-12) var(--space-16); border-bottom: 1px solid var(--line); vertical-align: middle; }
.redit-doc textarea { display: block; width: 100%; padding: 8px 64px 8px 14px; border: 1px solid var(--line); border-radius: 10px; background: #fff; font: inherit; line-height: 1.55; color: inherit; min-height: 42px; overflow: hidden; resize: none; }
.redit-doc textarea:hover { border-color: var(--text-secondary); }
.redit-doc textarea:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 1px; border-color: var(--primary); }
.redit-doc textarea.edited { border: 1.5px solid var(--accent); }
/* 입력 칸과 표의 모양은 CAPA 보고서 본문(CapaReportBody)과 같게 맞춘다: 글 14, 줄 높이 1.6, 옅은 테두리, 안쪽 8과 12, 초점은 파란 테 */
.redit-doc table { font-size: var(--font-14); line-height: 1.6; }
.redit-doc thead th { border-bottom: 1px solid var(--text-primary); font-size: inherit; }
.redit-doc tbody th { color: var(--text-sub-strong); border-bottom-color: var(--border-line); }
.redit-doc tbody td { border-bottom-color: var(--border-line); }
.redit-doc textarea { min-width: 0; padding: var(--space-8) var(--space-12); border: 1px solid var(--border-line); border-radius: var(--radius-10); background: var(--surface-card); color: var(--text-primary); line-height: inherit; }
.redit-doc textarea:hover { border-color: var(--border-line); }
.redit-doc textarea:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 1px; border-color: var(--border-line); }
/* 고친 칸은 오른쪽에 고친 사람 표시가 놓이므로 그 자리만큼 비운다 */
.redit-doc textarea.edited { padding-right: calc(var(--space-16) * 4); }
.redit-doc textarea.edited:hover, .redit-doc textarea.edited:focus-visible { border-color: var(--accent); }
.redit-by { position: absolute; right: 16px; top: 13px; font-size: 14px; font-weight: 500; color: #8f4a00; pointer-events: none; }

.redit-raw { margin: 20px 24px 24px; padding: 14px 0; border-radius: 14px; background: var(--soft); font-size: 15px; font-family: ui-monospace, 'SF Mono', Menlo, monospace; overflow-x: auto; }
.redit-line { display: flex; gap: 20px; padding: 2px 18px; white-space: pre; }
.redit-line.strong { font-weight: 700; }
.redit-ln { flex: none; width: 22px; text-align: right; color: var(--text-sub-strong); }

@media (max-width: 900px) {
  /* 1fr은 안쪽의 가장 넓은 조각(스켈레톤의 보기 단추 296)만큼 버틴다. 0까지 줄어들 수 있게 한다 */
  .redit { grid-template-columns: minmax(0, 1fr); }
  .redit-sk-table p { grid-template-columns: 78px minmax(0, 1fr); }
  /* 좁은 폭에서는 제목이 두 줄이 된다. 처음 방문(기억한 높이가 없을 때)의 머리 줄도 그 높이로 잡는다 */
  .redit-head-sk { height: 82px; box-sizing: border-box; }
  .redit-head-sk .redit-what, .redit-head-sk .redit-do { flex-wrap: wrap; min-width: 0; max-width: 100%; }
  .redit-head-sk .sk { max-width: 100%; }
  .redit-bar > .sk { max-width: 100%; }
  .redit-sk-doc, .redit-sk-table { min-width: 0; }
  .redit-toc { position: static; align-self: stretch; height: auto; max-height: var(--redit-toc-height, calc(100dvh - var(--space-16) * 2)); border-right: 0; border-bottom: 1px solid var(--line); }
  .redit-doc tbody th { width: 110px; }
}
@media (prefers-reduced-motion: reduce) { .redit-thumb { transition: none; } }
</style>
