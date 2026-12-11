<script setup>
import { formatCapaActionText } from '../capaActionText'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { QA_REVIEW } from '../reviews'
import { capaCauses, capaRcaReport, selectedCapaCause, expandedCapaCauses, selectCapaCauseQuery, toggleCapaCauseQuery, preservedCapaCause, capaActionGroups, capaEvidenceState, toggleCapaEvidenceQuery, previewCapaEvidenceQuery } from '../qaCapaView'
import RcaCauseBadge from './RcaCauseBadge.vue'
import QaCapaPreview from './QaCapaPreview.vue'
import SimilarPick from './SimilarPick.vue'
import QaCapaSimilar from './QaCapaSimilar.vue'
import chevron from '../assets/qa-capa-chevron.svg'
import documentChevron from '../assets/qa-capa-document-chevron.svg'

const props = defineProps({ record: { type: Object, required: true } })
const route = useRoute(), router = useRouter()
const rcaReport = computed(() => capaRcaReport(props.record))
const causes = computed(() => capaCauses(props.record).map(cause => ({ ...cause, saved: cause.missing ? preservedCapaCause(props.record, cause.id) : [] })))
const selected = computed(() => selectedCapaCause(props.record, route.query.capaCause))
const actionGroups = computed(() => capaActionGroups(selected.value))
const expanded = computed(() => expandedCapaCauses(props.record, route.query.capaRoot))
const similar = computed(() => selected.value?.similar ?? props.record.plan?.similar)
const chosen = computed(() => similar.value?.cases.find((c) => String(c.no) === route.query.capaSimilar)?.no ?? null)
const evidence = computed(() => capaEvidenceState(props.record, route.query))
const preview = computed(() => evidence.value.preview)
function change(key, value) { router.replace({ query: { ...route.query, [key]: value || undefined } }) }
function toggleEvidence(key) { router.replace({ query: toggleCapaEvidenceQuery(props.record, route.query, key) }) }
function openEvidence(key) { router.replace({ query: previewCapaEvidenceQuery(props.record, route.query, key) }) }
function selectCause(id) { if (selected.value?.id !== id) router.replace({ query: selectCapaCauseQuery(route.query, id) }) }
function toggleCause(id) { router.replace({ query: toggleCapaCauseQuery(props.record, route.query, id) }) }
</script>

