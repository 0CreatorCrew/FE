<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoadFail from './LoadFail.vue'
import Sk from './Sk.vue'
import ReportEditor from './ReportEditor.vue'
import { COMPLETION_PDF_TITLE } from '../completionReportPresentation'
import { reportDisplayTitle, reportDisplayType } from '../reportRowPresentation'
import ReportReadOnlyTable from './ReportReadOnlyTable.vue'
import { capaDocumentSection } from '../qaCapaView'
const props = defineProps({ report: Object, document: Object, approvedRca: Boolean, compact: Boolean, subtitle: String, reportStatus: String, reportNotice: String, reportSection: Number, queryLoading: Boolean, noToc: Boolean, queryError: Object, querySection: { type: Number, default: 0 } })
const emit = defineEmits(['close', 'open-document', 'select-report-section', 'retry'])
const root = ref(null), closeButton = ref(null), route = useRoute(), router = useRouter()
const section = computed(() => capaDocumentSection(props.document, route.query.capaDocSection))
const queryActive = computed(() => (section.value?.no ?? 0) >= props.querySection)
const completionReport = computed(() => props.report?.title === '완료보고서')
const capaReport = computed(() => props.report?.title === 'CAPA 보고서')
const reviewType = computed(() => completionReport.value ? 'completion' : capaReport.value ? 'capa' : reportDisplayType(props.report, props.approvedRca ? 'rca' : undefined))
const title = computed(() => completionReport.value ? COMPLETION_PDF_TITLE : props.report ? reportDisplayTitle(props.report, reviewType.value, true) : props.document?.title ?? 'RCA 보고서')
const body = computed(() => section.value?.body ?? (section.value?.text ? [{ title: section.value.title, text: section.value.text }] : []))
watch([() => props.document?.id, () => section.value?.no], async () => { await nextTick(); root.value?.querySelector('.cpv-document')?.scrollTo({ top: 0 }) })
function select(no) { router.replace({ query: { ...route.query, capaDocSection: String(no) } }) }
let previous = null
function key(event) {
  if (event.key === 'Escape') { event.preventDefault(); emit('close') }
  if (event.key !== 'Tab') return
  const controls = [...root.value.querySelectorAll('button:not(:disabled), a[href], textarea, [tabindex="0"]')]
  const first = controls[0], last = controls.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
onMounted(async () => { previous = document.activeElement; await nextTick(); closeButton.value?.focus(); window.addEventListener('keydown', key) })
onBeforeUnmount(() => { window.removeEventListener('keydown', key); previous?.focus() })
</script>

<template>
  <Teleport to="body">
    <div class="cpv-veil" @click.self="$emit('close')">
      <section ref="root" class="cpv-dialog" :class="{ 'cpv-compact': compact, 'cpv-no-toc': noToc }" role="dialog" aria-modal="true" aria-labelledby="cpv-title">
        <header><div class="cpv-heading"><h2 id="cpv-title">{{ title }}</h2><span class="cpv-readonly">읽기 전용</span><p v-if="subtitle" class="cpv-subtitle">{{ subtitle }}</p></div><button ref="closeButton" class="btn" type="button" aria-label="미리보기 닫기" @click="$emit('close')">닫기</button></header>
        <div v-if="report" class="cpv-report"><ReportEditor :report="report" :review-type="reviewType" read-only preview-only :show-completeness="!approvedRca" :initial-section="reportSection" :status-label="reportStatus ?? 'RCA 승인 완료'" :notice="reportNotice ?? '승인된 조사 내용을 읽기 전용으로 확인합니다.'" @select-section="emit('select-report-section', $event)" @open-document="emit('open-document', $event)" /></div>
        <div v-else-if="document" class="cpv-document">
          <nav v-if="!noToc" aria-label="목차"><p>목차</p><button v-for="(item, index) in document.sections" :key="item.title" type="button" :class="{ 'cpv-selected': section === item }" :aria-current="section === item ? 'true' : undefined" @click="select(item.no ?? index)"><span>{{ item.no ?? index + 1 }}</span><span>{{ item.title }}</span></button></nav>
          <article v-if="section"><div v-if="noToc && document.sections.length > 1" class="cpv-inline-sections"><button v-for="item in document.sections" :key="item.no" class="btn small" type="button" @click="select(item.no)">{{ item.title }}</button></div><header class="cpv-section-header"><h3>{{ section.no }}. {{ section.title }}</h3><p v-if="section.description">{{ section.description }}</p></header><div class="cpv-content"><LoadFail v-if="queryActive && queryError" :error="queryError" @retry="emit('retry')" /><Sk v-else-if="queryActive && queryLoading" h="300px" /><template v-else-if="body.length"><section v-for="(part, index) in body" :key="index" :class="{ 'cpv-highlight': part.highlight }"><h4 v-if="part.title">{{ part.title }}</h4><p v-if="part.text">{{ part.text }}</p><ReportReadOnlyTable v-if="part.rows" :show-review="false" :columns="['항목', '내용']" :rows="part.rows.map(row => [row.label, row.value])" /><ReportReadOnlyTable v-if="part.table" v-bind="part.table" :show-review="false" @open-document="emit('open-document', $event)" /></section></template><p v-else>연결된 본문 자료가 없습니다.</p></div></article>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
:global(html:has(.cpv-veil)), :global(body:has(.cpv-veil)) { overflow: hidden; }
.cpv-veil { --cpv-gutter: var(--space-24); position: fixed; inset: 0; z-index: 100; background: rgb(25 31 40 / 60%); display: grid; place-items: center; padding: var(--cpv-gutter); }
.cpv-dialog { width: min(1060px, 100%); height: 90dvh; max-height: calc(100dvh - var(--cpv-gutter) * 2); min-height: 0; display: flex; flex-direction: column; border-radius: var(--radius-16); background: var(--surface-card); overflow: hidden; box-shadow: var(--shadow); }
.cpv-dialog > header { flex: none; display: flex; align-items: center; justify-content: space-between; gap: var(--space-16); padding: var(--space-16) var(--space-24); border-bottom: 1px solid var(--border-line); }
.cpv-heading { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-4) var(--space-12); }
.cpv-dialog > header > .btn { flex: none; }
.cpv-dialog h2 { min-width: 0; margin: 0; font-size: var(--font-18); overflow-wrap: anywhere; }
.cpv-readonly { font-size: var(--font-12); color: var(--text-secondary); white-space: nowrap; }
.cpv-heading .cpv-subtitle { flex-basis: 100%; margin: 0; color: var(--text-secondary); font-size: var(--font-11); line-height: 1.6; }
.cpv-dialog.cpv-compact { height: min(600px, 90dvh); }
.cpv-compact .cpv-document { grid-template-columns: 200px minmax(0, 1fr); }
.cpv-report, .cpv-document { flex: 1; min-height: 0; min-width: 0; overflow: auto; overscroll-behavior: contain; }
.cpv-report :deep(.body) { padding: var(--space-16); }
.cpv-report :deep(.redit) { min-height: 0; }
.cpv-report :deep(.redit > section) { min-width: 0; }
.cpv-report :deep(.redit-doc) { overflow-wrap: anywhere; }
.cpv-document { display: grid; grid-template-columns: 228px minmax(0, 1fr); align-content: start; }
.cpv-document nav { padding: var(--space-16); border-right: 1px solid var(--border-line); display: grid; align-content: start; gap: var(--space-8); }
.cpv-document nav button { display: flex; align-items: baseline; gap: var(--space-12); padding: var(--space-12); text-align: left; border: 0; border-radius: var(--radius-8); background: var(--surface-card); color: var(--text-sub-strong); font: inherit; font-size: var(--font-13); }
.cpv-document nav .cpv-selected { background: var(--action-primary-tint); color: var(--action-primary-pressed); font-weight: 700; }
.cpv-document article { min-width: 0; overflow-wrap: anywhere; }
.cpv-section-header { padding: var(--space-16) var(--space-24); border-bottom: 1px solid var(--border-line); }
.cpv-content { padding: var(--space-20) var(--space-24) calc(var(--space-24) + var(--space-12)); }
.cpv-document article section + section { margin-top: var(--space-24); }
.cpv-document .cpv-highlight { padding-left: var(--space-16); border-left: 2px solid var(--action-primary); }
.cpv-document h3 { margin: 0; font-size: var(--font-18); font-weight: 600; line-height: 1.5; }
.cpv-document h4 { margin: 0 0 var(--space-16); font-size: var(--font-16); font-weight: 600; line-height: 1.5; }
.cpv-document article p { white-space: pre-wrap; line-height: 1.8; font-size: var(--font-14); }
@media (max-width: 760px) { .cpv-veil { --cpv-gutter: var(--space-12); } .cpv-document, .cpv-compact .cpv-document { grid-template-columns: 1fr; } .cpv-document nav { border-right: 0; border-bottom: 1px solid var(--border-line); } }
.cpv-dialog.cpv-no-toc .cpv-document { grid-template-columns: minmax(0, 1fr); }
.cpv-inline-sections { display: flex; flex-wrap: wrap; gap: var(--space-8); padding: var(--space-12) var(--space-24); }
</style>
