<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { isNavigationFailure, useRouter } from 'vue-router'
import BubbleButton from '../components/BubbleButton.vue'
import LoginStory from '../components/LoginStory.vue'
import logo from '../assets/login/sk-ax-logo.png'
import poster from '../assets/login/press-poster.jpg'
import clip from '../assets/login/press.mp4'
// 광고 자막용 글씨체(Pretendard, SIL OFL). 쓰는 글자가 든 조각만 그때그때 받는다. 로그인 화면에서만 쓴다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import { springDone, springStep } from '../spring'
import { badgePhoto } from '../faces'
import { auth, AUTH_STATE } from '../auth'
import { useLoad } from '../api'
import LoadFail from '../components/LoadFail.vue'
import { roleInfo } from '../role'
import { welcoming, welcomePending, markWelcome, clearWelcome } from '../welcome'
import { REAL_AUTH } from '../authConfig'

const router = useRouter()
const username = ref(''), password = ref(''), reveal = ref(false)
const error = ref(''), submitting = ref(false)
// 이미 로그인된 탭인지 먼저 서버에 묻는다(팀의 세션 인증 그대로). 받는 동안 스켈레톤을 그리지 않으므로 붙잡지 않는다
const { loading } = useLoad(() => auth.ensure(), { sk: false })
const retrySession = () => auth.ensure(true)
const locked = computed(() => submitting.value || auth.pending || auth.reloading)
let active = true
onBeforeUnmount(() => { active = false; welcoming.value = false; password.value = ''; cancelAnimationFrame(frame); cancelAnimationFrame(clock); window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', wake) })

// 역할은 고르지 않는다. 서버가 계정의 역할을 알려 주고, 그 역할의 명찰과 첫 화면으로 간다
async function submit() {
  if (locked.value) return
  error.value = ''
  if (!username.value.trim() || !password.value) {
    error.value = '아이디와 비밀번호를 입력해 주세요.'
    return
  }
  submitting.value = true
  welcoming.value = true // 로그인되는 순간 첫 화면으로 넘어가지 않게, 명찰을 보일 동안 붙잡아 둔다
  if (REAL_AUTH) markWelcome() // 실제 로그인은 문서를 다시 연다. 다시 열린 뒤 아래 resume이 명찰을 보인다
  try {
    const result = await auth.login({ username: username.value, password: password.value })
    if (auth.reloading) return // 문서가 다시 열리는 중이다. 표시와 붙잡음을 그대로 둔다
    if (!active || !result) { clearWelcome(); welcoming.value = false; return }
    clearWelcome()
    await greet(result.role)
  } catch (cause) {
    clearWelcome()
    welcoming.value = false
    if (active) { error.value = cause.message || '로그인하지 못했습니다. 다시 시도해 주세요.'; nextTick(() => sheet.value?.querySelector('input')?.focus()) }
  } finally {
    password.value = ''
    submitting.value = false
  }
}

// 로그인이 끝나면 그 사람의 명찰이 옆에서 떨어져 들어와 흔들린다. 저절로 넘어가지 않고 "시작하기"를 눌러야 첫 화면으로 간다.
// 명찰을 보는 동안 첫 화면의 코드를 미리 받아 두어, 누른 뒤 빈 화면 없이 바로 스켈레톤이 뜨게 한다
const BadgeLanyard = defineAsyncComponent(() => import('../components/BadgeLanyard.vue'))
const LEAVE_MS = 320
// 로그인으로 문서가 다시 열린 직후다. 이야기와 로그인 창을 건너뛰고 명찰부터 보인다
const resuming = ref(welcomePending())
async function resume() {
  clearWelcome()
  try {
    await auth.ensure()
    if (active && auth.user?.role) await greet(auth.user.role)
  } finally {
    resuming.value = false
    if (!welcome.value) { welcoming.value = false; if (active) show() }
  }
}
const leaving = ref(false)
const welcome = ref(null) // { role, name, label, settings }
async function greet(value) {
  const info = roleInfo(value)
  const person = auth.user?.name || info.name
  let images = {}
  try { images = await (await import('../lanyard/badge')).badgeImages({ photo: await badgePhoto(value)?.catch(() => null), logo, name: person + ' 프로', label: info.label }) }
  catch { /* 그림을 만들지 못하면 흰 명찰로 보여 준다 */ }
  if (!active) return
  // 그림이 다 된 뒤에 로그인 창을 걷는다(그 사이 처음 화면이 비치지 않게). 명찰이 화면을 덮는 동안 뒤의 영상은 세운다
  shown.value = false
  pop.value = 0
  film.value?.pause()
  cancelAnimationFrame(clock)
  welcome.value = { role: value, name: person + ' 프로', label: info.label, settings: { ...images, anchor: 'center', size: 0.62, strapLength: 0.42, breeze: 0.3 } }
  // 다음 화면의 파일은 명찰이 떨어져 자리를 잡은 뒤에 미리 받는다. 떨어지는 순간에 같이 받으면 그 파일을 읽고 푸는 일이 겹쳐 움직임이 끊긴다
  setTimeout(() => {
    if (!active) return
    for (const matched of router.resolve(info.start).matched) { const load = matched.components?.default; if (typeof load === 'function') Promise.resolve(load()).catch(() => {}) }
  }, 1800)
  nextTick(() => enterButton.value?.focus())
}
const enterButton = ref(null)
let entering = false
async function enter() {
  if (entering || !welcome.value) return
  entering = true
  const value = welcome.value.role
  // 딱 끊기지 않게 장면을 걷으면서 첫 화면으로 넘어간다
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) { leaving.value = true; await new Promise((done) => setTimeout(done, LEAVE_MS)) }
  if (!active) return
  const failure = await router.replace(roleInfo(value).start)
  welcoming.value = false // 옮긴 뒤에 놓는다(먼저 놓으면 App의 자동 이동과 겹쳐 이동이 취소된다)
  if (isNavigationFailure(failure)) fail('화면을 열지 못했습니다. 다시 로그인해 주세요.')
}
// 들어가지 못하면 그 역할의 로그인 창을 다시 열어 까닭을 보여 준다
function fail(message) {
  welcome.value = null
  leaving.value = false
  entering = false
  shown.value = true
  pop.value = 1
  error.value = message
  if (!still.value) { film.value?.play().catch(() => {}); cancelAnimationFrame(clock); clock = requestAnimationFrame(tick) } // 멈춰 둔 배경을 다시 돌린다
}


// 한 편의 흐름: 부품이 모여 타정기가 되고, 돌다가 멈추고, 알약이 갈라지며 수율이 떨어지고, Agent가 스스로 일하고, 품질 담당자가 승인하고, 로고로 끝난다.
// 이야기가 한 번 끝나면 로그인 창이 용수철처럼 펴져 나온다. 기다리지 않고 아무 데나 누르거나 자판을 눌러도 바로 나온다.
// 창이 나온 뒤에는 뒤의 영상만 흐리게 계속 돌고 자막은 걷는다
const TOTAL = 17.4 // 영상 15초 뒤 로고가 뜨는 마무리 2.4초
const shown = ref(false), pop = ref(0), sheet = ref(null)
let frame = 0, spring = { x: 0, v: 0 }
function show() {
  if (shown.value || welcome.value || resuming.value) return
  shown.value = true
  cancelAnimationFrame(frame)
  if (still.value) pop.value = 1
  else {
    spring = { x: 0, v: 0 }
    let last = performance.now()
    const step = (now) => {
      spring = springStep(spring, Math.min(0.05, (now - last) / 1000))
      last = now
      pop.value = spring.x
      if (!springDone(spring)) frame = requestAnimationFrame(step)
      else pop.value = 1
    }
    frame = requestAnimationFrame(step)
  }
  nextTick(() => sheet.value?.querySelector('input')?.focus())
}
const wake = () => show()
const onKey = (event) => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) show() }

