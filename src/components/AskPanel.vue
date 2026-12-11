<script setup>
// 물어보기 창의 안쪽: 대화와 기록 탭, 나눈 말, 먼저 보여 주는 질문, 질문 칸. Ask.vue가 처음 열 때 받는다.
// 답은 api.ask()로 받는다. 받은 글은 글자로만 그리고, 출처가 없는 답은 보이지 않는다(AGENTS.md 8.4).
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { LOST, chat } from '../chat'
import { CHAT_BUSY, REAL_CHAT, chatApi, chatSources } from '../chatApi'
import { clock } from '../clock'
import AssetIcon from './AssetIcon.vue'
import { dragged, fitSize, nudged, shown, realScreen } from '../askView'

// 얼굴(그리기 패키지 128 kB)은 나눈 말이 없는 창에서만 받는다
const AgentBot = defineAsyncComponent(() => import('./AgentBot.vue'))
const route = useRoute()
const router = useRouter()
const emit = defineEmits(['close'])
const text = ref('')
const input = ref(null)
const scroller = ref(null)
const hist = ref(null)
const panel = ref(null)
const tabs = ref(null)
const tab = ref('chat') // chat 대화, history 기록
const full = ref(false) // 화면 가득
// 답은 순번이 아니라 말 자체로 기억한다. 오래된 문답이 잘려 순번이 당겨져도 다른 답으로 옮겨 가지 않는다
const opened = ref([]) // 살펴본 과정을 펼친 답
const copied = ref(null) // 방금 복사한 답 { m, ok }
const notice = ref('') // 화면 읽기 프로그램에 알리는 한 줄
// 글자가 바뀌어야 읽힌다. 같은 말을 잇달아 알릴 수 있게 먼저 비우고, 읽힌 뒤에는 지운다
let noticeTimer = 0
async function tell(line) {
  clearTimeout(noticeTimer)
  notice.value = ''
  await nextTick()
  notice.value = line
  noticeTimer = setTimeout(() => (notice.value = ''), 2000)
}
// 화면마다 먼저 보여 주는 질문
// q는 보내는 질문, sub는 그 위의 한 줄, icon은 AssetIcon.vue의 그림 이름
const STARTS = {
  monitoring: [{ q: 'Batch 851이 왜 낮나요', sub: '하한 97.684 아래로 내려간', icon: 'alert' }, { q: 'Batch 850과 851 비교', sub: '같은 연속 생산의 앞뒤 배치', icon: 'compare' }],
  reports: [{ q: '내가 처리할 보고서', sub: '지금 내 차례인 문서', icon: 'document' }, { q: '하한 97.684가 뭔가요', sub: '수율 일탈을 가르는 기준', icon: 'chart' }],
  rca: [{ q: '지금 어디까지 했나요', sub: '원인 분석의 진행 단계', icon: 'search' }, { q: '비슷한 배치가 있었나요', sub: '지난 기록에서 찾기', icon: 'trend' }],
}
// 실제 연결에서는 하한이 서버 값이라 질문에 숫자를 박아 두지 않는다
if (REAL_CHAT) {
  STARTS.monitoring[0].sub = '하한 아래로 내려간'
  STARTS.reports[1].q = '하한이 뭔가요'
}
// 질문은 500자까지. 서버가 붙은 뒤에도 요청 크기를 막아 준다
const MAX = 500
const SIZE_KEY = 'yield-rca-chat-size'
const suggestions = computed(() => STARTS[route.meta.menu] ?? [])
const waiting = computed(() => chat.busy != null)
const ready = computed(() => text.value.trim() !== '' && !waiting.value)
const known = (to) => realScreen(router.resolve(to).matched)
const view = () => ({ w: window.innerWidth, h: window.innerHeight })

