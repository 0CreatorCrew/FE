<script setup>
// 불러오기가 실패했을 때 스켈레톤 자리에 보이는 한 줄과 다시 불러오기 단추
defineEmits(['retry'])
</script>

<template>
  <p class="loadfail" role="alert">불러오지 못했습니다<button type="button" class="btn small" @click="$emit('retry')">다시 불러오기</button></p>
</template>

<style scoped>
.loadfail { margin: 0; display: flex; align-items: center; justify-content: center; gap: var(--space-16); min-height: 160px; padding: var(--space-24); border-radius: var(--radius-24); background: var(--surface-card); font-size: var(--font-15); color: var(--text-secondary); }
</style>
