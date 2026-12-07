<script setup>
// 화면을 그리다 터졌을 때 그 화면 자리에 보이는 안내. 메뉴는 그대로 살아 있다.
const reload = () => location.reload()
</script>

<template>
  <p class="viewcrash" role="alert">화면을 표시하지 못했습니다<button type="button" class="btn small" @click="reload">다시 불러오기</button></p>
</template>

<style scoped>
.viewcrash { margin: var(--space-24); display: flex; align-items: center; justify-content: center; gap: var(--space-16); min-height: 160px; padding: var(--space-24); border-radius: var(--radius-24); background: var(--surface-card); font-size: var(--font-15); color: var(--text-secondary); }
</style>