// 창의 크기는 이 탭이 열려 있는 동안 남는다
function savedSize() {
  try {
    return JSON.parse(sessionStorage.getItem(SIZE_KEY) || 'null')
  } catch {
    return null
  }
}
const size = ref(fitSize(savedSize(), view()))
function keepSize() {
  try {
    sessionStorage.setItem(SIZE_KEY, JSON.stringify(size.value))
  } catch {
    /* 무시 */
  }
}
// 왼쪽 위 모서리를 끌어 크기를 바꾼다. 창은 오른쪽 아래에 붙어 있어서 왼쪽 위로 끌수록 커진다
let drag = null
function dragMove(e) {
  if (drag) size.value = dragged(drag, { x: e.clientX, y: e.clientY }, view())
}
function dragEnd() {
  if (!drag) return
  drag = null
  window.removeEventListener('pointermove', dragMove)
  window.removeEventListener('pointerup', dragEnd)
  window.removeEventListener('pointercancel', dragEnd)
  keepSize()
}
function dragStart(e) {
  if (e.button !== 0) return
  e.preventDefault()
  drag = { x: e.clientX, y: e.clientY, ...size.value }
  window.addEventListener('pointermove', dragMove)
  window.addEventListener('pointerup', dragEnd)
  window.addEventListener('pointercancel', dragEnd)
}
// 키보드로는 화살표 키로 바꾼다
function dragKey(e) {
  const next = nudged(size.value, e.key, view())
  if (!next) return
  e.preventDefault()
  size.value = next
  keepSize()
  tell(`창 크기 가로 ${next.w}, 세로 ${next.h}`)
}

async function toBottom() {
  await nextTick()
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
}
function grow() {
  const el = input.value
  if (!el || !el.offsetParent) return // 기록 탭에서는 숨어 있어 잴 수 없다. 대화 탭으로 올 때 다시 잰다
  el.style.height = 'auto'
  el.style.height = el.scrollHeight + 'px'
}
const QUIET = 90000
let asking = null
// 받던 답이 버려지면(대화 삭제, 처음으로 되돌리기) 서버 연결도 끊는다. 답이 끝나서 비워진 것이면 연결은 이미 닫혀 있다
watch(() => chat.live, (live) => { if (!live) asking?.abort() })
async function send(q = text.value) {
  q = q.trim().slice(0, MAX)
  if (!q || waiting.value) return
  const turn = chat.turn
  const id = chat.ask(q, `${clock.value.date} ${clock.value.time}`)
  tab.value = 'chat'
  text.value = ''
  // 누른 단추는 기다리는 동안 꺼진다. 꺼지기 전에 초점을 질문 칸으로 옮겨 두어야 초점이 창 밖으로 떨어지지 않는다
  input.value?.focus()
  nextTick(() => {
    grow()
    input.value?.focus() // 기록 탭에서 보냈으면 대화 칸이 보인 뒤에야 초점을 받는다
  })
  const from = Date.now()
  let a
  try {
    a = REAL_CHAT ? await askServer(q, id, turn) : shown(await api.ask(q), known)
  } catch (error) {
    a = { none: true, text: error?.busy ? CHAT_BUSY : LOST }
  }
  // 기다리는 동안 처음으로 되돌렸거나 그 대화를 지웠으면 버려진다
  chat.settle(id, turn, a.none ? a : { ...a, sec: Math.max(1, Math.round((Date.now() - from) / 1000)) })
}
// 실제 서버에 묻는다. 살펴보는 과정(status)과 답 조각(delta)은 오는 대로 화면에 붙고, 끝나면 답 전체와 출처로 바뀐다
// 서버 대화는 첫 질문 때 만든다. 서버에서 사라진 대화(404)면 새로 만들어 한 번 더 보낸다
async function askServer(q, id, turn) {
  const thread = chat.threads.find((t) => t.id === id)
  const live = chat.live
  // 대화를 지우거나 처음으로 되돌리면 연결을 끊는다. 서버가 QUIET 동안 아무것도 보내지 않아도 끊는다(안 그러면 기다림이 풀리지 않아 새 질문을 못 보낸다)
  const stop = new AbortController()
  let quiet
  const touch = () => { clearTimeout(quiet); quiet = setTimeout(() => stop.abort(), QUIET) }
  asking = stop
  const hooks = { signal: stop.signal, onStatus: (step) => { touch(); chat.note(id, turn, step) }, onDelta: (piece) => { touch(); chat.grow(id, turn, piece) } }
  let done
  try {
    touch()
    if (!thread.server) thread.server = await chatApi.thread(q)
    try {
      done = await chatApi.ask(thread.server, q, hooks)
    } catch (error) {
      if (error?.status !== 404) throw error
      thread.server = await chatApi.thread(q)
      done = await chatApi.ask(thread.server, q, hooks)
    }
  } finally {
    clearTimeout(quiet)
    if (asking === stop) asking = null
  }
  const sources = chatSources(done)
  if (!done.answer) return { none: true, text: LOST }
  // 조회한 자료도 근거 문서도 없는 답(되묻는 말 같은 것)은 출처 없는 말로 보인다
  if (!sources.length) return { none: true, text: done.answer }
  const steps = live?.steps.length ? [...live.steps] : sources.map((s) => `${s.label}에서 찾음`)
  return { text: done.answer, sources, steps, link: null }
}
function key(e) {
  // 한글을 조합하는 중의 Enter는 보내지 않는다
  // 사파리는 조합을 끝내는 Enter를 isComposing 없이 keyCode 229로 보낸다
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  send()
}

