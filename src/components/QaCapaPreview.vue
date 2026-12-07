<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ReportEditor from './ReportEditor.vue'
const props = defineProps({ report: Object, document: Object, approvedRca: Boolean })
const emit = defineEmits(['close'])
const root = ref(null), closeButton = ref(null), route = useRoute(), router = useRouter()
const section = computed(() => props.document?.sections.find((s, index) => String(s.no ?? index) === route.query.capaDocSection) ?? props.document?.sections.find(s => s.no === props.document.startSection) ?? props.document?.sections[0])
const body = computed(() => section.value?.body ?? (section.value?.text ? [{ title: section.value.title, text: section.value.text }] : []))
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
      <section ref="root" class="cpv-dialog" role="dialog" aria-modal="true" aria-labelledby="cpv-title">
        <header><div class="cpv-heading"><h2 id="cpv-title">{{ document?.title ?? '근본원인 조사 보고서' }}</h2><span class="cpv-readonly">읽기 전용</span></div><button ref="closeButton" class="btn" type="button" aria-label="미리보기 닫기" @click="$emit('close')">닫기</button></header>
        <div v-if="report" class="cpv-report"><ReportEditor :report="report" read-only preview-only :show-completeness="!approvedRca" status-label="RCA 승인 완료" notice="승인된 조사 내용을 읽기 전용으로 확인합니다." /></div>
        <div v-else-if="document" class="cpv-document"><nav aria-label="목차"><p>목차</p><button v-for="(item, index) in document.sections" :key="item.title" type="button" :class="{ 'cpv-selected': section === item }" :aria-current="section === item ? 'true' : undefined" @click="select(item.no ?? index)"><span>{{ item.no ?? index + 1 }}</span><span>{{ item.title }}</span></button></nav><article><template v-if="body.length"><section v-for="(part, index) in body" :key="index" :class="{ 'cpv-highlight': part.highlight }"><h3 v-if="part.title">{{ part.title }}</h3><p>{{ part.text }}</p></section></template><template v-else><h3>{{ section.title }}</h3><p>연결된 본문 자료가 없습니다.</p></template></article></div>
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
.cpv-report, .cpv-document { flex: 1; min-height: 0; min-width: 0; overflow: auto; overscroll-behavior: contain; }
.cpv-report :deep(.body) { padding: var(--space-16); }
.cpv-report :deep(.redit) { min-height: 0; }
.cpv-report :deep(.redit > section) { min-width: 0; }
.cpv-report :deep(.redit-doc) { overflow-wrap: anywhere; }
.cpv-document { display: grid; grid-template-columns: 228px minmax(0, 1fr); align-content: start; }
.cpv-document nav { padding: var(--space-16); border-right: 1px solid var(--border-line); display: grid; align-content: start; gap: var(--space-8); }
.cpv-document nav button { display: flex; align-items: baseline; gap: var(--space-12); padding: var(--space-12); text-align: left; border: 0; border-radius: var(--radius-8); background: var(--surface-card); color: var(--text-sub-strong); font: inherit; font-size: var(--font-13); }
.cpv-document nav .cpv-selected { background: var(--surface-muted); color: var(--text-primary); font-weight: 700; }
.cpv-document article { min-width: 0; padding: var(--space-24); overflow-wrap: anywhere; }
.cpv-document article section + section { margin-top: var(--space-24); }
.cpv-document .cpv-highlight { padding: var(--space-16); border-radius: var(--radius-8); background: var(--action-primary-tint); }
.cpv-document h3 { margin: 0 0 var(--space-20); font-size: var(--font-16); }
.cpv-document article p { white-space: pre-wrap; line-height: 1.8; font-size: var(--font-14); }
@media (max-width: 760px) { .cpv-veil { --cpv-gutter: var(--space-12); } .cpv-document { grid-template-columns: 1fr; } .cpv-document nav { border-right: 0; border-bottom: 1px solid var(--border-line); } }
</style>
