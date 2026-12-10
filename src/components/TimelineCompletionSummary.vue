<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { auth } from '../auth'
import { api } from '../api'
import { useCapaQueryLoad } from '../useCapaQuery'
import { timelineCompletionIdentity, timelineCompletionTarget, timelineCompletionData } from '../timelineCompletion'
import ReportReadOnlyTable from './ReportReadOnlyTable.vue'
import LoadFail from './LoadFail.vue'
import Sk from './Sk.vue'
const props = defineProps({ card: Object })
const route = useRoute()
const identity = computed(() => timelineCompletionIdentity(props.card, auth.user))
const load = useCapaQueryLoad(identity, async signal => timelineCompletionData(await api.completionReport(identity.value.incidentId, { signal }), identity.value))
const target = computed(() => timelineCompletionTarget(identity.value, auth.user, route))
const rows = computed(() => {
  const data = load.data.value, review = data?.sections.qa_review
  return data ? [['문서번호', data.completion_no], ['상태', data.status_label ?? data.status], ['최종 처분', review.final_disposition ?? '기록 없음'], ['품질 검토 의견', review.qa_review_comment ?? '기록 없음']] : []
})
</script>
<template>
  <section class="tcompletion" aria-label="완료보고서 조회">
    <header><h3>완료보고서</h3><RouterLink v-if="target" class="btn" :to="target">완료 보고서 보기</RouterLink></header>
    <Sk v-if="load.loading.value" h="140px" />
    <LoadFail v-else-if="load.error.value" :error="load.error.value" @retry="load.reload" />
    <ReportReadOnlyTable v-else-if="load.data.value" :columns="['항목', '내용']" :rows="rows" :show-review="false" />
    <p v-else>발급된 완료보고서가 없습니다.</p>
  </section>
</template>
<style scoped>
.tcompletion { min-width: 0; display: grid; gap: var(--space-16); }
.tcompletion header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-12); }
.tcompletion h3, .tcompletion p { margin: 0; }
.tcompletion p { color: var(--text-secondary); }
</style>
