<script setup>
import { computed } from 'vue'
import { EVALUATION_DECISION, EVALUATION_STATE } from '../qaCapaEvaluation'
import { useTextareaFit } from '../useTextareaFit'
const props = defineProps({ state: { type: Object, required: true }, saveDisabled: Boolean, showSave: Boolean })
defineEmits(['edit-opinion', 'edit-decision', 'regenerate', 'save'])
const { vFit, fit } = useTextareaFit()
const completed = computed(() => props.state.status === EVALUATION_STATE.COMPLETED)
const disabled = computed(() => completed.value || props.state.processing)
</script>

<template>
  <section class="card qceform" aria-labelledby="qceform-title">
    <header class="qceform-header"><div class="qceform-heading"><h2 id="qceform-title">QA 담당자 유효성 평가</h2><span v-if="completed" class="qceform-completed" role="status">평가 완료</span><span v-else class="status draft">AI 초안</span></div><div class="qceform-actions">
        <button class="btn qceform-regenerate" type="button" aria-label="AI 초안 다시 생성" title="AI 초안 다시 생성" :aria-busy="state.generating" :disabled="disabled || state.generating" @click="$emit('regenerate')"><span v-if="state.generating" class="spin" aria-hidden="true"></span><svg v-else width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5" /></svg></button>
        <button v-if="showSave" class="btn" type="button" :disabled="saveDisabled" @click="$emit('save')">{{ state.processing ? '저장 중' : '임시저장' }}</button>
      </div></header>
    <div class="qceform-body">
      <div class="qceform-inputs">
        <div class="qceform-row"><h3 id="qceform-summary-label">평가 근거 요약</h3><p class="qceform-summary" aria-labelledby="qceform-summary-label">{{ state.summary }}</p></div>
        <div class="qceform-row"><label for="qceform-opinion">평가 의견</label><textarea id="qceform-opinion" v-fit :value="state.opinion" :readonly="completed" :disabled="state.processing" :aria-invalid="!!state.error" :aria-describedby="state.error ? 'qceform-error' : undefined" rows="4" @input="fit($event.target); $emit('edit-opinion', $event.target.value)"></textarea></div>
        <div class="qceform-row"><span id="qceform-decision-label">종합 판정</span><fieldset class="qceform-decisions" :disabled="disabled" aria-labelledby="qceform-decision-label"><div class="qceform-options"><label v-for="option in EVALUATION_DECISION" :key="option.value"><input type="radio" name="qa-capa-evaluation-decision" :value="option.value" :checked="state.decision === option.value" @change="$emit('edit-decision', option.value)" /><span>{{ option.label }}</span></label></div></fieldset></div>
      </div>
    </div>
    <p v-if="state.error" id="qceform-error" class="qceform-error" role="alert">{{ state.error }}</p>
  </section>
</template>

<style scoped>
.qceform { padding: var(--space-20) var(--space-20) var(--space-16); border-radius: var(--radius-14); display: grid; gap: var(--space-20); }
.qceform > .qceform-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-12); padding: 0; }
.qceform-heading { min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-12); overflow-wrap: anywhere; }
.qceform > .qceform-header h2 { margin: 0; font-size: var(--font-17); line-height: 1.25; font-weight: 700; }
.qceform-actions { display: flex; flex: none; align-items: center; gap: var(--space-8); margin-left: auto; }
.qceform-actions .btn { height: var(--btn-h-md); }
.qceform-actions .qceform-regenerate { flex: none; width: var(--btn-h-md); padding: 0; border-color: transparent; background: var(--action-neutral); color: var(--action-primary-pressed); }
.qceform-header .qceform-regenerate:hover:not(:disabled) { background: var(--action-primary-tint); }
.qceform-header .qceform-regenerate:disabled { color: var(--text-secondary); }
.qceform-completed { color: var(--action-primary-pressed); font-size: var(--font-12); line-height: 1.5; }
.qceform-body { display: grid; gap: var(--space-20); align-items: start; }
.qceform-inputs { display: grid; gap: var(--space-12); min-width: 0; }
.qceform-row { display: grid; grid-template-columns: 104px minmax(0, 1fr); align-items: center; gap: var(--space-20); }
.qceform-row > label, .qceform-row h3, .qceform-row > span { margin: 0; font-size: var(--font-13); font-weight: 500; line-height: 1.5; }
.qceform-summary { min-height: 88px; margin: 0; padding: calc(var(--space-8) + var(--space-4) / 2) var(--space-12); border-radius: var(--radius-8); background: var(--surface-sub); font-size: var(--font-12); line-height: var(--space-20); white-space: pre-wrap; overflow-wrap: anywhere; }
.qceform textarea { display: block; width: 100%; min-width: 0; min-height: 104px; padding: calc(var(--space-8) + var(--space-4) / 2) var(--space-12); border: 1px solid color-mix(in srgb, var(--action-primary-tint) 80%, var(--border-control)); border-radius: var(--radius-14); background: var(--surface-sub); font: inherit; font-size: var(--font-12); line-height: var(--space-20); color: var(--text-primary); resize: none; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere; }
.qceform textarea:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; }
.qceform-decisions { min-width: 0; margin: 0; padding: 0; border: 0; }
.qceform-options { display: flex; flex-wrap: wrap; gap: var(--space-24); }
.qceform-options label { display: flex; align-items: center; gap: var(--space-8); font-size: var(--font-13); line-height: 1.5; }
.qceform-options input { margin: 0; accent-color: var(--action-primary); }
.qceform-error { margin: 0; color: var(--status-danger-strong); font-size: var(--font-13); line-height: 1.6; }
@media (max-width: 1100px) { .qceform-row { grid-template-columns: 84px minmax(0, 1fr); gap: var(--space-12); } }
@media (max-width: 760px) { .qceform-row { grid-template-columns: 1fr; gap: var(--space-8); } .qceform-heading { gap: var(--space-4); } }
</style>
