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
.ask-launch { display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 20px 0 16px; border-radius: 24px; border: 0; background: radial-gradient(120% 160% at 30% 0%, #fff 0%, #f1eefc 50%, #dcd6f3 100%); color: #3b3560; font-size: 16px; font-weight: 600; box-shadow: inset 0 2px 2px #fff, inset 0 -7px 12px rgba(150, 140, 210, 0.3), 0 12px 22px -10px rgba(90, 80, 160, 0.5), 0 2px 4px rgba(90, 80, 160, 0.12); transition: box-shadow 0.2s ease; }
.ask-launch:hover { box-shadow: inset 0 2px 2px #fff, inset 0 -7px 12px rgba(150, 140, 210, 0.3), 0 16px 26px -10px rgba(90, 80, 160, 0.6), 0 2px 4px rgba(90, 80, 160, 0.12); }
@media (prefers-reduced-motion: reduce) { .ask-launch { transition: none; } }
</style>