async function show(name) {
  tab.value = name
  await toBottom()
  grow()
}
// 탭은 좌우 화살표 키로 옮긴다
function tabKey(e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  show(tab.value === 'chat' ? 'history' : 'chat')
  nextTick(() => tabs.value?.querySelector('[aria-selected="true"]')?.focus())
}
async function newChat() {
  chat.fresh()
  await show('chat')
  input.value?.focus()
}
async function openThread(id) {
  chat.open(id)
  await show('chat')
  input.value?.focus()
}
// 지우면 그 줄이 사라진다. 초점은 같은 자리의 다음 줄로, 줄이 없으면 기록 탭으로 옮긴다
async function removeThread(id, at) {
  chat.remove(id)
  await nextTick()
  const rows = hist.value?.querySelectorAll('.askp-hmain') ?? []
  ;(rows[Math.min(at, rows.length - 1)] ?? tabs.value?.querySelector('[aria-selected="true"]'))?.focus()
}
function follow(to) {
  full.value = false // 화면 가득이면 옮겨 간 화면이 가려진다
  router.push(to)
}
const toggle = (m) => (opened.value = opened.value.includes(m) ? opened.value.filter((v) => v !== m) : [...opened.value, m])
let copyTimer = 0
async function copy(m) {
  let ok = true
  try {
    await navigator.clipboard.writeText(m.text)
  } catch {
    ok = false // 복사를 못 하는 환경
  }
  copied.value = { m, ok }
  tell(ok ? '답을 복사했습니다' : '복사하지 못했습니다')
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = null), 1600)
}
// 단추의 이름은 바꾸지 않는다. 결과는 상태 줄이 한 번만 읽어 준다
const copyTitle = (m) => (copied.value?.m !== m ? '답 복사' : copied.value.ok ? '복사했습니다' : '복사하지 못했습니다')

// 다른 대화를 열면 펼쳐 둔 것과 복사 표시는 그 대화의 것이 아니다
watch(() => chat.current, () => {
  opened.value = []
  copied.value = null
})
watch(() => [chat.log.length, chat.busy, chat.current, chat.live?.steps.length, chat.live?.text.length], toBottom)
// 지금 받고 있는 답. 열려 있는 대화의 것일 때만 그린다
const live = computed(() => (chat.live && chat.live.id === chat.current ? chat.live : null))
// 저장 한도를 넘으면 오래된 대화가 기록에서 빠진다. 초점이 그 줄에 있었으면 창 밖으로 떨어지지 않게 기록 탭으로 옮긴다
watch(
  () => chat.threads.length,
  async () => {
    if (!panel.value?.contains(document.activeElement)) return
    await nextTick()
    if (!panel.value?.contains(document.activeElement)) tabs.value?.querySelector('[aria-selected="true"]')?.focus()
  },
  { flush: 'pre' },
)
watch(full, async () => {
  await toBottom()
  grow()
})
onMounted(async () => {
  await toBottom()
  input.value?.focus()
})
onBeforeUnmount(() => {
  dragEnd()
  clearTimeout(copyTimer)
  clearTimeout(noticeTimer)
})
</script>

