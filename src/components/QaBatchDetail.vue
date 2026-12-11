<script setup>
import { computed, watch } from 'vue'
import { api, useLoad } from '../api'
import { auth } from '../auth'
import { role } from '../role'
import { qaBatchDetailMode } from '../qaBatchDetail'
import QaBatchTimeline from './QaBatchTimeline.vue'
import Sk from './Sk.vue'
import LoadFail from './LoadFail.vue'

const props = defineProps({ batch: { type: Object, required: true }, code: String, request: Object, capa: { type: Object, required: true }, loading: Boolean, failed: Boolean, focusRequest: Number, recordState: Object })
const key = computed(() => JSON.stringify([props.code, props.batch.no, role.version, auth.version(), auth.status, auth.pending]))
const lookup = useLoad(async () => {
  const owner = key.value
  const incident = props.recordState ? null : await api.qaBatchIncident(props.code, props.batch.no)
  return { owner, incident }
})
watch(key, () => lookup.reload(), { flush: 'sync' })
const mode = computed(() => qaBatchDetailMode(props.recordState, props.request, { loading: props.loading || lookup.loading.value,
  error: props.failed || lookup.error.value, current: lookup.data.value?.owner === key.value, incident: lookup.data.value?.incident }))
</script>

<template>
  <Sk v-if="mode === 'loading'" h="360px" />
  <LoadFail v-else-if="mode === 'error'" :error="recordState?.error || recordState?.data?.workflowError || lookup.error.value" @retry="recordState ? recordState.reload() : lookup.reload()" />
  <slot v-else-if="mode === 'plain' || mode === 'missing'" />
  <QaBatchTimeline v-else v-bind="props"><slot /></QaBatchTimeline>
</template>
