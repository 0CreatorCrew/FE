<script setup>
import { computed, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Sk from './Sk.vue'
import ReportReviewMark from './ReportReviewMark.vue'
import { REPORT_REVIEW, reportRowReview, reportSectionFilled, reportTableRowReview, editReportRow, confirmReportRow, hasReportValue, reportReviewScope, reportFieldLabel } from '../reportReview'
import ReportReadOnlyTable from './ReportReadOnlyTable.vue'
import LoadFail from './LoadFail.vue'
import { toast } from '../toast'
import { statusTone } from '../status'
import { flow } from '../flow'
import { agent } from '../agent'
import { drafts } from '../drafts'
import { role } from '../role'
import { api, useLoad } from '../api'
import { useTextareaFit } from '../useTextareaFit'

// 입력 직후 글 칸 높이를 맞추되 입력 자체는 검토 완료로 취급하지 않는다.
const { vFit, fit } = useTextareaFit()

// 발생 보고서와 조사 보고서가 같이 쓰는 편집기. 받는 동안에는 스켈레톤, 못 받으면 다시 불러오기.
const props = defineProps({ report: Object, reviewType: String, reviewOpen: Boolean, reviewContext: String, rowLabels: Object, tableLabels: Object, validationError: Object, endActionsSection: Number, failed: Boolean, readOnly: Boolean, previewOnly: Boolean, managed: Boolean, busy: Boolean, initialSection: Number, showCompleteness: { type: Boolean, default: true }, notice: String, statusLabel: String })
const emit = defineEmits(['retry', 'edit-row', 'review-row', 'select-section', 'open-document'])
const router = useRouter()
const reviewType = computed(() => props.reviewType ?? (props.report?.flow === 'confirmed' ? 'incident' : 'rca'))
const reviewScope = computed(() => props.report ? (props.managed ? props.report.id : reportReviewScope(props.report, reviewType.value, role.value, props.reviewContext)) : '')
const { data: confirmations, loading: reviewLoading, error: reviewError, reload: reloadReviews } = useLoad(() => props.managed || !reviewScope.value ? {} : api.reportFieldReviews(reviewScope.value))
watch(reviewScope, reloadReviews)
const fieldKey = (no, key) => JSON.stringify([no, key])
watch(confirmations, fields => {
  if (props.managed || !doc.value || finished.value && !props.reviewOpen) return
  for (const s of doc.value.sections) for (const row of s.rows) {
    if (fields?.[fieldKey(s.no, row.k)]?.value === row.v) confirmReportRow(row, reviewScope.value)
  }
})

const MODES = [
  ['edit', '편집기'],
  ['raw', '원문'],
  ['preview', '미리보기'],
]
const current = ref(1)
const root = ref(null)
const selectedMode = ref('edit')
const mode = computed(() => props.previewOnly ? 'preview' : selectedMode.value)
// 받은 보고서에 사람이 고쳐 둔 칸을 얹은 것. 화면은 이것을 고친다
const doc = ref(null)
const submitting = ref(false)
watch(
  [() => props.report, () => props.rowLabels],
  ([r]) => {
    if (!r) return (doc.value = null)
    const sameManagedReport = props.managed && doc.value?.id === r.id
    r = JSON.parse(JSON.stringify(r))
    for (const s of r.sections) {
      for (const row of s.rows) {
        row.displayLabel = reportFieldLabel(props.rowLabels?.[s.no]?.[row.k] ?? row.k)
        row.first = row.v // 받은 값. 칸을 비우면 이 값으로 되돌린다
        const mine = props.managed ? undefined : drafts.get(r.docNo, row.k)
        if (!props.readOnly && mine !== undefined) editReportRow(row, mine)
      }
    }
    doc.value = r
    if (!sameManagedReport) current.value = props.initialSection ?? (props.readOnly ? 1 : r.startSection ?? 1)
    // 발생 보고서 초안은 읽는 것이 먼저라 미리보기로 연다. 고치려면 편집기를 누른다
    if (!sameManagedReport) selectedMode.value = props.readOnly || r.flow === 'confirmed' ? 'preview' : 'edit'
  },
  { immediate: true },
)
watch(() => props.initialSection, value => { if (doc.value?.sections.some(section => section.no === value)) current.value = value })
function selectSection(no) { current.value = no; emit('select-section', no) }
async function focusRow(no, key) {
  selectSection(no)
  selectedMode.value = 'edit'
  await nextTick()
  const input = [...(root.value?.querySelectorAll('textarea') ?? [])].find(node => node.dataset.rowKey === key)
  input?.focus({ preventScroll: true })
  input?.scrollIntoView({ block: 'center' })
}
defineExpose({ focusRow })
function inputRow(row, event) {
  fit(event.target)
  if (!props.managed && row.v !== event.target.value && (row.review || reviewing.value)) {
    void api.invalidateReportField(reviewScope.value, fieldKey(current.value, row.k)).catch(() => toast.show('fail', '변경된 본문의 확인 상태를 저장하지 못했습니다'))
  }
  editReportRow(row, event.target.value)
  if (props.managed) emit('edit-row', { section: current.value, key: row.k, value: event.target.value })
}

const reviewing = ref(false)
let active = true
onBeforeUnmount(() => { active = false })
function canConfirm(row) {
  return reviewVisible.value && (!props.readOnly || props.reviewOpen) && hasReportValue(row.v) && reportRowReview(row, reviewType.value, reviewScope.value) === REPORT_REVIEW.NEEDED
}
async function confirmRow(row) {
  if (!active || !canConfirm(row) || reviewing.value || props.busy || reviewLoading.value || reviewError.value) return
  const scope = reviewScope.value, value = row.v, no = current.value
  reviewing.value = true
  try {
    if (!props.managed) await api.confirmReportField(scope, fieldKey(no, row.k), value)
    if (!active || reviewScope.value !== scope || row.v !== value) return
    confirmReportRow(row, scope)
    if (props.managed) emit('review-row', { section: no, key: row.k, value })
  } catch { toast.show('fail', '확인 상태를 저장하지 못했습니다. 다시 확인해 주세요') }
  finally { reviewing.value = false }
}
const section = computed(() => doc.value?.sections.find((s) => s.no === current.value))
const previewRows = computed(() => section.value?.rows.map(row => [row.displayLabel ?? row.k, row.v]) ?? [])
const following = computed(() => props.readOnly ? (doc.value?.sections.filter(s => doc.value.followingSections?.[current.value]?.includes(s.no)) ?? []).map(s => ({ ...s, tableRows: s.rows.map(row => [row.displayLabel ?? row.k, row.v]) })) : [])
// 승인했거나 보낸 보고서는 더 고치지 못한다
const finished = computed(() => props.readOnly || Boolean(doc.value?.flow && flow[doc.value.flow]))
// 승인했거나 보낸 보고서는 초안이 아니다
const title = computed(() => (finished.value ? doc.value.title.replace(/ 초안$/, '') : doc.value?.title))
const status = computed(() => props.statusLabel ?? (finished.value ? doc.value?.doneLabel : doc.value?.status))
const raw = computed(() => {
  const r = doc.value
  if (!r) return []
  const lines = [`# ${props.readOnly ? title.value : r.title}`, '']
  const notice = props.notice ?? r.notice
  if (notice) lines.push(`> ${notice}`, '')
  for (const s of r.sections) {
    lines.push(`## ${s.no}. ${s.name}`, '', '| 항목 | 내용 |', '| --- | --- |')
    for (const row of s.rows) lines.push(`| ${row.displayLabel ?? row.k} | ${!props.managed && !props.readOnly && row.kind === 'record' ? '{{' + row.k.replace(/\s/g, '_') + '}}' : row.v} |`)
    for (const table of s.tables ?? []) {
      if (table.title) lines.push('', `### ${table.title}`)
      lines.push(`| ${table.columns.join(' | ')} |`, `| ${table.columns.map(() => '---').join(' | ')} |`)
      for (const cells of table.rows) lines.push(`| ${cells.map((cell, i) => typeof cell === 'object' ? cell.text ?? '기록 보기' : i === 0 ? props.tableLabels?.[cell] ?? cell : cell).join(' | ')} |`)
    }
    lines.push('')
  }
  return lines
})

// 지금 절에서 사람이 고친 칸의 이름
const edited = computed(() => new Set(section.value?.rows.filter((row) => props.managed ? row.v !== row.first : drafts.get(doc.value.docNo, row.k) !== undefined).map((row) => row.k)))
// 목차의 체크: 자료가 미확인 항목이 남았다고 적지 않은 절
const reviewVisible = computed(() => props.showCompleteness && (!finished.value || props.reviewOpen))
const filled = computed(() => new Set(doc.value?.sections.filter(s => reportSectionFilled(s, reviewType.value, reviewScope.value)).map(s => s.no)))
const unconfirmed = computed(() => doc.value?.sections.filter(s => !filled.value.has(s.no)).length ?? 0)
const rowReviews = computed(() => reviewVisible.value ? section.value?.rows.map(row => reportRowReview(row, reviewType.value, reviewScope.value)) : undefined)

// 칸을 떠날 때 저장한다. 비운 칸은 저장하지 않고 받은 값으로 되돌린다(빈 채로 승인되거나 보내지지 않게)
function saveRow(row) {
  if (props.readOnly || props.managed) return
  const id = doc.value.docNo
  if (!String(row.v).trim()) {
    row.v = row.first
    drafts.remove(id, row.k)
    return toast.show('fail', `${row.k}: 비울 수 없어 처음 값으로 되돌렸습니다`)
  }
  if (row.v === row.first) drafts.remove(id, row.k)
  else drafts.set(id, row.k, row.v)
  toast.show('ok', '저장했습니다')
}

async function submit() {
  const r = doc.value
  if (!r || finished.value || submitting.value) return
  submitting.value = true
  try {
    if (r.flow === 'sent') await api.submitRcaReport(r)
    else flow[r.flow] = true
    toast.show('ok', r.doneToast)
    if (r.startAgent) agent.start(r.startAgent)
    router.push(r.submitTo)
  } catch {
    toast.show('fail', '제출본을 저장하지 못했습니다. 내용을 유지했으니 다시 보내 주세요')
  } finally { submitting.value = false }
}
</script>

<template>
  <div ref="root" class="body">
    <LoadFail v-if="failed" @retry="$emit('retry')" />
    <template v-else>
      <div class="redit-head">
        <template v-if="!doc">
          <Sk w="320px" h="24px" />
          <span class="redit-gap"></span>
          <Sk w="170px" h="40px" />
        </template>
        <template v-else>
          <div class="redit-what">
            <span class="redit-type"><i class="redit-dia" aria-hidden="true"></i>{{ doc.type }}</span>
            <h2>{{ title }}</h2>
            <span class="redit-meta num">{{ doc.docNo ? doc.docNo + ', ' : '' }}Code {{ doc.code }}, Batch {{ doc.batch }}</span>
          </div>
          <div class="redit-do">
            <span v-if="reviewVisible && doc.unconfirmed !== undefined && unconfirmed" class="status wait num">미확인 {{ unconfirmed }}건</span>
            <span class="status" :class="statusTone(status)">{{ status }}</span>
            <slot name="header-actions" />
            <button v-if="!finished && !managed" class="btn primary" type="button" :disabled="submitting" @click="submit">{{ submitting ? '보내는 중' : doc.submitLabel }}</button>
          </div>
        </template>
      </div>

      <LoadFail v-if="reviewError && reviewVisible" @retry="reloadReviews" />
      <slot name="feedback" />
      <div class="card redit">
        <nav class="redit-toc" :class="{ 'redit-review-toc': reviewVisible }" aria-label="목차">
          <div v-if="!doc" class="redit-sk"><Sk v-for="i in 5" :key="i" h="18px" /></div>
          <template v-else>
            <p>목차</p>
            <button v-for="s in doc.sections" :key="s.no" type="button" :class="{ on: s.no === current }" :aria-current="s.no === current ? 'true' : undefined" @click="selectSection(s.no)">
              <span class="redit-no num">{{ s.no }}</span>
              <span class="redit-name">{{ s.name }}</span>
              <template v-if="reviewVisible">
                <ReportReviewMark :label="filled.has(s.no) ? REPORT_REVIEW.FILLED : REPORT_REVIEW.NEEDED" />
              </template>
            </button>
            <div v-if="$slots['toc-footer']" class="redit-toc-extra"><slot name="toc-footer" /></div>
            <p v-if="reviewVisible" class="redit-legend">
              <ReportReviewMark :label="REPORT_REVIEW.FILLED" aria-hidden="true" />채움
              <ReportReviewMark :label="REPORT_REVIEW.NEEDED" aria-hidden="true" />확인 필요
            </p>
          </template>
        </nav>

        <section>
          <header class="redit-bar" :class="{ 'redit-managed-bar': managed }">
            <div v-if="section && (notice || $slots.related)" class="redit-context">
              <h3>{{ section.no }}. {{ section.name }}</h3>
              <p v-if="notice" class="redit-notice">{{ notice }}</p>
              <nav v-if="$slots.related" class="redit-related" aria-label="같은 사건의 자료"><slot name="related" /></nav>
            </div>
            <h3 v-else-if="section">{{ section.no }}. {{ section.name }}</h3>
            <Sk v-else w="160px" h="18px" />
            <Sk v-if="!previewOnly && !doc" class="redit-modes-sk" w="296px" h="44px" />
            <div v-else-if="!previewOnly" class="redit-modes" role="group" aria-label="보기" :style="{ '--i': MODES.findIndex((m) => m[0] === mode) }">
              <span class="redit-thumb" aria-hidden="true"></span>
              <button v-for="m in MODES" :key="m[0]" type="button" :aria-pressed="mode === m[0]" :class="{ on: mode === m[0] }" @click="selectedMode = m[0]">{{ m[1] }}</button>
            </div>
          </header>

          <div v-if="!doc" class="redit-sk redit-sk-doc">
            <Sk h="16px" w="70%" />
            <Sk v-for="i in 7" :key="i" h="34px" />
          </div>

          <div v-else-if="mode === 'raw'" class="redit-raw">
            <div v-for="(line, i) in raw" :key="i" class="redit-line" :class="{ strong: line.startsWith('#') }">
              <span class="redit-ln num" aria-hidden="true">{{ i + 1 }}</span><span>{{ line }}</span>
            </div>
          </div>

          <div v-else class="redit-doc">
            <p v-if="mode === 'edit' && !finished" class="redit-key" aria-hidden="true"><span><i></i>수정</span><span><i class="lock"></i>잠김</span><span><i class="fixed"></i>고침</span></p>
            <ReportReadOnlyTable v-if="mode === 'preview' || finished" :columns="['항목', '내용']" :rows="previewRows" :row-states="rowReviews" :review-actions="section.rows.map(canConfirm)" :review-busy="reviewing || busy || reviewLoading || !!reviewError" @confirm-row="confirmRow(section.rows[$event])" />
            <table v-else>
              <thead><tr><th scope="col">항목</th><th scope="col">내용</th></tr></thead>
              <tbody>
                <tr v-for="r in section.rows" :key="r.k">
                  <th scope="row"><span class="redit-row-label">{{ r.displayLabel ?? r.k }}<span class="redit-row-review"><button v-if="canConfirm(r)" class="btn small" type="button" :disabled="reviewing || busy || reviewLoading || !!reviewError" :aria-label="(r.displayLabel ?? r.k) + ' 확인'" @click="confirmRow(r)">확인</button><ReportReviewMark v-if="reviewVisible" :label="reportRowReview(r, reviewType, reviewScope)" /></span></span></th>
                  <td :class="{ record: r.kind === 'record' }">
                    <template v-if="mode === 'preview' || finished || r.kind === 'record'">
                      <span>{{ r.v }}</span>
                      <svg v-if="mode === 'edit' && !finished" class="redit-mark" width="12" height="14" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="1" y="6" width="10" height="7" rx="1.5" /><path d="M3.5 6V4a2.5 2.5 0 0 1 5 0v2" /></svg>
                      <span v-if="mode === 'edit' && !finished" class="redit-hide">잠김</span>
                    </template>
                    <template v-else>
                      <textarea v-fit :value="r.v" rows="1" :data-row-key="r.k" :disabled="submitting || busy" :aria-label="r.displayLabel ?? r.k" :aria-invalid="validationError?.section === current && validationError?.key === r.k || undefined" :class="{ edited: edited.has(r.k) }" @input="inputRow(r, $event)" @change="saveRow(r)"></textarea>
                      <small v-if="validationError?.section === current && validationError?.key === r.k" class="redit-row-error" role="alert">{{ validationError.message }}</small>
                      <small v-if="edited.has(r.k)" class="redit-by">고침</small>
                    </template>
                  </td>
                </tr>
              </tbody>
            </table>
            <p v-if="!section.rows.length" class="redit-notice">연결된 본문 자료가 없습니다.</p>
            <section v-for="(table, index) in section.tables ?? []" :key="index" class="redit-linked-table"><h3 v-if="table.title">{{ table.title }}</h3><ReportReadOnlyTable v-bind="table" :row-states="reviewVisible ? table.rows.map(cells => reportTableRowReview(table, cells)) : undefined" :cell-labels="tableLabels" :end-actions="section.no === endActionsSection" @open-document="emit('open-document', $event)" /></section>
            <template v-for="next in following" :key="next.no"><h3 class="redit-following">{{ next.no }}. {{ next.name }}</h3><ReportReadOnlyTable :columns="['항목', '내용']" :rows="next.tableRows" /></template>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.redit-row-review { display: inline-flex; align-items: center; gap: var(--space-8); }
.redit-row-label { display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); }
.redit-row-error { display: block; padding: var(--space-8) var(--space-16); color: var(--status-danger-strong); font-size: var(--font-13); }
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
.redit-toc .redit-toc-extra + .redit-legend { margin-top: 0; }
.redit-head { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; min-height: 64px; padding: 12px 14px 12px 24px; border-radius: 20px; background: #fff; }
.redit-what { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
.redit-do { flex: none; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 10px; margin-left: auto; }
.redit-head h2 { margin: 0; font-size: 20px; font-weight: 600; }
.redit-type { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.redit-dia { width: 8px; height: 8px; transform: rotate(45deg); background: var(--danger); }
.redit-meta { color: var(--text-secondary); }
.redit-gap { flex: 1; }
.redit-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

.redit { display: grid; grid-template-columns: 264px minmax(0, 1fr); min-height: 640px; overflow: hidden; }
.redit-toc { display: flex; flex-direction: column; padding: 10px; border-right: 1px solid var(--line); }
.redit-toc p { margin: 0; padding: 14px 14px 12px; font-size: 15px; color: var(--text-secondary); }
.redit-toc button { position: relative; display: flex; align-items: center; gap: 14px; min-height: 44px; padding: 8px 14px; border: 0; border-radius: 12px; background: none; font: inherit; color: var(--ink); text-align: left; cursor: pointer; }
.redit-toc button:hover { background: var(--soft); }
.redit-toc button.on { background: var(--soft); font-weight: 700; }
.redit-toc button:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: -2px; }
.redit-no { color: var(--text-sub-strong); font-size: 14px; font-weight: 400; }
.redit-name { flex: 1; word-break: keep-all; }
.redit-toc .redit-legend { margin-top: auto; padding: 16px 14px 10px; font-size: 14px; display: flex; gap: 8px; align-items: center; }
.redit-review-toc .redit-toc-extra { margin-top: 0; }
.redit-toc.redit-review-toc .redit-legend { margin-top: var(--space-16); }
.redit-sk { display: grid; gap: 14px; padding: 16px 14px; }
.redit-sk-doc { padding: 20px 24px; }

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
.redit-key { display: flex; justify-content: flex-end; gap: 16px; margin: 0 0 12px; font-size: 14px; color: var(--text-secondary); }
.redit-key span { display: inline-flex; align-items: center; gap: 6px; }
.redit-key i { width: 12px; height: 12px; border-radius: 4px; border: 1px solid var(--text-secondary); background: #fff; }
.redit-key .lock { border-color: var(--soft); background: var(--soft); box-shadow: 0 0 0 1px var(--line); }
.redit-key .fixed { border: 1.5px solid var(--accent); }
.redit-doc table { width: 100%; border-collapse: collapse; }
.redit-doc thead th { padding: 6px 16px 10px; border-bottom: 1.5px solid var(--ink); font-size: 14px; font-weight: 500; color: var(--text-secondary); text-align: left; }
.redit-doc thead th:last-child { padding-left: 14px; }
.redit-doc tbody th { word-break: keep-all; width: 216px; padding: 14px 16px; border-bottom: 1px solid var(--line); font-weight: 500; text-align: left; vertical-align: middle; }
.redit-doc tbody td { position: relative; padding: 5px 4px 5px 0; border-bottom: 1px solid var(--line); }
.redit-doc td > span:first-child { display: block; padding: 8px 40px 8px 14px; border-radius: 10px; line-height: 1.55; }
.redit-doc td.record > span:first-child { background: var(--soft); }
.redit-mark { position: absolute; right: 16px; top: 50%; transform: translateY(-50%); color: var(--text-secondary); pointer-events: none; }
.redit-doc textarea { display: block; width: 100%; padding: 8px 64px 8px 14px; border: 1px solid var(--line); border-radius: 10px; background: #fff; font: inherit; line-height: 1.55; color: inherit; min-height: 42px; overflow: hidden; resize: none; }
.redit-doc textarea:hover { border-color: var(--text-secondary); }
.redit-doc textarea:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 1px; border-color: var(--primary); }
.redit-doc textarea.edited { border: 1.5px solid var(--accent); }
.redit-by { position: absolute; right: 16px; top: 13px; font-size: 14px; font-weight: 500; color: #8f4a00; pointer-events: none; }

.redit-raw { margin: 20px 24px 24px; padding: 14px 0; border-radius: 14px; background: var(--soft); font-size: 15px; font-family: ui-monospace, 'SF Mono', Menlo, monospace; overflow-x: auto; }
.redit-line { display: flex; gap: 20px; padding: 2px 18px; white-space: pre; }
.redit-line.strong { font-weight: 700; }
.redit-ln { flex: none; width: 22px; text-align: right; color: var(--text-sub-strong); }

@media (max-width: 900px) {
  .redit { grid-template-columns: 1fr; }
  .redit-toc { border-right: 0; border-bottom: 1px solid var(--line); }
  .redit-doc tbody th { width: 110px; }
}
@media (prefers-reduced-motion: reduce) { .redit-thumb { transition: none; } }
</style>