<template>
  <div class="ccdetail">
    <section class="ccdetail-section">
      <header><h3>확정 근본원인 (RCA)</h3><button v-if="!record.real" class="btn ccdetail-link" type="button" @click="change('capaPreview', 'rca')">RCA 보고서 보기</button></header>
      <p v-if="!causes.length" class="ccdetail-empty">연결된 확정 근본원인 자료가 없습니다.</p>
      <div v-for="cause in causes" :key="cause.id" class="ccdetail-box rca-analysis-card">
        <div class="ccdetail-root-row" :class="{ 'ccdetail-selected': selected?.id === cause.id }">
          <button class="ccdetail-select" type="button" :aria-pressed="selected?.id === cause.id" @click="selectCause(cause.id)"><RcaCauseBadge :label="cause.id" /><b>{{ cause.title }}</b></button>
          <button class="ccdetail-expand" type="button" :aria-label="cause.id + (expanded.includes(cause.id) ? ' 원인 근거 접기' : ' 원인 근거 펼치기')" :aria-expanded="expanded.includes(cause.id)" :aria-controls="'ccdetail-root-' + cause.id" @click.stop="toggleCause(cause.id)"><img :src="chevron" alt="" :class="{ 'ccdetail-open': expanded.includes(cause.id) }" /></button>
        </div>
        <div v-if="expanded.includes(cause.id)" :id="'ccdetail-root-' + cause.id">
          <p v-if="cause.description" class="ccdetail-description">{{ cause.description }}</p>
          <dl v-if="cause.evidence?.length" class="ccdetail-rows"><div v-for="row in cause.evidence" :key="row[0]"><dt>{{ row[0] }}</dt><dd>{{ row[1] }}</dd></div></dl>
          <dl v-if="cause.saved.length" class="ccdetail-rows"><div v-for="item in cause.saved" :key="item.source"><dt>{{ item.source }}</dt><dd>{{ item.text }}</dd></div></dl>
        </div>
      </div>
    </section>
    <template v-if="selected">
      <section class="ccdetail-section"><h3>CAPA 조치</h3><div v-for="group in actionGroups" :key="group.type" class="ccdetail-section" :aria-label="group.type + ' 조치'"><article v-for="action in group.actions" :key="action.key" class="ccdetail-box rca-analysis-card ccdetail-action"><header><h4>{{ group.type }}</h4></header><dl class="ccdetail-rows"><div><dt>조치 내용</dt><dd><b>{{ formatCapaActionText(action.content) }}</b></dd></div><div><dt>적용 범위</dt><dd>{{ action.scope }}</dd></div><div><dt>{{ record.real ? '연계 원인 / 위험' : '도출 이유' }}</dt><dd>{{ action.reason }}</dd></div></dl></article></div><p v-if="!actionGroups.length" class="ccdetail-empty">연결된 조치 자료 없음</p></section>
      <section class="ccdetail-section ccdetail-similar"><header><h3>유사 사례</h3><SimilarPick v-if="similar?.cases.length" :cases="similar.cases" :selected="chosen" @select="change('capaSimilar', $event == null ? undefined : String($event))" /></header><QaCapaSimilar v-if="similar && chosen != null" :data="similar" :selected="chosen" :batch="record.identity.batch" :collapsed="route.query.capaSimilarShut === '1'" @collapse="change('capaSimilarShut', $event ? '1' : undefined)" /><p v-else class="ccdetail-empty">{{ similar?.cases.length ? `유사 사례를 고르면 Batch ${record.identity.batch}과 나란히 견줍니다` : record.plan?.similarMissing ? '유사 사례 응답 필드가 제공되지 않았습니다.' : '연결된 유사 사례 자료가 없습니다.' }}</p></section>
      <section class="ccdetail-section"><h3>문서 근거</h3><article v-for="doc in evidence.items" :key="doc.key" class="ccdetail-box rca-analysis-card"><button class="ccdetail-trigger ccdetail-doc-trigger" type="button" :aria-expanded="evidence.expanded.includes(doc.key)" @click="toggleEvidence(doc.key)"><img :src="documentChevron" alt="" :class="{ 'ccdetail-doc-open': evidence.expanded.includes(doc.key) }" /><b>{{ doc.label }}</b></button><div v-if="evidence.expanded.includes(doc.key)" class="ccdetail-document"><dl class="ccdetail-rows"><div><dt>검색 문서</dt><dd>{{ doc.title }}</dd></div><div class="ccdetail-location-row"><dt>문서 위치</dt><dd class="ccdetail-location"><span>{{ doc.location ?? '기록 없음' }}</span></dd></div><div class="ccdetail-excerpt-row"><dt>원문 발췌</dt><dd class="ccdetail-excerpt"><span>{{ doc.quote ?? '발췌 기록이 없습니다.' }}</span><button v-if="!doc.excerptOnly" class="btn ccdetail-link" type="button" @click.stop="openEvidence(doc.key)">원문 보기</button></dd></div></dl></div></article><p v-if="!evidence.items.length" class="ccdetail-empty">{{ record.plan?.evidenceMissing ? '문서 근거 응답 필드가 제공되지 않았습니다.' : '연결된 문서 근거 자료가 없습니다.' }}</p></section>
    </template>
    <p v-else class="ccdetail-empty">선택한 원인의 자료가 없습니다. 원인을 다시 선택해 주세요.</p>
    <section v-if="record.plan?.unlinkedDocuments?.length" class="ccdetail-section"><h3>연결 원인이 확인되지 않은 문서 근거</h3><article v-for="doc in record.plan.unlinkedDocuments" :key="doc.id" class="ccdetail-box"><p>{{ doc.title }}</p><p>{{ doc.location ?? '기록 없음' }}</p><p>{{ doc.quote ?? '발췌 기록이 없습니다.' }}</p></article></section>
    <QaCapaPreview v-if="!record.real && (route.query.capaPreview === 'rca' || preview)" :report="route.query.capaPreview === 'rca' ? rcaReport : undefined" :document="preview" :approved-rca="record.source.review.status === QA_REVIEW.APPROVED" @close="change('capaPreview', undefined)" />
  </div>
</template>