const film = ref(null), time = ref(0)
let clock = 0, endedAt = 0
const still = ref(false)
const tick = (now) => {
  const v = film.value
  if (v && v.duration) {
    if (!v.ended) { endedAt = 0; time.value = v.currentTime }
    else {
      // 영상이 끝나면 마지막 장면에 멈춘 채 로고 마무리를 보이고 처음으로 돌아간다
      endedAt ||= now
      time.value = v.duration + (now - endedAt) / 1000
      if (time.value >= TOTAL - 0.4) show()
      if (time.value >= TOTAL) { v.currentTime = 0; v.play().catch(() => {}); time.value = 0 }
    }
  }
  clock = requestAnimationFrame(tick)
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', wake)
  still.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (resuming.value) { void resume(); return }
  // 움직임을 줄인 설정: 이야기의 끝 장면에 세우고 로그인 창을 바로 보인다
  if (still.value) { time.value = TOTAL - 1; const v = film.value; const park = () => { v.currentTime = Math.max(0, v.duration - 0.05) }; if (v?.readyState >= 1) park(); else v?.addEventListener('loadedmetadata', park, { once: true }); return show() }
  clock = requestAnimationFrame(tick)
})
const cut = computed(() => time.value > TOTAL - 0.45 || time.value < 0.25)
</script>

