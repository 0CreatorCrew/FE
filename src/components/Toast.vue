<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from '../toast'

// 좁은 화면이나 넓게 편 물어보기 창에서는 토스트와 물어보기가 같은 자리에 온다. 토스트가 차지한 높이를 알려 그 위로 비켜 서게 한다(Ask.vue, AskPanel.vue)
const box = ref(null)
let watcher = null
// 값은 물어보기 조각(.ask)에 적는다. 뿌리 요소에 적으면 토스트가 뜨고 질 때마다 문서 전체의 스타일을 다시 계산한다
// 단추와 보통 창은 토스트와 같이 아래에서 28 떨어져 있어 틈 8만 더하고, 넓게 편 창은 16 떨어져 있어 그 차이 12를 더 올린다
let written = 0
function lift(px) {
  const ask = document.querySelector('.ask')
  const next = px && ask ? Math.ceil(px) + 8 : 0
  if (next === written) return
  written = next
  ask?.style.setProperty('--toast-lift', `${next}px`)
  ask?.style.setProperty('--toast-lift-full', `${next ? next + 12 : 0}px`)
}
// 닫기 단추로 닫으면 초점이 갈 곳을 잃는다. 단추에 오기 전에 있던 자리를 적어 두었다가 돌려준다
const cameFrom = new Map()
function focusIn(id, event) {
  toast.hold(id, true)
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) cameFrom.set(id, event.relatedTarget)
}
// 저절로 닫힌 토스트의 기록은 여기서 지운다(남겨 두면 이미 사라진 요소를 붙잡고 있게 된다)
watch(() => toast.items.length, () => {
  for (const id of cameFrom.keys()) if (!toast.items.some((i) => i.id === id)) cameFrom.delete(id)
})
function closeByHand(id) {
  const back = cameFrom.get(id)
  cameFrom.delete(id)
  toast.close(id)
  if (back?.isConnected) back.focus()
}
onMounted(() => {
  if (typeof ResizeObserver !== 'function') return
  watcher = new ResizeObserver(([entry]) => lift(entry.contentRect.height))
  watcher.observe(box.value.$el)
})
onBeforeUnmount(() => {
  watcher?.disconnect()
  lift(0)
})
</script>

<template>
  <TransitionGroup ref="box" tag="div" name="toast" class="toasts" role="status" aria-live="polite">
    <div v-for="t in toast.items" :key="t.id" class="toast" :class="t.kind" @focusin="focusIn(t.id, $event)" @focusout="toast.hold(t.id, false)">
      <span v-if="t.kind === 'busy'" class="spin" aria-hidden="true"></span>
      <svg v-else-if="t.kind === 'ok'" width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#1f8a5f" /><path d="M5 9.3l2.7 2.7 5.3-5.8" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <svg v-else width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#d92d20" /><path d="M9 4.8v5.2M9 12.6v.4" stroke="#fff" stroke-width="1.9" stroke-linecap="round" /></svg>
      <span>{{ t.text }}</span>
      <button v-if="t.kind === 'fail'" type="button" aria-label="닫기" @click="closeByHand(t.id)">닫기</button>
    </div>
  </TransitionGroup>
</template>

<style scoped>
.toasts { position: fixed; left: var(--space-16); right: var(--space-16); bottom: 28px; display: grid; gap: 8px; justify-items: center; z-index: 30; pointer-events: none; }
.toast { pointer-events: auto; display: inline-flex; align-items: center; gap: 10px; min-height: 44px; max-width: 100%; padding: var(--space-8) 18px; border-radius: 22px; background: var(--dark); color: #fff; font-size: 15px; font-weight: 500; box-shadow: 0 10px 28px rgba(15, 21, 36, 0.28); }
.toast svg, .toast .spin, .toast button { flex: none; }
/* 기본 초점 테두리는 토스트 바탕과 같은 색이라 보이지 않는다 */
.toast button:focus-visible { outline-color: #fff; }
.toast.fail { box-shadow: 0 10px 28px rgba(217, 45, 32, 0.3); }
.toast .spin { width: 16px; height: 16px; border-color: rgba(255, 255, 255, 0.3); border-top-color: #fff; }
.toast button { margin-left: 6px; border: 0; background: color-mix(in srgb, var(--text-primary) 32%, transparent); color: #fff; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 14px; }
.toast-enter-active, .toast-leave-active { transition: opacity 0.24s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
.toast-enter-from { opacity: 0; transform: translateY(14px) scale(0.96); }
.toast-leave-to { opacity: 0; transform: translateY(8px); }
@media (prefers-reduced-motion: reduce) { .toast-enter-active, .toast-leave-active { transition: opacity 0.2s; } .toast-enter-from, .toast-leave-to { transform: none; } }
</style>