<style scoped>
.ccdetail, .ccdetail-section { display: grid; gap: var(--space-12); min-width: 0; }
.ccdetail { gap: calc(var(--space-24) + var(--space-4)); }
.ccdetail h3 { margin: 0; font-size: var(--font-16); font-weight: 600; line-height: 24px; color: var(--text-primary); }
.ccdetail header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-12); flex-wrap: wrap; }
.ccdetail-box { padding: 0; overflow: hidden; min-width: 0; }
/* 여기 나오는 원인은 모두 확정된(채택된) 근본원인이라 옅은 파란 바탕과 테두리로 강조한다. 지금 눌러서 보는 원인은 바깥 고리만 두른다 */
.ccdetail-root-row { display: flex; align-items: stretch; border: 1px solid var(--action-primary); border-radius: var(--radius-12); background: var(--action-primary-tint); }
/* 상자가 넘치는 것을 자르므로 고리는 안쪽에 그린다 */
.ccdetail-root-row:hover { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--action-primary) 40%, transparent); }
.ccdetail-root-row.ccdetail-selected { box-shadow: inset 0 0 0 2px var(--action-primary); }
.ccdetail-select { display: flex; gap: var(--space-12); align-items: center; flex: 1; min-width: 0; min-height: 80px; padding: var(--space-12) var(--space-20) var(--space-12) 14px; border: 0; border-radius: var(--radius-12); background: none; text-align: left; color: var(--text-primary); font: inherit; }
.ccdetail-select b { font-size: var(--font-16); font-weight: 700; line-height: 24px; overflow-wrap: anywhere; }
.ccdetail-expand { display: grid; place-items: center; flex: none; width: var(--btn-h-xl); border: 0; border-left: 1px solid var(--border-line); border-radius: var(--radius-12); background: none; }
.ccdetail-description { margin: 0; padding: var(--space-16) 18px; font-size: var(--font-13); line-height: 18px; color: var(--text-secondary); }
.ccdetail-trigger { display: flex; gap: var(--space-12); align-items: center; width: 100%; min-height: 64px; padding: var(--space-16) var(--space-20); border: 0; background: none; text-align: left; color: var(--text-primary); font: inherit; font-size: var(--font-14); }
.ccdetail-trigger b { flex: 1; font-size: var(--font-16); font-weight: 600; }
.ccdetail-trigger img { flex: none; display: block; }
.ccdetail-open { transform: rotate(180deg); }
.ccdetail-doc-trigger { min-height: 46px; padding-block: var(--space-12); }
.ccdetail-doc-trigger b { font-size: var(--font-14); }
.ccdetail-doc-open { transform: rotate(90deg); }
.ccdetail-rows { margin: 0; padding: 0 18px var(--space-16); font-size: var(--font-16); line-height: 1.5; }
.ccdetail-rows > div { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: var(--space-16); padding: var(--space-8) 0; border-top: 1px solid var(--border-line); }
.ccdetail-rows dt { color: var(--text-secondary); }
.ccdetail-rows dd { margin: 0; color: var(--text-primary); overflow-wrap: anywhere; white-space: pre-line; }
.ccdetail-rows b { font-weight: 500; }
.ccdetail-action header { justify-content: flex-start; padding: var(--space-16) 18px; border-bottom: 1px solid var(--border-line); }
.ccdetail-action h4 { margin: 0; font-size: var(--font-16); font-weight: 600; line-height: 24px; }
.ccdetail-action .ccdetail-rows { padding: var(--space-16) 18px; }
.ccdetail-action .ccdetail-rows > div:first-child { border-top: 0; }
.ccdetail-empty { margin: 0; padding: var(--space-20); text-align: center; border: 1px dashed var(--border-line); border-radius: var(--radius-16); background: var(--surface-card); color: var(--text-tertiary); font-size: var(--font-14); }
.ccdetail-location-row { align-items: center; }
.ccdetail-location { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-8) var(--space-12); min-width: 0; }
.ccdetail-location span { flex: 1 1 auto; min-width: 0; max-width: 100%; }
.ccdetail-excerpt-row { align-items: start; }
.ccdetail-excerpt { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: var(--space-8) var(--space-12); min-width: 0; }
.ccdetail-excerpt span { min-width: 0; max-width: 100%; }
.ccdetail-excerpt .btn { justify-self: end; max-width: 100%; }
.ccdetail-link { height: var(--btn-h-sm); font-size: var(--font-14); color: var(--action-primary); border: 0; background: var(--action-neutral); border-radius: var(--radius-10); }
@media (max-width: 760px) { .ccdetail-rows > div { grid-template-columns: 1fr; gap: var(--space-4); } }
</style>