<template>
  <main class="rselect" :class="{ 'is-form': shown }">
    <h1 class="rselect-hide">SK AX 제약 제조 공정의 수율 AI Agent</h1>
    <!-- 배경: 한 편의 영상(글자 없음)과 그 위의 자막 -->
    <div class="rselect-back" :style="{ backgroundImage: `url(${poster})` }" aria-hidden="true">
      <video ref="film" class="rselect-film" :class="{ cut }" :src="clip" :poster="poster" muted playsinline :autoplay="!still" preload="metadata"></video>
      <LoginStory v-if="!welcome && !shown && !resuming" :t="time" :total="TOTAL" :logo="logo" />
    </div>

    <section v-if="shown && !welcome" ref="sheet" class="rselect-card" aria-labelledby="rselect-login" :style="{ transform: `translateY(${(1 - Math.min(pop, 1.2)) * 48}px) scale(${0.86 + 0.14 * pop})`, opacity: Math.min(1, pop * 2.2) }">
      <img class="rselect-mark" :src="logo" alt="SK AX" width="91" height="52" />
      <h2 id="rselect-login">로그인</h2>
      <p class="rselect-sub">제약 제조 공정의 수율 AI Agent</p>
      <p v-if="loading || auth.status === AUTH_STATE.CHECKING" class="rselect-status" role="status">로그인 상태 확인 중</p>
      <LoadFail v-else-if="auth.status === AUTH_STATE.ERROR" @retry="retrySession" />
      <form v-if="!loading" class="rselect-form" novalidate :aria-busy="submitting" @submit.prevent="submit">
        <label class="rselect-field">
          <span class="rselect-hide">아이디</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>
          <input id="rselect-username" v-model="username" name="username" type="text" placeholder="아이디" autocomplete="username" required :readonly="locked" :aria-invalid="!!(error || auth.error)" :aria-describedby="error || auth.error ? 'rselect-error' : undefined">
        </label>
        <label class="rselect-field">
          <span class="rselect-hide">비밀번호</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          <input id="rselect-password" v-model="password" name="password" :type="reveal ? 'text' : 'password'" placeholder="비밀번호" autocomplete="current-password" required :readonly="locked" :aria-invalid="!!(error || auth.error)" :aria-describedby="error || auth.error ? 'rselect-error' : undefined">
          <button type="button" class="rselect-eye" :aria-label="reveal ? '비밀번호 가리기' : '비밀번호 보기'" :aria-pressed="reveal" @click="reveal = !reveal"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /><path v-if="!reveal" d="M4 4l16 16" /></svg></button>
        </label>
        <p v-if="error || auth.error" id="rselect-error" class="rselect-error" role="alert">{{ error || auth.error }}</p>
        <BubbleButton type="submit" :disabled="locked">{{ submitting ? '로그인 중' : '로그인' }}</BubbleButton>
      </form>
    </section>

    <section v-if="welcome" class="rselect-welcome" :class="{ leaving }" aria-labelledby="rselect-welcome-title">
      <div class="rselect-badge"><BadgeLanyard :settings="welcome.settings" /></div>
      <div class="rselect-hello" role="status">
        <h2 id="rselect-welcome-title">{{ welcome.name }}님</h2>
        <p>{{ welcome.label }}</p>
        <button ref="enterButton" type="button" class="btn primary btn-lg" @click="enter">시작하기</button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.rselect { position: relative; flex: 1; min-height: 100dvh; overflow: hidden; background: var(--bg-canvas); --ad-font: 'Pretendard Variable', Pretendard, 'Noto Sans KR Variable', system-ui, sans-serif; font-family: var(--ad-font); }
.rselect :deep(*), .rselect :deep(.num) { font-family: var(--ad-font); }
.rselect input, .rselect button { font-family: var(--ad-font); }
.rselect-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* 배경 영상은 화면을 꽉 채운다. 영상 아래에 첫 장면을 같은 자리로 깔아, 되돌아갈 때 빈 바탕이 보이지 않는다 */
.rselect-back { position: absolute; inset: 0; background: 50% 50% / cover no-repeat; }
.rselect-film { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: opacity 0.35s ease; }
.rselect-film.cut { opacity: 0; }
/* 로그인 창이 뜨면 뒤의 영상은 흐리고 밝게 물러난다 */
.is-form .rselect-back { filter: blur(16px) saturate(1.1); transform: scale(1.06); }
.is-form .rselect-back::after { content: ''; position: absolute; inset: 0; background: color-mix(in srgb, var(--action-primary-tint) 62%, transparent); }
.rselect-back { transition: filter 0.6s ease, transform 0.6s ease; }

