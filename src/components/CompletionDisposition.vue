<script setup>
import { useId } from 'vue'
import { COMPLETION_DISPOSITIONS } from '../completionWriteData'
defineProps({ modelValue: String, disabled: Boolean, invalid: Boolean, rowKey: String })
defineEmits(['update:modelValue'])
const group = useId()
</script>

<template>
  <fieldset class="completion-choice" :disabled="disabled" aria-label="최종 처분 상태" :aria-invalid="invalid || undefined">
    <label v-for="option in COMPLETION_DISPOSITIONS" :key="option"><input type="radio" :name="group" :value="option" :checked="modelValue === option" :data-row-key="rowKey" @change="$emit('update:modelValue', option)" /><span>{{ option }}</span></label>
  </fieldset>
</template>

<style scoped>
.completion-choice { display: flex; flex-wrap: wrap; gap: var(--space-20); margin: 0; padding: var(--space-8) 0; border: 0; }
.completion-choice label { display: inline-flex; align-items: center; gap: var(--space-8); cursor: pointer; }
.completion-choice input { appearance: none; position: relative; width: var(--space-16); height: var(--space-16); margin: 0; border: 1px solid var(--border-control); border-radius: 2px; background: var(--surface-card); }
.completion-choice input:checked { border-color: var(--action-primary); background: var(--action-primary); }
.completion-choice input:checked::after { content: ''; position: absolute; left: 4px; top: 1px; width: 5px; height: 9px; border: solid var(--text-on-accent); border-width: 0 2px 2px 0; transform: rotate(45deg); }
.completion-choice input:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; }
.completion-choice:disabled { opacity: 0.6; }
</style>