<template>
  <section ref="panel" class="askp-panel" :class="{ full }" :style="{ '--askp-w': size.w + 'px', '--askp-h': size.h + 'px' }" role="dialog" aria-label="물어보기">
    <button v-if="!full" type="button" class="askp-grip" aria-label="창 크기 바꾸기" title="끌거나 화살표 키로 크기 바꾸기" @pointerdown="dragStart" @keydown="dragKey"></button>
    <header class="askp-head">
      <div ref="tabs" class="askp-tabs" role="tablist" aria-label="물어보기" @keydown="tabKey">
        <button id="askp-tab-chat" type="button" role="tab" aria-controls="askp-chat" :aria-selected="tab === 'chat'" :tabindex="tab === 'chat' ? 0 : -1" @click="show('chat')">대화</button>
        <button id="askp-tab-history" type="button" role="tab" :aria-controls="tab === 'history' ? 'askp-history' : undefined" :aria-selected="tab === 'history'" :tabindex="tab === 'history' ? 0 : -1" @click="show('history')">기록<span v-if="chat.threads.length" class="askp-count num"><span class="askp-who">지난 대화 </span>{{ chat.threads.length }}<span class="askp-who">개</span></span></button>
      </div>
      <span class="askp-gap"></span>
      <button type="button" class="askp-tool" aria-label="새 대화" title="새 대화" @click="newChat"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3H4a1.5 1.5 0 0 0-1.5 1.5V12A1.5 1.5 0 0 0 4 13.5h7.5A1.5 1.5 0 0 0 13 12V9M9 9.5l-2.5.5.5-2.5 5.8-5.8 2 2z" /></svg></button>
      <button type="button" class="askp-tool" :aria-label="full ? '작게' : '화면 가득'" :title="full ? '작게' : '화면 가득'" @click="full = !full">
        <svg v-if="full" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 2.5v4h-4M9.5 13.5v-4h4" /></svg>
        <svg v-else width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4" /></svg>
      </button>
      <button type="button" class="askp-tool" aria-label="접기" title="접기" @click="emit('close')"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg></button>
    </header>

    <!-- 기록: 지난 대화. 누르면 그 대화가 열린다 -->
    <div v-if="tab === 'history'" id="askp-history" ref="hist" class="askp-hist" role="tabpanel" aria-labelledby="askp-tab-history">
      <p v-if="!chat.threads.length" class="askp-nohist">지난 대화가 없습니다</p>
      <ul v-else>
        <li v-for="(t, at) in chat.threads" :key="t.id" :class="{ on: t.id === chat.current }">
          <button type="button" class="askp-hmain" :aria-current="t.id === chat.current ? 'true' : undefined" @click="openThread(t.id)">
            <b>{{ t.title }}</b>
            <small class="num">{{ t.at ? `${t.at}, ` : '' }}질문 {{ t.log.filter((m) => m.me).length }}개</small>
          </button>
          <button type="button" class="askp-hdel" :aria-label="`대화 지우기: ${t.title}`" title="지우기" @click="removeThread(t.id, at)"><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg></button>
        </li>
      </ul>
    </div>

    <div v-show="tab === 'chat'" id="askp-chat" class="askp-chat" role="tabpanel" aria-labelledby="askp-tab-chat">
      <div ref="scroller" class="askp-log" role="log" aria-label="나눈 말" tabindex="0">
        <div class="askp-col">
          <!-- 얼굴은 쉬지 않고 그려진다. 기록 탭에 가려진 동안에는 내린다 -->
          <div v-if="!chat.log.length && tab === 'chat'" class="askp-hello">
            <span class="askp-face"><AgentBot :size="96" /></span>
            <p class="askp-lead">배치와 보고서를 같이 살펴봅니다</p>
            <h3>무엇을 도와드릴까요</h3>
            <div v-if="suggestions.length" class="askp-picks">
              <button v-for="s in suggestions" :key="s.q" type="button" :disabled="waiting" @click="send(s.q)">
                <span><small>{{ s.sub }}</small><b>{{ s.q }}</b></span><AssetIcon :name="s.icon" :size="48" />
              </button>
            </div>
          </div>
          <template v-for="(m, i) in chat.log" :key="i">
            <p v-if="m.me" class="askp-me"><span class="askp-who">내 질문</span>{{ m.text }}</p>
            <div v-else class="askp-bot" :class="{ none: m.none }">
              <template v-if="m.steps?.length">
                <button type="button" class="askp-work" :aria-expanded="opened.includes(m)" @click="toggle(m)"><span class="num">{{ m.sec }}초 동안 살펴봄</span><svg :class="{ down: opened.includes(m) }" width="7" height="11" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l6 6-6 6" /></svg></button>
                <ul v-if="opened.includes(m)" class="askp-steps"><li v-for="s in m.steps" :key="s">{{ s }}</li></ul>
              </template>
              <p><span class="askp-who">답</span>{{ m.text }}</p>
              <ul v-if="m.sources?.length" class="askp-srcs" aria-label="출처">
                <li v-for="s in m.sources" :key="s.label"><i :class="s.kind === 'DB' ? 'db' : 'doc'">{{ s.kind }}</i>{{ s.label }}</li>
              </ul>
              <div v-if="!m.none" class="askp-acts">
                <button v-if="m.link" type="button" class="askp-link" @click="follow(m.link[1])">{{ m.link[0] }}</button>
                <button type="button" class="askp-copy" :class="{ bad: copied?.m === m && !copied.ok }" aria-label="답 복사" :title="copyTitle(m)" @click="copy(m)">
                  <svg v-if="copied?.m === m && copied.ok" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.3 3.3L13 4.8" /></svg>
                  <svg v-else width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="2" /><path d="M10.5 5.5v-1a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1" /></svg>
                </button>
              </div>
            </div>
          </template>
          <div v-if="waiting && live && (live.steps.length || live.text)" class="askp-bot askp-live">
            <ol v-if="live.steps.length" class="askp-flow" aria-label="살펴보는 과정"><li v-for="(s, at) in live.steps" :key="at" :class="{ now: !live.text && at === live.steps.length - 1 }">{{ s }}</li></ol>
            <p v-if="live.text"><span class="askp-who">답</span>{{ live.text }}</p>
          </div>
          <p v-else-if="waiting" class="askp-wait"><i v-if="chat.busy === chat.current" class="askp-ring" aria-hidden="true"></i>{{ chat.busy === chat.current ? '자료를 살펴보는 중' : '다른 대화의 답을 기다리는 중' }}</p>
        </div>
      </div>
      <div class="askp-foot">
        <div class="askp-col">
          <div v-if="suggestions.length && (chat.log.length || tab !== 'chat')" class="askp-starts">
            <button v-for="s in suggestions" :key="s.q" type="button" :disabled="waiting" @click="send(s.q)">{{ s.q }}</button>
          </div>
          <form class="askp-form" @submit.prevent="send()">
            <textarea ref="input" v-model="text" rows="1" placeholder="무엇이든 물어보세요" aria-label="질문" :maxlength="MAX" @input="grow" @keydown="key"></textarea>
            <button type="submit" class="askp-send" :disabled="!ready" aria-label="보내기" title="보내기"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 12.5v-11M2.5 6L7 1.5 11.5 6" /></svg></button>
          </form>
        </div>
      </div>
    </div>
    <span class="askp-who" role="status">{{ notice }}</span>
  </section>
