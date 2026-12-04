<script setup>
// 물어보기. 오른쪽 아래 단추로 창을 열고 닫는다. 어느 화면에서나 보인다.
// 답은 api.ask()로 받는다. 받은 글은 글자로만 그리고, 출처가 없는 답은 보이지 않는다(AGENTS.md 8.4).
import { computed, defineAsyncComponent, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { chat } from '../chat'

// 얼굴(그리기 패키지 128 kB)은 첫 묶음에 넣지 않고 창을 처음 열 때 받는다
const AgentBot = defineAsyncComponent(() => import('./AgentBot.vue'))
const route = useRoute()
const router = useRouter()
const open = ref(false)
const busy = ref(false)
const text = ref('')
const input = ref(null)
const scroller = ref(null)
// 화면마다 먼저 보여 주는 질문
const STARTS = {
  monitoring: ['Batch 851이 왜 낮나요', 'Batch 850과 851 비교'],
  reports: ['내가 처리할 보고서', '하한 97.684가 뭔가요'],
  rca: ['지금 어디까지 했나요', '비슷한 배치가 있었나요'],
}
const NONE = '자료에서 답을 찾지 못했습니다'
const suggestions = computed(() => STARTS[route.meta.menu] ?? [])
const ready = computed(() => text.value.trim() !== '' && !busy.value)

// 받은 답에서 보일 것만 고른다. 출처가 없으면 글을 버리고, 이동 단추는 이 사이트에 있는 화면의 주소일 때만 만든다
function shown(a) {
  if (!a || a.no_answer || !a.sources?.length || !a.text) return { none: true, text: NONE }
  const to = a.link?.[1]
  const inside = typeof to === 'string' && to.startsWith('/') && !to.startsWith('//')
  const known = inside && router.resolve(to).matched.some((r) => !r.redirect)
  return { text: a.text, sources: a.sources.join(', '), link: known ? [a.link[0], to] : null }
}
async function toBottom() {
  await nextTick()
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
}
async function send(q = text.value) {
  q = q.trim()
  if (!q || busy.value) return
  const turn = chat.turn
  chat.log.push({ me: true, text: q })
  text.value = ''
  busy.value = true
  toBottom()
  let a
  try {
    a = shown(await api.ask(q))
  } catch {
    a = { none: true, text: '답을 받지 못했습니다. 다시 물어봐 주세요' }
  }
  busy.value = false
  if (turn !== chat.turn) return // 기다리는 동안 처음으로 되돌렸다
  chat.log.push(a)
  toBottom()
}
function key(e) {
  // 한글을 조합하는 중의 Enter는 보내지 않는다
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
  e.preventDefault()
  send()
}
async function toggle() {
  open.value = !open.value
  if (!open.value) return
  await toBottom()
  input.value?.focus()
}
function close(e) {
  open.value = false
  e.currentTarget.closest('.ask')?.querySelector('.ask-launch')?.focus()
}
</script>

<template>
  <div class="ask" @keydown.esc="open && close($event)">
    <section v-if="open" id="ask-panel" class="ask-panel" role="dialog" aria-label="물어보기">
      <header class="ask-head">
        <h2>물어보기</h2>
        <button type="button" class="ask-x" aria-label="닫기" @click="close"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg></button>
      </header>
      <div ref="scroller" class="ask-log" role="log" aria-label="나눈 말" tabindex="0">
        <div v-if="!chat.log.length" class="ask-hello">
          <span class="ask-face"><AgentBot :size="72" /></span>
          <p>배치 번호, 제품, 하한, 보고서를 물어볼 수 있습니다</p>
        </div>
        <template v-for="(m, i) in chat.log" :key="i">
          <p v-if="m.me" class="ask-me"><span class="ask-who">내 질문</span>{{ m.text }}</p>
          <div v-else class="ask-bot" :class="{ none: m.none }">
            <p><span class="ask-who">답</span>{{ m.text }}</p>
            <small v-if="m.sources">출처: {{ m.sources }}</small>
            <button v-if="m.link" type="button" class="ask-link" @click="router.push(m.link[1])">{{ m.link[0] }}</button>
          </div>
        </template>
        <p v-if="busy" class="ask-wait">자료를 살펴보는 중</p>
      </div>
      <div v-if="suggestions.length" class="ask-starts">
        <button v-for="s in suggestions" :key="s" type="button" :disabled="busy" @click="send(s)">{{ s }}</button>
      </div>
      <form class="ask-form" @submit.prevent="send()">
        <textarea ref="input" v-model="text" rows="2" placeholder="예: Batch 829 알려줘" aria-label="질문" @keydown="key"></textarea>
        <button type="submit" class="ask-send" :disabled="!ready">보내기</button>
      </form>
    </section>
    <button type="button" class="ask-launch" :aria-expanded="open" aria-controls="ask-panel" @click="toggle">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z" /></svg>물어보기
    </button>
  </div>
</template>

<style scoped>
/* 알림 창(90)보다 아래, 알림 띠(30)보다 위 */
.ask { position: fixed; right: 28px; bottom: 28px; z-index: 40; display: grid; justify-items: end; gap: 12px; pointer-events: none; }
.ask > * { pointer-events: auto; }
.ask-launch { display: inline-flex; align-items: center; gap: 10px; height: 56px; padding: 0 20px 0 16px; border-radius: 16px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font-size: 16px; font-weight: 700; box-shadow: var(--shadow); }
.ask-launch[aria-expanded='true'] { background: var(--primary-tint); }
.ask-face { display: grid; place-items: center; width: 72px; height: 72px; }

.ask-panel { display: grid; grid-template-rows: auto 1fr auto auto; width: min(400px, calc(100vw - 56px)); height: min(560px, calc(100vh - 140px)); border-radius: 20px; border: 1px solid var(--line); background: var(--card); box-shadow: 0 12px 40px rgba(20, 40, 30, 0.16); overflow: hidden; animation: ask-in 0.18s ease-out; }
@keyframes ask-in { from { opacity: 0; transform: translateY(8px); } }
.ask-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 20px; border-bottom: 1px solid var(--line); }
.ask-head h2 { margin: 0; font-size: 16px; font-weight: 700; }
.ask-x { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; border: 0; background: none; color: var(--ink); }
.ask-x:hover { background: var(--primary-tint); }