/* 로그인 창: 유리처럼 비치는 판 하나를 화면 가운데에 둔다 */
/* 뒤의 영상이 이미 흐려져 있으므로 판에서 한 번 더 흐리지 않는다(영상 프레임마다 화면 전체를 두 번 흐리던 것을 한 번으로) */
.rselect-card { position: absolute; left: 50%; top: 50%; width: min(420px, calc(100vw - var(--space-24) * 2)); margin: -240px 0 0 calc(min(420px, 100vw - var(--space-24) * 2) / -2); display: grid; justify-items: center; gap: var(--space-8); padding: calc(var(--space-16) * 2) calc(var(--space-16) * 2) var(--space-24); border-radius: var(--radius-24); border: 1px solid color-mix(in srgb, var(--surface-card) 80%, transparent); background: linear-gradient(180deg, color-mix(in srgb, var(--action-primary-tint) 80%, transparent), color-mix(in srgb, var(--surface-card) 88%, transparent) 44%); box-shadow: 0 40px 80px -32px color-mix(in srgb, var(--text-primary) 50%, transparent), inset 0 1px 0 color-mix(in srgb, var(--surface-card) 90%, transparent); will-change: transform; z-index: 2; }
.rselect-mark { display: block; height: 52px; width: auto; padding: var(--space-8) var(--space-16); border-radius: var(--radius-16); background: var(--surface-card); box-shadow: 0 8px 20px -12px color-mix(in srgb, var(--text-primary) 40%, transparent); box-sizing: content-box; }
.rselect-card h2 { margin-top: var(--space-12); font-size: var(--font-24); color: var(--text-primary); }
.rselect-sub { margin: 0 0 var(--space-12); font-size: var(--font-14); color: var(--text-sub-strong); }
.rselect-form { width: 100%; display: grid; gap: var(--space-12); }
.rselect-field { display: flex; align-items: center; gap: var(--space-12); height: var(--btn-h-lg); padding: 0 var(--space-16); border-radius: var(--radius-12); background: color-mix(in srgb, var(--text-primary) 6%, var(--surface-card)); border: 1px solid transparent; color: var(--text-sub-strong); }
.rselect-field:focus-within { border-color: var(--action-primary); background: var(--surface-card); }
.rselect-field:has(input[aria-invalid='true']) { border-color: var(--status-danger); }
.rselect-field input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--text-primary); font-size: var(--font-16); }
.rselect-field input::placeholder { color: var(--text-secondary); }
.rselect-eye { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%; background: none; color: var(--text-sub-strong); }
.rselect-eye:focus-visible { outline: 2px solid var(--action-primary); }
.rselect-error { margin: 0; color: var(--status-danger-strong); font-size: var(--font-14); }

/* 로그인이 끝난 뒤: 화면을 덮고 명찰을 가운데 건다. 인사는 아래에 둔다 */
/* 바탕은 앞의 영상 장면과 같은 결: 멈춘 영상을 흐리고 짙은 파랑으로 누른 위에 흰 글 */
.rselect-welcome { position: fixed; inset: 0; z-index: 50; display: grid; grid-template-rows: minmax(0, 1fr) auto; color: var(--text-on-accent); background: linear-gradient(160deg, color-mix(in srgb, color-mix(in srgb, var(--action-primary-pressed) 55%, var(--text-primary)) 86%, transparent), color-mix(in srgb, var(--text-primary) 92%, transparent)); backdrop-filter: blur(18px); animation: rselect-welcome 0.35s ease both; }
/* 넘어갈 때 장면을 투명하게 걷으면 뒤의 로그인 영상이 잠깐 비친다. 대신 첫 화면의 바탕색을 위에 덮어 가며 넘어간다 */
.rselect-welcome::after { content: ''; position: absolute; inset: 0; background: var(--surface-muted); opacity: 0; pointer-events: none; transition: opacity 0.3s ease; }
.rselect-welcome.leaving::after { opacity: 1; }
.rselect-badge { min-height: 0; }
/* 짙은 바탕 위라 초점 테를 흰색으로 둔다 */
.rselect-hello .btn:focus-visible { outline: 2px solid var(--text-on-accent); outline-offset: 3px; }
.rselect-hello { display: grid; justify-items: center; gap: var(--space-8); padding: 0 var(--space-24) calc(var(--space-24) * 2); text-align: center; }
.rselect-hello h2 { font-size: var(--font-28); color: var(--text-on-accent); }
.rselect-hello p { color: color-mix(in srgb, var(--text-on-accent) 72%, transparent); font-size: var(--font-16); letter-spacing: 0.08em; }
.rselect-hello .btn { margin-top: var(--space-16); min-width: 280px; height: 64px; border-radius: var(--radius-16); font-size: var(--font-20); font-weight: 700; }
@keyframes rselect-welcome { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .rselect-welcome { animation: none; transition: none; } .rselect-back { transition: none; } }
</style>
