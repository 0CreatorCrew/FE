<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { QA_REVIEW } from '../reviews'
import { capaCauses, capaRcaReport, selectedCapaCause, expandedCapaCauses, selectCapaCauseQuery, toggleCapaCauseQuery, preservedCapaCause, capaActionGroups, capaEvidenceState, toggleCapaEvidenceQuery } from '../qaCapaView'
import RcaCauseBadge from './RcaCauseBadge.vue'
import QaCapaPreview from './QaCapaPreview.vue'
import SimilarPick from './SimilarPick.vue'
import QaCapaSimilar from './QaCapaSimilar.vue'
import CapaActionCard from './CapaActionCard.vue'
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
      <section class="ccdetail-section"><h3>CAPA 조치</h3><div v-for="group in actionGroups" :key="group.type" class="ccdetail-section" :aria-label="group.type + ' 조치'"><CapaActionCard v-for="action in group.actions" :key="action.key" :action="action" :kind="group.type" :real="record.real" /></div><p v-if="!actionGroups.length" class="ccdetail-empty">연결된 조치 자료 없음</p></section>
      <section class="ccdetail-section ccdetail-similar"><header><h3>유사 사례</h3><SimilarPick v-if="similar?.cases.length" :cases="similar.cases" :selected="chosen" @select="change('capaSimilar', $event == null ? undefined : String($event))" /></header><QaCapaSimilar v-if="similar && chosen != null" :data="similar" :cards="!record.real" :selected="chosen" :batch="record.identity.batch" :collapsed="route.query.capaSimilarShut === '1'" @collapse="change('capaSimilarShut', $event ? '1' : undefined)" /><p v-else class="ccdetail-empty">{{ similar?.cases.length ? `유사 사례를 고르면 Batch ${record.identity.batch}과 나란히 견줍니다` : record.plan?.similarMissing ? '유사 사례 응답 필드가 제공되지 않았습니다.' : '연결된 유사 사례 자료가 없습니다.' }}</p></section>
      <section class="ccdetail-section"><h3>문서 근거</h3><article v-for="doc in evidence.items" :key="doc.key" class="ccdetail-box rca-analysis-card"><button class="ccdetail-trigger ccdetail-doc-trigger" type="button" :aria-expanded="evidence.expanded.includes(doc.key)" @click="toggleEvidence(doc.key)"><img :src="documentChevron" alt="" :class="{ 'ccdetail-doc-open': evidence.expanded.includes(doc.key) }" /><b>{{ doc.label }}</b></button><div v-if="evidence.expanded.includes(doc.key)" class="ccdetail-document"><dl class="ccdetail-rows"><div><dt>검색 문서</dt><dd>{{ doc.title }}</dd></div><div class="ccdetail-location-row"><dt>문서 위치</dt><dd class="ccdetail-location"><span>{{ doc.location ?? '기록 없음' }}</span></dd></div><div class="ccdetail-excerpt-row"><dt>원문 발췌</dt><dd class="ccdetail-excerpt"><span>{{ doc.quote ?? '발췌 기록이 없습니다.' }}</span></dd></div></dl></div></article><p v-if="!evidence.items.length" class="ccdetail-empty">{{ record.plan?.evidenceMissing ? '문서 근거 응답 필드가 제공되지 않았습니다.' : '연결된 문서 근거 자료가 없습니다.' }}</p></section>

    </template>
    <p v-else class="ccdetail-empty">선택한 원인의 자료가 없습니다. 원인을 다시 선택해 주세요.</p>
    <section v-if="record.plan?.unlinkedDocuments?.length" class="ccdetail-section"><h3>연결 원인이 확인되지 않은 문서 근거</h3><article v-for="doc in record.plan.unlinkedDocuments" :key="doc.id" class="ccdetail-box"><p>{{ doc.title }}</p><p>{{ doc.location ?? '기록 없음' }}</p><p>{{ doc.quote ?? '발췌 기록이 없습니다.' }}</p></article></section>
    <QaCapaPreview v-if="!record.real && (route.query.capaPreview === 'rca' || preview)" :report="route.query.capaPreview === 'rca' ? rcaReport : undefined" :document="preview" :approved-rca="record.source.review.status === QA_REVIEW.APPROVED" @close="change('capaPreview', undefined)" />
  </div>
</template>

<style scoped src="../styles/qaCapaDetail.css"></style>