.ask-log { display: flex; flex-direction: column; gap: 10px; padding: 16px; overflow-y: auto; overscroll-behavior: contain; }
.ask-log:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.ask-hello { display: grid; justify-items: center; gap: 12px; margin: auto 0; text-align: center; color: var(--gray); font-size: 14px; }
.ask-hello p { margin: 0; }
.ask-who { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.ask-me, .ask-bot { position: relative; max-width: 88%; margin: 0; padding: 10px 14px; border-radius: 14px; font-size: 15px; line-height: 1.55; overflow-wrap: anywhere; }
.ask-me { align-self: flex-end; background: #1b64da; color: #fff; white-space: pre-wrap; }
.ask-bot { align-self: flex-start; display: grid; justify-items: start; gap: 8px; background: #f2f4f6; color: var(--ink); }
.ask-bot p { margin: 0; }
.ask-bot.none, .ask-bot small { color: #4e5968; }
.ask-bot small { font-size: 13px; }
.ask-link { height: 34px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); color: #1b64da; font-size: 14px; font-weight: 600; }
.ask-wait { margin: 0; color: var(--gray); font-size: 14px; }

.ask-starts { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 16px 10px; }
.ask-starts button { height: 34px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font-size: 14px; }
.ask-starts button:hover:not(:disabled), .ask-link:hover { background: var(--primary-tint); }
.ask-starts button:disabled { color: var(--gray); }

.ask-form { display: flex; align-items: flex-end; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid var(--line); }
.ask-form textarea { flex: 1; min-height: 56px; max-height: 120px; padding: 8px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font: inherit; font-size: 15px; line-height: 1.45; resize: none; }
.ask-form textarea::placeholder { color: var(--gray); }
.ask-form textarea:focus-visible { outline: 2px solid var(--primary); outline-offset: 1px; }
.ask-send { height: 40px; padding: 0 16px; border-radius: 12px; border: 0; background: #1b64da; color: #fff; font-size: 15px; font-weight: 700; }
.ask-send:disabled { background: #e5e8eb; color: #4e5968; }
@media (prefers-reduced-motion: reduce) { .ask-panel { animation: none; } }
</style>
