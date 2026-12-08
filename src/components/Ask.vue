<script setup>
// 물어보기. 오른쪽 아래 단추를 누르면 그 자리에 창이 열리고, 창을 접으면 단추가 돌아온다. 어느 화면에서나 보인다.
// 첫 묶음에는 이 단추만 넣고, 창 안쪽(AskPanel.vue)은 처음 열 때 받는다.
import { defineAsyncComponent, nextTick, ref } from 'vue'

const AskPanel = defineAsyncComponent(() => import('./AskPanel.vue'))
const open = ref(false)
const launch = ref(null)
// 접으면 초점을 단추로 돌려 준다. 단추는 다시 그려진 뒤에야 초점을 받는다
async function close() {
  open.value = false
  await nextTick()
  launch.value?.focus()
}
</script>

<template>
  <div class="ask" @keydown.esc="open && close()">
    <AskPanel v-if="open" id="ask-panel" @close="close" />
    <button v-show="!open" ref="launch" type="button" class="ask-launch" aria-haspopup="dialog" :aria-expanded="open" @click="open = true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z" /></svg>물어보기
    </button>
  </div>
</template>

<style scoped>
/* 종(8)보다 위, 알림 센터(20)와 알림 띠(30)와 알림 창(90)보다 아래 */
.ask { position: fixed; right: 28px; bottom: 28px; z-index: 15; display: grid; justify-items: end; pointer-events: none; }
.ask > * { pointer-events: auto; }
.ask-launch { display: inline-flex; align-items: center; gap: var(--space-8); height: 48px; padding: 0 var(--space-20) 0 var(--space-16); border-radius: var(--radius-14); border: 1px solid var(--border-line); background: var(--surface-card); color: var(--text-primary); font-size: var(--font-16); font-weight: 700; box-shadow: var(--float); }
.ask-launch:hover { background: var(--action-primary-tint); }
/* 폭이 좁으면 가운데 아래에 뜨는 토스트와 자리가 겹친다(긴 글의 토스트는 폭 780쯤까지 닿는다).
   토스트가 떠 있는 동안 단추와 창이 그 위로 비켜 선다(높이는 Toast.vue가 알려 주고, 창은 AskPanel.vue가 그만큼 줄인다) */
@media (max-width: 900px) { .ask { bottom: calc(28px + var(--toast-lift, 0px)); transition: bottom 0.2s ease; } }
@media (prefers-reduced-motion: reduce) { .ask { transition: none; } }
</style>
