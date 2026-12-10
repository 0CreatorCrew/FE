<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { useCapaQueryLoad } from '../useCapaQuery'
import { matchCapaActions } from '../capaQueryData'
import { capaActionDocument } from '../capaQueryPresentation'
import QaCapaPreview from './QaCapaPreview.vue'
const props = defineProps({ result: { type: Object, required: true } })
defineEmits(['close'])
const route = useRoute(), router = useRouter()
const incident = computed(() => props.result.incident_id)
const actions = useCapaQueryLoad(incident, async signal => matchCapaActions(props.result, await api.capaActions(incident.value, { signal })))
const selected = computed(() => actions.data.value && route.query.capaAction ? [incident.value, route.query.capaAction, actions.data.value] : null)
const detail = useCapaQueryLoad(selected, signal => {
  if (!actions.data.value.items.some(item => item.action_id === route.query.capaAction)) throw new Error('이 사건의 조치 목록에 없는 조치입니다')
  return api.capaAction(incident.value, route.query.capaAction, { signal })
})
const document = computed(() => capaActionDocument(props.result, actions.data.value, detail.data.value, route.query.capaAction))
const loading = computed(() => actions.loading.value || (!!selected.value && detail.loading.value))
const error = computed(() => actions.error.value ?? detail.error.value)
function select({ id }) { router.replace({ query: { ...route.query, capaAction: id, capaDocSection: '2' } }) }
function retry() { if (actions.error.value) actions.reload(); else detail.reload() }
</script>

<template>
  <QaCapaPreview :document="document" :subtitle="document.subtitle" compact no-toc :query-section="actions.data.value ? 2 : 0" :query-loading="loading" :query-error="error" @retry="retry" @open-document="select" @close="$emit('close')" />
</template>
