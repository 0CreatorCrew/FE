<script setup>
// 물어보기. 오른쪽 아래 단추로 창을 열고 닫는다. 어느 화면에서나 보인다.
// 첫 묶음에는 이 단추만 넣고, 창 안쪽(AskPanel.vue)은 처음 열 때 받는다.
import { defineAsyncComponent, ref } from 'vue'

const AskPanel = defineAsyncComponent(() => import('./AskPanel.vue'))
const open = ref(false)
const launch = ref(null)
// 닫으면 초점을 단추로 돌려 준다
function close() {
  open.value = false
  launch.value?.focus()
}
</script>

<template>
  <div class="ask" @keydown.esc="open && close()">
    <AskPanel v-if="open" id="ask-panel" @close="close" />
    <button ref="launch" type="button" class="ask-launch" :aria-expanded="open" aria-controls="ask-panel" @click="open = !open">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z" /></svg>물어보기
    </button>
  </div>
</template>

<style scoped>
/* 종(8)보다 위, 알림 센터(20)와 알림 띠(30)와 알림 창(90)보다 아래 */
.ask { position: fixed; right: 28px; bottom: 28px; z-index: 15; display: grid; justify-items: end; gap: 12px; pointer-events: none; }
.ask > * { pointer-events: auto; }
.ask-launch { display: inline-flex; align-items: center; gap: 10px; height: 56px; padding: 0 20px 0 16px; border-radius: 16px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font-size: 16px; font-weight: 700; box-shadow: var(--shadow); }
.ask-launch[aria-expanded='true'] { background: var(--primary-tint); }
</style>
