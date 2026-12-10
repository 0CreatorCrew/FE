<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { liftFor, toast } from '../toast'

// 좁은 화면이나 넓게 편 물어보기 창에서는 토스트와 물어보기가 같은 자리에 온다. 토스트가 차지한 높이를 알려 그 위로 비켜 서게 한다(Ask.vue, AskPanel.vue)
const box = ref(null)
let watcher = null
let askWatcher = null
let textWatcher = null
let homeWatcher = null
let watched = null
// 토스트가 떠 있는 동안 물어보기 창을 열거나 넓게 펴면 다시 잰다.
// 물어보기는 로그인한 뒤에야 생기고 로그아웃하면 사라지므로, 토스트가 뜰 때마다 지금의 물어보기를 다시 찾아 붙인다
function watchAsk() {
  const ask = document.querySelector('.ask')
  if (ask === watched || typeof MutationObserver !== 'function') return
  askWatcher?.disconnect()
  watched = ask
  panel = null
  if (!ask) return
  // 물어보기 조각의 열림(class)과 창이 생기고 사라지는 것, 창의 넓게 펴기(class)와 크기(style)만 본다.
  // 안쪽 전체를 보면 입력 칸이 글자마다 높이를 바꿀 때마다 다시 재게 된다
  askWatcher = new MutationObserver(() => { watchPanel(); if (toast.items.length) measure() })
  askWatcher.observe(ask, { childList: true, attributes: true, attributeFilter: ['class'] })
  watchPanel()
}
let panel = null
function watchPanel() {
  const now = watched?.querySelector('.askp-panel') ?? null
  if (now === panel) return
  panel = now
  if (now) askWatcher.observe(now, { attributes: true, attributeFilter: ['class', 'style'] })
}
// 토스트가 없을 때는 화면 폭이 바뀌어도 재지 않는다
const onResize = () => toast.items.length && measure()
const measure = () => lift(box.value?.$el.getBoundingClientRect().height ?? 0)
// 값은 물어보기 조각(.ask)에 적는다. 뿌리 요소에 적으면 토스트가 뜨고 질 때마다 문서 전체의 스타일을 다시 계산한다
// 단추와 보통 창은 토스트와 같이 아래에서 28 떨어져 있어 틈 8만 더하고, 넓게 편 창은 16 떨어져 있어 그 차이 12를 더 올린다
// 가로로 겹치지 않으면(넓은 화면의 단추와 보통 창) 올리지 않는다
let written = 0
const span = (list) => { const boxes = list.map((el) => el.getBoundingClientRect()).filter((r) => r.width); return boxes.length ? { left: Math.min(...boxes.map((r) => r.left)), right: Math.max(...boxes.map((r) => r.right)) } : null }
function lift(px) {
  const ask = document.querySelector('.ask')
  const next = px && ask ? liftFor(px, span([...box.value.$el.children]), span([...ask.querySelectorAll('.askp-panel, .ask-launch')])) : 0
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
  watchAsk()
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
  // 토스트의 글이 바뀌면 높이는 그대로인 채 폭만 넓어질 수 있다. 그때도 다시 잰다
  textWatcher = new MutationObserver(measure)
  textWatcher.observe(box.value.$el, { childList: true, subtree: true, characterData: true })
  watchAsk()
  // 토스트가 떠 있는 동안 로그인해 물어보기가 새로 생기는 경우. 토스트와 물어보기는 같은 틀의 바로 아래에 나란히 있다
  const home = box.value.$el.parentElement
  if (home) { homeWatcher = new MutationObserver(() => { watchAsk(); if (toast.items.length) measure() }); homeWatcher.observe(home, { childList: true }) }
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  watcher?.disconnect()
  textWatcher?.disconnect()
  homeWatcher?.disconnect()
  askWatcher?.disconnect()
  window.removeEventListener('resize', onResize)
  lift(0)
})
</script>

<template>
  <TransitionGroup ref="box" tag="div" name="toast" class="toasts" role="status" aria-live="polite" @after-enter="measure">
    <div v-for="t in toast.items" :key="t.id" class="toast" :class="t.kind" @focusin="focusIn(t.id, $event)" @focusout="toast.hold(t.id, false)">
      <span v-if="t.kind === 'busy'" class="spin" aria-hidden="true"></span>
      <svg v-else-if="t.kind === 'ok'" width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="var(--status-ok)" /><path d="M5 9.3l2.7 2.7 5.3-5.8" stroke="var(--text-on-accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <svg v-else width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="var(--status-danger)" /><path d="M9 4.8v5.2M9 12.6v.4" stroke="var(--text-on-accent)" stroke-width="1.9" stroke-linecap="round" /></svg>
      <span>{{ t.text }}</span>
      <button v-if="t.kind === 'fail'" type="button" aria-label="닫기" @click="closeByHand(t.id)">닫기</button>
    </div>
  </TransitionGroup>
</template>

<style scoped>
.toasts { position: fixed; left: var(--space-16); right: var(--space-16); bottom: 28px; display: grid; gap: var(--space-8); justify-items: center; z-index: 30; pointer-events: none; }
.toast { pointer-events: auto; display: inline-flex; align-items: center; gap: var(--space-12); min-height: 44px; max-width: 100%; padding: var(--space-8) var(--space-20); border-radius: var(--radius-24); background: var(--text-primary); color: var(--text-on-accent); font-size: var(--font-15); font-weight: 500; box-shadow: 0 10px 28px color-mix(in srgb, var(--text-primary) 28%, transparent); }
.toast svg, .toast .spin, .toast button { flex: none; }
/* 바탕은 가장 진한 글자 색이다(흰 글자 대비 16 이상). 기본 초점 테두리는 어두운 바탕에서 약해 흰색으로 그린다 */
.toast button:focus-visible { outline-color: var(--text-on-accent); }
.toast .spin { width: 16px; height: 16px; border-color: color-mix(in srgb, var(--text-on-accent) 30%, transparent); border-top-color: var(--text-on-accent); }
.toast button { margin-left: var(--space-4); border: 0; background: color-mix(in srgb, var(--text-on-accent) 18%, transparent); color: var(--text-on-accent); height: 26px; padding: 0 var(--space-12); border-radius: var(--radius-14); font-size: var(--font-14); }
.toast-enter-active, .toast-leave-active { transition: opacity 0.24s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
.toast-enter-from { opacity: 0; transform: translateY(14px) scale(0.96); }
.toast-leave-to { opacity: 0; transform: translateY(8px); }
@media (prefers-reduced-motion: reduce) { .toast-enter-active, .toast-leave-active { transition: opacity 0.2s; } .toast-enter-from, .toast-leave-to { transform: none; } }
</style>
