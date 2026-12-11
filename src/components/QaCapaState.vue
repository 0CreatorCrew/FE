<script setup>
import { CAPA_STATE } from '../qaCapa'
import QaCapaProgress from './QaCapaProgress.vue'
import EmptyState from './EmptyState.vue'
import Sk from './Sk.vue'
defineProps({ state: { type: Object, required: true }, approved: Boolean, selected: String, showProgress: { type: Boolean, default: true } })
defineEmits(['retry', 'reload', 'select'])
</script>

<template>
  <div class="ccstate">
    <p v-if="state.unavailableReason">{{ state.unavailableReason }}</p>
    <p v-else-if="!approved">RCA 승인 이후의 시정조치와 예방조치 단계입니다.</p>
    <template v-else>
      <div v-if="state.error" class="ccstate-error" role="alert"><p>{{ state.error }}</p><button class="btn small" type="button" :disabled="state.loading || state.processing" @click="$emit('reload')">다시 불러오기</button></div>
      <Sk v-if="state.loading && !state.record" h="140px" />
      <EmptyState v-else-if="!state.record && !state.error" compact tag="p" title="CAPA 분석 기록이 없습니다" text="RCA 승인 결과는 보존되어 있습니다."><button class="btn" type="button" :disabled="state.processing" @click="$emit('retry')">분석 요청 재시도</button></EmptyState>
      <div v-else-if="state.record?.status === CAPA_STATE.FAILED" role="alert"><p>{{ state.record.operation === 'reanalyze' ? 'CAPA 재분석 요청에 실패했습니다.' : 'RCA 승인은 완료됐으나 CAPA 시작에 실패했습니다.' }}</p><p>{{ state.record.error }}</p><button class="btn small" type="button" :disabled="state.processing" @click="$emit('retry')">실패한 분석 요청 재시도</button></div>
      <EmptyState v-else-if="state.record?.status === CAPA_STATE.EMPTY" compact tag="p" title="CAPA 계획 자료가 없습니다" text="해당 승인 RCA에 연결된 CAPA 계획 자료가 없습니다."><button class="btn" type="button" :disabled="state.loading" @click="$emit('reload')">다시 불러오기</button><button class="btn" type="button" :disabled="state.processing || state.loading" @click="$emit('retry')">분석 요청 재시도</button></EmptyState>
      <template v-else-if="state.record">
        <QaCapaProgress v-if="showProgress && [CAPA_STATE.STARTING, CAPA_STATE.RUNNING].includes(state.record.status)" :record="state.record" :selected="selected" @select="$emit('select', $event)" />
      </template>
    </template>
  </div>
</template>

<style scoped>
.ccstate { color: var(--text-sub-strong); font-size: var(--font-14); }
.ccstate p { margin: 0 0 var(--space-12); line-height: 1.6; }
.ccstate-error { color: var(--status-danger-strong); margin-bottom: var(--space-12); }
</style>
