<script setup>
// 목록에 보여 줄 것이 없을 때의 화면. 가운데에 문서 그림, 한두 줄 안내, 다음에 할 일 단추를 둔다
defineProps({ title: { type: String, required: true }, text: { type: String, default: '' }, tag: { type: String, default: 'h2' }, compact: Boolean })
</script>

<template>
  <div class="empty" :class="{ 'empty-compact': compact }" role="status">
    <svg class="empty-icon" width="56" height="68" viewBox="0 0 56 68" aria-hidden="true"><path class="empty-page" d="M8 0h40a8 8 0 0 1 8 8v36L32 68H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z" /><path class="empty-fold" d="M56 44H40a8 8 0 0 0-8 8v16z" /></svg>
    <component :is="tag" class="empty-title">{{ title }}</component>
    <p v-if="text" class="empty-text">{{ text }}</p>
    <div v-if="$slots.default" class="empty-action"><slot /></div>
  </div>
</template>

<style scoped>
.empty { display: grid; justify-items: center; gap: var(--space-8); padding: calc(var(--space-24) * 3) var(--space-24); text-align: center; }
.empty-compact { padding-block: var(--space-24); }
.empty-icon { margin-bottom: var(--space-12); }
.empty-page { fill: var(--border-control); }
.empty-fold { fill: var(--text-secondary); }
.empty-title { margin: 0; font-size: var(--font-18); font-weight: 700; line-height: 1.5; color: var(--text-primary); word-break: keep-all; }
.empty-text { margin: 0; font-size: var(--font-15); line-height: 1.5; color: var(--text-sub-strong); word-break: keep-all; }
.empty-action { margin-top: var(--space-16); display: flex; gap: var(--space-8); }
/* 단추가 여럿이면 마지막 하나만 주 단추(파랑)이고 앞의 것은 회색이다 */
.empty-action :deep(.btn) { height: var(--btn-h-md); padding: 0 var(--space-20); border: 0; border-radius: var(--radius-10); background: var(--action-neutral); color: var(--text-primary); font-weight: 600; text-decoration: none; }
.empty-action :deep(.btn:last-child) { background: var(--action-primary); color: var(--text-on-accent); }
.empty-action :deep(.btn:last-child:hover) { background: var(--action-primary-pressed); }
.empty-action :deep(.btn:disabled) { opacity: 0.5; }
</style>
