<script setup>
import { QA_REVIEW } from '../reviews'
import { useTextareaFit } from '../useTextareaFit'
const { vFit, fit } = useTextareaFit()
defineProps({ state: { type: Object, required: true }, readOnly: Boolean })
defineEmits(['edit', 'request-changes'])
</script>

<template>
  <section class="qreview" aria-labelledby="qa-review-label">
    <label id="qa-review-label" for="qa-review-comment">품질 담당자 검토 의견</label>
    <small v-if="!readOnly" id="qa-review-hint">보완 요청 시 사유 필수</small>
    <textarea id="qa-review-comment" v-fit :value="state.comment" :readonly="readOnly || state.status !== QA_REVIEW.PENDING" :disabled="state.processing" :aria-invalid="!!state.error" :aria-describedby="readOnly ? undefined : state.error ? 'qa-review-hint qa-review-error' : 'qa-review-hint'" placeholder="검토 의견을 입력해 주세요." rows="1" wrap="soft" @input="fit($event.target); $emit('edit', $event.target.value)"></textarea>
    <span v-if="!readOnly && (state.saving || (!state.error && state.comment))" class="qreview-saved" role="status">{{ state.saving ? '의견 저장 중' : '의견 저장됨' }}</span>
    <span v-if="state.error" id="qa-review-error" class="qreview-error" role="alert">{{ state.error }}</span>
    <slot />
    <button v-if="!readOnly" class="btn" type="button" :disabled="state.processing || state.saving || state.status !== QA_REVIEW.PENDING" @click="$emit('request-changes')">{{ state.processing ? '처리 중' : '보완 요청' }}</button>
  </section>
</template>

<style scoped>
.qreview { margin: var(--space-16) 0 0; padding: var(--space-12); display: grid; gap: var(--space-8); border: 1px solid var(--border-line); border-radius: var(--radius-12); background: var(--action-primary-tint); }
.qreview label { font-size: var(--font-13); font-weight: 700; line-height: normal; color: var(--text-primary); }
.qreview small { color: var(--text-sub-strong); font-size: var(--font-11); font-weight: 400; line-height: normal; }
.qreview-saved { color: var(--text-sub-strong); font-size: var(--font-12); line-height: 1.6; }
.qreview textarea { width: 100%; min-width: 0; max-width: 100%; min-height: 104px; overflow: hidden; resize: none; white-space: pre-wrap; overflow-wrap: anywhere; padding: var(--space-8); border: 1px solid var(--border-control); border-radius: var(--radius-8); background: var(--surface-card); color: var(--text-primary); font: inherit; line-height: 1.55; }
.qreview textarea::placeholder { font-size: var(--font-11); color: var(--text-secondary); }
.qreview textarea:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; }
.qreview textarea:read-only { background: var(--surface-sub); }
.qreview .btn { justify-self: end; }
.qreview-error { color: var(--status-danger-strong); font-size: var(--font-13); line-height: 1.6; }
</style>
