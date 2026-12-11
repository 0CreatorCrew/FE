<script setup>
import { computed, nextTick, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { consumeProcessCapaFocus, PROCESS_CAPA_FOCUS_EVENT } from '../processCapaFocus'
import { useRoute } from 'vue-router'
import { auth } from '../auth'
import { api } from '../api'
import { useCapaQueryLoad } from '../useCapaQuery'
import { timelineCompletionIdentity, timelineCompletionTarget, timelineCompletionData } from '../timelineCompletion'
import LoadFail from './LoadFail.vue'
import Sk from './Sk.vue'
const props = defineProps({ card: Object })
const route = useRoute()
const title = ref(null)
async function focusCompletion() {
  await nextTick()
  if (auth.status !== 'ready' || auth.pending || auth.reloading || auth.recoverable) return
  consumeProcessCapaFocus(window.history, auth.user, { code: props.card?.code, batch: props.card?.no }, props.card?.incident?.incident_id, title.value, 'complete')
}
watch(() => [props.card, auth.user], focusCompletion, { flush: 'post' })
onMounted(() => { window.addEventListener(PROCESS_CAPA_FOCUS_EVENT, focusCompletion); focusCompletion() })
onBeforeUnmount(() => window.removeEventListener(PROCESS_CAPA_FOCUS_EVENT, focusCompletion))
const identity = computed(() => timelineCompletionIdentity(props.card, auth.user))
const load = useCapaQueryLoad(identity, async signal => timelineCompletionData(await api.completionReport(identity.value.incidentId, { signal }), identity.value))
const target = computed(() => timelineCompletionTarget(identity.value, auth.user, route))
</script>
<template>
  <section class="tcompletion" aria-label="완료보고서 조회">
    <header><h3 ref="title" tabindex="-1">완료보고서</h3><RouterLink v-if="target" class="btn btn-lg" :to="target">완료 보고서 보기</RouterLink></header>
    <Sk v-if="load.loading.value" h="140px" />
    <LoadFail v-else-if="load.error.value" :error="load.error.value" @retry="load.reload" />
    <p v-else-if="!load.data.value">발급된 완료보고서가 없습니다.</p>
  </section>
</template>
<style scoped>
.tcompletion { min-width: 0; display: grid; gap: var(--space-16); }
.tcompletion header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-12); }
.tcompletion h3, .tcompletion p { margin: 0; }
.tcompletion p { color: var(--text-secondary); }
</style>