</template>

<style scoped>
.askp-panel { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); width: min(var(--askp-w), calc(100vw - 300px)); height: min(var(--askp-h), calc(100vh - 112px - var(--toast-lift, 0px))); border-radius: var(--radius-24); border: 1px solid var(--line); background: var(--card); box-shadow: 0 24px 56px rgba(15, 36, 26, 0.24); overflow: hidden; animation: askp-in 0.18s ease-out; }
/* 화면 가득: 옆 메뉴와 위의 종은 남기고 본문 자리를 다 쓴다 */
/* 넓게 편 창은 가운데 아래에 뜨는 토스트와 어느 폭에서나 겹치므로, 토스트가 떠 있는 동안 아래를 그만큼 올린다 */
.askp-panel.full { position: fixed; left: 272px; top: 84px; right: 16px; bottom: calc(16px + var(--toast-lift-full, 0px)); width: auto; height: auto; }
@keyframes askp-in { from { opacity: 0; transform: translateY(8px); } }
.askp-who { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.askp-grip { position: absolute; left: 0; top: 0; z-index: 1; width: 24px; height: 24px; padding: 0; border: 0; border-radius: var(--radius-24) 0 var(--radius-8) 0; background: none; cursor: nwse-resize; touch-action: none; }
.askp-grip::before { content: ''; position: absolute; left: 9px; top: 9px; width: 9px; height: 9px; border-left: 2px solid var(--text-secondary); border-top: 2px solid var(--text-secondary); }
.askp-grip:hover::before, .askp-grip:focus-visible::before { border-color: var(--primary); }
/* 테두리가 창 밖으로 나가면 잘린다 */
.askp-grip:focus-visible { outline-offset: -2px; }
.askp-head { display: flex; align-items: center; gap: 2px; padding: 12px 12px 10px 26px; border-bottom: 1px solid var(--line); }
.askp-panel.full .askp-head { padding-left: 14px; }
.askp-tabs { display: flex; padding: 3px; border-radius: var(--radius-16); background: rgba(22, 38, 27, 0.08); }
.askp-tabs button { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 16px; border-radius: var(--radius-12); border: 0; background: none; color: var(--text-sub-strong); font-size: var(--font-15); }
.askp-tabs button[aria-selected='true'] { background: var(--card); color: var(--ink); font-weight: 700; box-shadow: 0 4px 10px -4px rgba(20, 60, 44, 0.3); }
.askp-count { display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: var(--radius-8); background: rgba(22, 38, 27, 0.1); font-size: var(--font-13); font-weight: 500; }
.askp-gap { flex: 1; }
.askp-tool { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; border: 0; background: none; color: var(--ink); }
.askp-tool:hover { background: var(--primary-tint); }

.askp-hist { overflow-y: auto; overscroll-behavior: contain; padding: 12px 12px 16px; }
.askp-hist ul { display: grid; gap: 4px; width: 100%; max-width: 760px; margin: 0 auto; padding: 0; list-style: none; }
.askp-hist li { display: flex; align-items: center; border-radius: var(--radius-14); }
.askp-hist li:hover, .askp-hist li.on { background: var(--soft); }
.askp-nohist { margin: 0; padding: 40px 0; text-align: center; color: var(--text-sub-strong); font-size: var(--font-14); }
.askp-hmain { flex: 1; min-width: 0; display: grid; gap: 2px; padding: 10px 14px; border: 0; border-radius: var(--radius-14); background: none; color: var(--ink); text-align: left; }
.askp-hmain b { font-size: var(--font-15); font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.askp-hist li.on .askp-hmain b { font-weight: 700; }
.askp-hmain small { font-size: var(--font-13); color: var(--text-sub-strong); }
.askp-hdel { display: grid; place-items: center; flex: none; width: 32px; height: 32px; margin-right: 8px; border-radius: 50%; border: 0; background: none; color: var(--text-sub-strong); }
.askp-hdel:hover { background: var(--card); color: var(--danger); }

.askp-chat { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; min-height: 0; }
.askp-col { display: flex; flex-direction: column; gap: 14px; width: 100%; min-width: 0; max-width: 760px; margin: 0 auto; }
.askp-log { display: flex; padding: 20px 20px 8px; overflow-y: auto; overscroll-behavior: contain; }
.askp-log:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.askp-panel.full .askp-log { padding: 32px 40px 12px; }
.askp-hello { display: grid; justify-items: center; gap: 16px; margin: auto 0; text-align: center; }
.askp-log .askp-col:has(.askp-hello) { margin: auto; }
.askp-hello { gap: var(--space-8); width: 100%; }
.askp-hello .askp-lead { margin: var(--space-20) 0 0; font-size: var(--font-15); color: var(--text-secondary); }
.askp-hello h3 { margin: 0 0 var(--space-16); font-size: var(--font-24); font-weight: 700; color: var(--text-primary); }
.askp-picks { display: grid; gap: var(--space-12); width: 100%; max-width: 420px; }
.askp-picks button { display: flex; align-items: center; justify-content: space-between; gap: var(--space-12); padding: var(--space-16) var(--space-20); border: 0; border-radius: var(--radius-20); background: var(--surface-card); box-shadow: 0 0 0 1px var(--border-line); text-align: left; font: inherit; color: var(--text-primary); cursor: pointer; transition: transform 0.15s var(--ease-out), background 0.15s ease; animation: askp-pick 0.4s var(--ease-out) both; }
.askp-picks button:nth-child(2) { animation-delay: 0.1s; }
.askp-picks button:hover:not(:disabled) { background: var(--surface-sub); }
.askp-picks button:active:not(:disabled) { transform: scale(var(--press-scale)); }
.askp-picks span:first-child { display: grid; gap: var(--space-4); min-width: 0; }
.askp-picks small { font-size: var(--font-13); color: var(--text-secondary); }
.askp-picks b { font-size: var(--font-16); font-weight: 700; }
@keyframes askp-pick { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) { .askp-picks button { animation: none; transition: none; } }
/* 얼굴은 96으로 그려진다. 틀도 같은 크기로 잡아 아래 글과 겹치지 않게 한다 */
.askp-face { display: grid; place-items: center; width: 96px; height: 96px; }
.askp-me, .askp-bot p { margin: 0; font-size: var(--font-15); line-height: 1.6; overflow-wrap: anywhere; }
.askp-me { position: relative; align-self: flex-end; max-width: 78%; padding: 10px 16px; border-radius: var(--radius-20) var(--radius-20) var(--radius-8) var(--radius-20); background: var(--sunken); color: var(--ink); white-space: pre-wrap; }
/* 답은 말풍선에 가두지 않고 본문처럼 둔다 */
.askp-bot { position: relative; display: grid; justify-items: start; gap: 8px; color: var(--ink); animation: askp-in 0.24s ease-out; }
.askp-bot.none { color: var(--text-sub-strong); }
.askp-work { display: inline-flex; align-items: center; gap: 8px; min-height: 24px; padding: 0; border: 0; background: none; color: var(--text-sub-strong); font-size: var(--font-14); }
.askp-work:hover { color: var(--ink); }
.askp-work svg { transition: transform 0.2s ease; }
.askp-work svg.down { transform: rotate(90deg); }
.askp-steps { display: grid; gap: 4px; margin: 0; padding: 0 0 0 14px; border-left: 2px solid var(--line); list-style: none; color: var(--text-sub-strong); font-size: var(--font-14); }
.askp-srcs { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 0; padding: 0; list-style: none; color: var(--text-sub-strong); font-size: var(--font-13); }
.askp-srcs li { display: inline-flex; align-items: center; gap: 6px; }
.askp-srcs i { padding: 2px 7px; border-radius: var(--radius-8); font-style: normal; font-size: var(--font-12); font-weight: 700; }
.askp-srcs .db { background: var(--action-primary-tint); color: var(--text-sub-strong); }
.askp-srcs .doc { background: var(--status-warn-surface); color: var(--status-warn-text); }
.askp-acts { display: flex; align-items: center; gap: 6px; }
.askp-link { height: 34px; padding: 0 12px; border-radius: var(--radius-10); border: 1px solid var(--line); background: var(--card); color: #1b64da; font-size: var(--font-14); font-weight: 600; }
.askp-link:hover { background: var(--primary-tint); }
.askp-copy { display: grid; place-items: center; width: 34px; height: 34px; border-radius: var(--radius-10); border: 0; background: none; color: var(--text-sub-strong); }
.askp-copy:hover { background: var(--soft); color: var(--ink); }
.askp-copy.bad { color: var(--danger); }
.askp-wait { display: flex; align-items: center; gap: var(--space-8); margin: 0; color: var(--text-sub-strong); font-size: var(--font-14); }
/* 답을 받는 동안: 살펴보는 과정이 한 줄씩 쌓이고(지금 하는 줄은 파랗게), 답은 오는 대로 이어 붙는다. 배치 카드의 Agent 진행 줄과 같은 모양 */
.askp-ring { flex: none; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--action-primary-tint); border-top-color: var(--action-primary); animation: askp-turn 0.8s linear infinite; }
@keyframes askp-turn { to { transform: rotate(360deg); } }
.askp-flow { list-style: none; margin: 0 0 0 3px; padding: 2px 0 2px var(--space-16); border-left: 1.5px solid var(--border-line); display: grid; gap: var(--space-8); }
.askp-flow li { position: relative; font-size: var(--font-14); line-height: 1.45; color: var(--text-secondary); }
.askp-flow li::before { content: ''; position: absolute; left: -20.5px; top: 6px; width: 7px; height: 7px; border-radius: 50%; background: var(--border-control); box-shadow: 0 0 0 3px var(--surface-card); }
.askp-flow li.now { font-weight: 500; color: var(--action-primary-pressed); }
.askp-flow li.now::before { background: var(--action-primary); }
.askp-flow li.now::after { content: ''; position: absolute; left: -20.5px; top: 6px; width: 7px; height: 7px; border-radius: 50%; background: color-mix(in srgb, var(--action-primary) 22%, transparent); animation: askp-pulse 1.2s ease-in-out infinite; }
@keyframes askp-pulse { 0%, 100% { transform: scale(1); opacity: 0; } 50% { transform: scale(2.7); opacity: 1; } }

.askp-foot { padding: 6px 20px 18px; }
.askp-panel.full .askp-foot { padding: 6px 40px 28px; }
.askp-foot .askp-col { gap: 10px; }
.askp-starts { display: flex; flex-wrap: wrap; gap: 8px; }
.askp-starts button { height: 34px; padding: 0 14px; border-radius: var(--radius-10); border: 1px solid var(--line); background: var(--card); color: var(--ink); font-size: var(--font-14); }
.askp-starts button:hover:not(:disabled) { background: var(--primary-tint); }
.askp-starts button:disabled { color: var(--text-secondary); }
.askp-form { display: flex; align-items: flex-end; gap: 8px; padding: 8px 8px 8px 18px; border-radius: var(--radius-20); border: 1px solid var(--line); background: var(--card); box-shadow: var(--shadow); }
.askp-form:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px var(--primary-tint); }
.askp-form textarea { flex: 1; min-width: 0; max-height: 120px; padding: 6px 0; border: 0; outline: 0; background: none; color: var(--ink); font: inherit; font-size: var(--font-15); line-height: 1.6; resize: none; }
.askp-form textarea::placeholder { color: var(--text-secondary); }
.askp-send { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 50%; border: 0; background: #1b64da; color: #fff; }
.askp-send:disabled { background: var(--border-line); color: var(--text-secondary); }
/* 옆 메뉴가 없는 폭에서는 왼쪽까지 쓴다 */
@media (max-width: 900px) { .askp-panel { width: min(var(--askp-w), calc(100vw - 56px)); } .askp-panel.full { left: 16px; } }
/* 폭 320에서도 윗줄의 접기 단추가 창 안에 들어오게 줄인다 */
/* 지난 대화 수는 눈에서만 가리고 화면 읽기 프로그램에는 남긴다 */
@media (max-width: 400px) { .askp-head { gap: 0; padding: 12px 8px 10px 24px; } .askp-tabs button { padding: 0 8px; } .askp-tool { width: 30px; height: 30px; } .askp-count { position: absolute; width: 1px; height: 1px; min-width: 0; padding: 0; overflow: hidden; clip-path: inset(50%); } }
@media (prefers-reduced-motion: reduce) { .askp-panel, .askp-bot, .askp-ring { animation: none; } .askp-flow li.now::after { display: none; } .askp-work svg { transition: none; } }
</style>
