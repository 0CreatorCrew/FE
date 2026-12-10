<script setup>
// 물어보기. 오른쪽 아래 단추를 누르면 그 자리에 창이 열리고, 창을 접으면 단추가 돌아온다. 어느 화면에서나 보인다.
// 첫 묶음에는 이 단추만 넣고, 창 안쪽(AskPanel.vue)은 처음 열 때 받는다.
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const AskPanel = defineAsyncComponent(() => import('./AskPanel.vue'))
// 단추의 노란 얼굴. 그림 파일(약 128 kB)은 첫 화면이 그려진 뒤 쉬는 틈에 받고, 받기 전이나 받지 못한 때에는 말풍선 그림을 둔다
const NoFace = { render: () => null }
const AgentBot = defineAsyncComponent(() => import('./AgentBot.vue').then((got) => { faceReady.value = true; return got }).catch(() => NoFace))
const faceWanted = ref(false)
const faceReady = ref(false)
// 마우스를 올렸을 때와 자판으로 초점이 왔을 때 웃는다. 둘은 따로 센다(하나가 끝나도 다른 하나가 남아 있으면 계속 웃는다).
// 창을 마우스로 닫아 프로그램이 돌려준 초점은 테두리도 없으므로 웃지 않는다
const over = ref(false), keyed = ref(false)
const happy = computed(() => over.value || keyed.value)
// 자판 초점으로 웃는 것은 잠깐만 한다. 초점이 단추에 오래 남아도(창을 닫고 돌아온 때처럼) 얼굴이 쉬지 않고 뛰지 않게 한다
let keyTimer = 0
const onKeyFocus = (event) => { clearTimeout(keyTimer); keyed.value = event.target.matches(':focus-visible'); if (keyed.value) keyTimer = setTimeout(() => { keyed.value = false }, 2400) }
const onKeyBlur = () => { clearTimeout(keyTimer); keyed.value = false }
onBeforeUnmount(() => clearTimeout(keyTimer))
// 화면이 자료를 기다리는 동안은 주 스레드가 비어 있어 쉬는 틈이 바로 온다. 화면 조각과 첫 자료 요청이 먼저 나가도록 1.2초를 기다린 뒤 쉬는 틈을 찾는다
let wait = 0, idle = 0
onMounted(() => {
  const want = () => { faceWanted.value = true }
  wait = window.setTimeout(() => { if (window.requestIdleCallback) idle = window.requestIdleCallback(want, { timeout: 2000 }); else want() }, 1200)
})
onBeforeUnmount(() => { window.clearTimeout(wait); window.cancelIdleCallback?.(idle) })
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
  <div class="ask" :class="{ open }" @keydown.esc="open && close()">
    <AskPanel v-if="open" id="ask-panel" @close="close" />
    <button v-show="!open" ref="launch" type="button" class="ask-launch" aria-haspopup="dialog" :aria-expanded="open" @click="open = true; over = false; keyed = false" @pointerenter="over = true" @pointerleave="over = false" @focus="onKeyFocus" @blur="onKeyBlur">
      <span class="ask-face" aria-hidden="true">
        <svg v-if="!faceReady" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z" /></svg>
        <AgentBot v-if="faceWanted" v-show="faceReady" :size="28" :happy="happy" calm />
      </span>물어보기
    </button>
  </div>
</template>

<style scoped>
/* 종(8)보다 위, 알림 센터(20)와 알림 띠(30)와 알림 창(90)보다 아래 */
.ask { position: fixed; right: 28px; bottom: 28px; z-index: 15; display: grid; justify-items: end; pointer-events: none; }
.ask > * { pointer-events: auto; }
.ask-launch { display: inline-flex; align-items: center; gap: var(--space-8); height: 48px; padding: 0 var(--space-20) 0 var(--space-16); border-radius: var(--radius-14); border: 1px solid var(--border-line); background: var(--surface-card); color: var(--text-primary); font-size: var(--font-16); font-weight: 700; box-shadow: var(--float); }
.ask-launch:hover { background: var(--action-primary-tint); }
/* 얼굴은 뛸 때 단추 위로 나간다. 자리는 말풍선 그림과 같은 28로 잡아 받기 전과 뒤에 단추 폭이 같다 */
.ask-face { display: inline-grid; place-items: center; width: 28px; height: 28px; flex: none; }
/* 가운데 아래에 뜨는 토스트와 자리가 겹치면 토스트가 떠 있는 동안 그 위로 비켜 선다(높이는 Toast.vue가 알려 주고, 창은 AskPanel.vue가 그만큼 줄인다).
   창은 넓어서 폭 1300쯤까지 토스트에 닿으므로 열려 있으면 언제나, 단추는 폭 900 이하에서만 비킨다 */
.ask { transition: bottom 0.2s ease; }
.ask.open { bottom: calc(28px + var(--toast-lift, 0px)); }
@media (max-width: 900px) { .ask { bottom: calc(28px + var(--toast-lift, 0px)); } }
@media (prefers-reduced-motion: reduce) { .ask { transition: none; } }
</style>
