<script setup>
// 화면을 그리다 터졌거나 새 화면 파일을 받지 못했을 때 그 화면 자리에 보이는 안내. 메뉴는 그대로 살아 있다.
import { onMounted, ref } from 'vue'
import { crash } from '../crash'
import { crashLine } from '../oops'
import OopsFace from './OopsFace.vue'

const again = ref(null)
const reload = () => location.reload()
// 본문이 통째로 바뀌어 초점이 사라지므로 단추로 옮겨 준다. 알림 창처럼 위에 뜬 창이 있으면 그 창의 초점을 뺏지 않는다
onMounted(() => {
  if (!document.querySelector('[aria-modal="true"]')) again.value?.focus()
})
</script>

<template>
  <div class="viewcrash" role="alert">
    <OopsFace :line="crashLine(crash.stale)" :face="64"><button ref="again" type="button" class="btn small" @click="reload">다시 불러오기</button></OopsFace>
  </div>
</template>

<style scoped>
.viewcrash { margin: var(--space-24); display: flex; align-items: center; justify-content: center; gap: var(--space-16); min-height: 160px; padding: var(--space-24); border-radius: var(--radius-24); background: var(--surface-card); font-size: var(--font-15); color: var(--text-secondary); }
</style>
