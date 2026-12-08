<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import LoadFail from './LoadFail.vue'
import { useRoute, useRouter } from 'vue-router'
import { notify as processNotify } from '../notify'
import Sk from './Sk.vue'
import { reportNotificationState } from '../qaReportNavigation'

const props = defineProps({
  center: { type: Object, default: () => processNotify },
  panelId: String,
  queryOpen: { type: Boolean, default: true },
})
const emit = defineEmits(['close'])
const router = useRouter()
const route = useRoute()

// 날짜 머리(오늘, 어제)와 카드를 한 줄로 편다. 최근 것이 위.
const rows = computed(() => {
  const out = []
  for (const day of [...new Set(props.center.items.map((n) => n.day))]) {
    if (day) out.push({ key: 'day-' + day, day })
    for (const n of props.center.items.filter((x) => x.day === day)) out.push({ key: n.id, n, message: props.center.server ? props.center.message(n.id) : null })
  }
  return out
})

// 알림 한 줄. 수율과 하한은 알림이 준 값으로 적는다(문장에 숫자를 따로 적어 두지 않는다)
const line = (n) => (!props.center.server && n.yield != null && n.limit != null ? `타정 수율 ${n.yield.toFixed(3)}, 하한 ${n.limit.toFixed(3)} ${n.kind === 'deviation' ? '아래' : '가까움'}` : n.text)
// 공정 알림은 제거하고, 검토 요청은 읽음만 저장해 같은 제출 건을 다시 열 수 있게 한다.
async function go(n) {
  if (props.center.processing) return
  if (props.center.server) { await props.center.visit(n); return }
  if (props.center.visit && !(await props.center.visit(n))) return
  props.center.dismiss?.(n.id)
  close()
  const target = typeof n.to === 'string' ? { path: n.to } : n.to
  router.push(n.identity ? { ...target, state: reportNotificationState(n.identity) } : target)
}
function close() { props.center.close(); emit('close') }
const closeButton = ref(null)
let previousFocus = null
watch(() => props.center.open, async (open, wasOpen) => {
  if (open) previousFocus = document.activeElement
  await nextTick()
  if (open && props.center.open) closeButton.value?.focus()
  else if (wasOpen && previousFocus?.isConnected) previousFocus.focus()
})
const onKey = (e) => e.key === 'Escape' && props.center.open && close()
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
// 주소에 ?notify=1 이 있으면 판을 연 채로 시작한다.
watch(() => route.query.notify, (v) => { if (props.queryOpen && v && !props.center.open) props.center.toggle() }, { immediate: true })
</script>

<template>
  <div v-if="center.open" class="scrim" @click="close"></div>
  <Transition name="slide">
    <aside v-if="center.open" :id="panelId" class="panel" role="dialog" aria-label="알림 센터">
      <header>
        <h2>알림 센터</h2>
        <button ref="closeButton" type="button" aria-label="닫기" @click="close">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 1l12 12M13 1L1 13" /></svg>
        </button>
      </header>

      <div v-if="center.loading" class="list">
        <div v-for="i in 2" :key="i" class="item sk-card"><Sk w="48px" h="48px" /><div><Sk w="60%" h="16px" /><Sk h="12px" /><Sk w="80%" h="12px" /></div></div>
      </div>
      <LoadFail v-else-if="center.failed" plain :error="center.error" @retry="center.load()" />
      <div v-else-if="!center.items.length" class="empty">
        <svg width="40" height="40" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8a5 5 0 0 1 10 0c0 4 1.5 5.5 1.5 5.5h-13S5 12 5 8zM8.2 16.5a2 2 0 0 0 3.6 0" /></svg>
        <p>{{ center.server ? '알림이 없습니다' : '새 알림이 없습니다' }}</p>
      </div>
      <TransitionGroup v-else name="cards" tag="div" class="list">
        <template v-for="r in rows" :key="r.key">
          <p v-if="r.day" class="day">{{ r.day }}</p>
          <article v-else class="item" :class="[r.n.kind, { unread: r.n.unread }]">
            <span class="icon" :class="r.n.kind ? 'nc-warn' : 'nc-unlinked'" aria-hidden="true">
              <svg v-if="r.n.kind" width="30" height="28" viewBox="0 0 52 48"><path class="nc-tri" d="M26 3.5c1.600 0 3 .8 3.800 2.200l19.600 34c1.700 3-.4 6.800-3.900 6.800h-39c-3.500 0-5.600-3.800-3.900-6.800l19.600-34C23 4.300 24.400 3.500 26 3.500z" /><path class="nc-bang" d="M26 17v13" /><circle class="nc-bang-dot" cx="26" cy="37.500" r="2.600" /></svg>
              <svg v-else width="30" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6" /></svg>
            </span>
            <div class="text">
              <div class="head"><b>{{ r.n.title }}<small v-if="center.server" class="nc-read-state">{{ r.n.read ? '읽음' : '읽지 않음' }}</small></b><time v-if="r.n.time" :datetime="r.n.createdAt">{{ r.n.time }}</time></div>
              <p>{{ line(r.n) }}</p>
              <ul v-if="r.n.more.length" class="more"><li v-for="m in r.n.more" :key="m">{{ m }}</li></ul>
              <button type="button" class="act" :disabled="center.processing" @click="go(r.n)">{{ r.n.action }}<svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1l5 5-5 5" /></svg></button>
              <p v-if="r.message" class="nc-entry-message" role="status">{{ r.message }}</p>
            </div>
          </article>
        </template>
      </TransitionGroup>
      <footer v-if="center.server && !center.failed && (center.hasMore || center.updating || center.error)" class="nc-page">
        <LoadFail v-if="center.error" plain :error="center.error" @retry="center.load()" />
        <span v-else-if="center.updating" role="status">불러오는 중</span>
        <button v-if="center.hasMore" type="button" :disabled="center.updating || center.processing" @click="center.loadMore()">이전 알림 더 보기</button>
      </footer>
    </aside>
  </Transition>
</template>

<style scoped>
.nc-page { display: grid; gap: var(--space-8); padding: var(--space-12) var(--space-16); color: var(--text-secondary); font-size: var(--font-13); }
.nc-page button { height: var(--btn-h-sm); border-radius: var(--radius-10); background: var(--surface-card); border: 1px solid var(--border-line); color: var(--action-primary); }
.nc-page button:active { transform: scale(var(--press-scale)); }
.nc-entry-message { color: var(--text-sub-strong); }
.nc-read-state { display: inline-block; margin-left: var(--space-8); color: var(--text-secondary); font-size: var(--font-12); font-weight: 500; }
.scrim { position: fixed; inset: 0; z-index: 20; }
/* 판은 반쯤 비치는 볼록한 면(옆 메뉴의 물방울과 같은 재질). 안의 카드는 읽기 좋게 불투명한 흰 면으로 둔다 */
.panel { position: fixed; top: 84px; right: 24px; max-height: calc(100vh - 108px); width: 448px; max-width: calc(100vw - 32px); z-index: 21; border-radius: 32px; display: flex; flex-direction: column;
  background: linear-gradient(180deg, rgba(240, 248, 243, 0.78), rgba(205, 226, 214, 0.7)); backdrop-filter: blur(22px) saturate(1.7); -webkit-backdrop-filter: blur(22px) saturate(1.7);
  border: 1px solid rgba(255, 255, 255, 0.9);
  box-shadow: inset 0 1.5px 0 #fff, inset 0 -18px 24px -16px rgba(131, 162, 219, 0.22), inset 0 0 0 1px rgba(131, 162, 219, 0.08), 0 28px 56px -14px rgba(15, 50, 34, 0.38), 0 4px 10px rgba(15, 50, 34, 0.1); }
header { display: flex; align-items: center; justify-content: space-between; padding: 22px 24px 12px; }
h2 { font-size: 22px; font-weight: 700; }
header button { width: 34px; height: 34px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.9); background: rgba(255, 255, 255, 0.7); box-shadow: inset 0 1px 0 #fff, 0 4px 10px -3px rgba(15, 50, 34, 0.25); display: grid; place-items: center; }
header button:hover { background: var(--soft); }
.list { position: relative; overflow-y: auto; overflow-x: hidden; padding: 4px 16px 18px; display: flex; flex-direction: column; gap: 12px; }
.day { font-size: 14px; font-weight: 700; color: var(--gray); padding: 4px 8px 0; }
.empty { margin: 40px auto 56px; color: var(--gray); display: grid; justify-items: center; gap: 12px; }

/* 카드는 흰 면. 색은 아이콘과, 아직 안 읽은 일탈의 테두리에만 쓴다 */
.item { position: relative; display: grid; grid-template-columns: 48px 1fr; gap: 14px; padding: 16px; border-radius: 20px; background: var(--card); border: 1.5px solid transparent; box-shadow: 0 6px 14px -6px rgba(15, 50, 34, 0.18); transition: border-color 0.18s ease, box-shadow 0.22s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1); }
/* 카드에 올리면 그 종류의 색으로 테두리가 켜지고 살짝 떠오른다 */
.item.deviation:hover, .item.deviation:focus-within { border-color: var(--danger); box-shadow: 0 0 0 4px rgba(240, 68, 82, 0.12), 0 12px 22px -8px rgba(240, 68, 82, 0.3); transform: translateY(-2px); }
.item.trend:hover, .item.trend:focus-within { border-color: var(--accent); box-shadow: 0 0 0 4px rgba(232, 184, 74, 0.18), 0 12px 22px -8px rgba(200, 150, 30, 0.3); transform: translateY(-2px); }
/* 아직 안 읽은 것은 제목 앞의 작은 점으로 알린다 */
.item.unread .head b::before { content: ''; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--danger); margin-right: 8px; vertical-align: 2px; }
.icon { display: grid; place-items: center; align-self: start; padding-top: 2px; }
.icon svg { width: 46px; height: auto; }
.head { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
.head b { font-size: 16px; }
time { font-size: 14px; color: var(--mid); white-space: nowrap; }
.text p { font-size: 13px; line-height: 1.55; margin: 6px 0 0; color: var(--gray); }
.more { margin: 10px 0 0; padding: 8px 0 0; list-style: none; border-top: 1px solid var(--line); display: grid; gap: 2px; font-size: 14px; color: var(--mid); }
.act { margin: 14px 0 0 auto; display: flex; gap: 16px; align-items: center; height: 34px; padding: 0 14px 0 16px; border-radius: 17px; transition: background 0.18s ease, color 0.18s ease, box-shadow 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); border: 1px solid var(--primary); background: var(--card); color: var(--primary); font-size: 15px; font-weight: 700; }
.act svg { transition: transform 0.2s ease; }
.item.unread .act { background: var(--primary); color: #fff; }
/* 단추에 올리면 초록으로 차오르고, 초록 둘레가 켜지고, 꺾쇠가 앞으로 나간다 */
.act:hover, .act:focus-visible { background: var(--primary); color: #fff; box-shadow: 0 0 0 4px rgba(131, 162, 219, 0.18), 0 8px 16px -6px rgba(131, 162, 219, 0.5); transform: translateY(-1px); outline: none; }
.act:hover svg, .act:focus-visible svg { transform: translateX(3px); }
.act:active { transform: scale(0.97); }
@media (prefers-reduced-motion: reduce) { .act, .act svg { transition: none; } }
.sk-card > div { display: grid; gap: 10px; }

.cards-move, .cards-enter-active, .cards-leave-active { transition: transform 0.28s ease, opacity 0.2s ease; }
.cards-leave-active { position: absolute; left: 16px; right: 16px; }
.cards-enter-from, .cards-leave-to { opacity: 0; transform: translateX(40px); }
.slide-enter-active { transition: transform 0.46s cubic-bezier(0.32, 1.08, 0.48, 1), opacity 0.2s ease; transform-origin: top right; }
.slide-leave-active { transition: transform 0.18s ease, opacity 0.18s ease; transform-origin: top right; }
.slide-enter-from, .slide-leave-to { transform: translateY(-6px) scale(0.96); opacity: 0; }
@media (prefers-reduced-motion: reduce) { .cards-move, .cards-enter-active, .cards-leave-active, .slide-enter-active, .slide-leave-active { transition: none; } }
/* 참고 그림의 유리 카드처럼: 짙은 서리 판 위에 반투명 칸, 둥근 아이콘 칸, 알약 단추 */
.panel { width: 460px; border-radius: 44px; border: 0; color: #fff; background: linear-gradient(150deg, #191f28 25%, #59647e 100%); backdrop-filter: none; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.5), 0 0 0 9px rgba(255, 255, 255, 0.35), 0 34px 60px -20px rgba(40, 50, 65, 0.6); }
header { padding: 26px 28px 12px; }
h2 { font-size: 24px; font-weight: 500; }
header button { width: 44px; height: 44px; border: 1px solid rgba(255, 255, 255, 0.45); background: rgba(255, 255, 255, 0.08); color: #fff; box-shadow: none; }
header button:hover { background: rgba(255, 255, 255, 0.2); }
.day { color: rgba(255, 255, 255, 0.7); font-weight: 500; padding-left: 12px; }
.empty { color: rgba(255, 255, 255, 0.8); }
.list { padding: 4px 18px 22px; }
.item { grid-template-columns: 60px 1fr; padding: 18px; border-radius: 30px; background: rgba(255, 255, 255, 0.13); border: 1px solid rgba(255, 255, 255, 0.28); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25); color: #fff; }
.item.deviation:hover, .item.deviation:focus-within, .item.trend:hover, .item.trend:focus-within { border-color: rgba(255, 255, 255, 0.75); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3); background: rgba(255, 255, 255, 0.2); transform: none; }
.icon { width: 60px; height: 60px; border-radius: 20px; background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.3); padding: 0; }
.icon svg { width: 34px; }
.item.unread.deviation .icon { background: rgba(197, 74, 61, 0.9); border-color: rgba(255, 255, 255, 0.5); }
.head b { font-size: 18px; font-weight: 500; }
time { color: rgba(255, 255, 255, 0.65); }
.text p { font-size: 15px; color: rgba(255, 255, 255, 0.85); }
.more { border-top-color: rgba(255, 255, 255, 0.2); color: rgba(255, 255, 255, 0.7); }
.item.unread .head b::before { background: #ffb4a6; box-shadow: 0 0 0 4px rgba(255, 180, 166, 0.25); }
.act, .item.unread .act { height: 40px; padding: 0 18px 0 20px; border-radius: 20px; border: 1px solid rgba(255, 255, 255, 0.5); background: rgba(255, 255, 255, 0.18); color: #fff; font-weight: 500; }
.item.unread .act { background: #fff; color: #333c4a; border-color: #fff; }
.act:hover, .act:focus-visible { background: #fff; color: #333c4a; box-shadow: none; transform: none; }
/* 밝고 단순한 판, 노란 강조 */
.panel { width: 420px; border-radius: 30px; color: var(--ink); background: #fff; box-shadow: 0 0 0 1px rgba(25, 31, 40, 0.06), 0 30px 60px -24px rgba(45, 55, 80, 0.45); }
header { padding: 22px 24px 8px; }
h2 { font-size: 20px; font-weight: 500; }
header button { width: 36px; height: 36px; border: 1px solid rgba(25, 31, 40, 0.12); background: #fff; color: var(--ink); }
header button:hover { background: #f2f4f6; }
.day { color: var(--mid); font-size: 13px; font-weight: 500; padding: 8px 8px 0; }
.empty { color: var(--gray); }
.list { padding: 0 16px 16px; gap: 0; }
.item { grid-template-columns: 44px 1fr; gap: 14px; padding: 16px 8px; border-radius: 0; background: none; border: 0; border-top: 1px solid rgba(25, 31, 40, 0.07); box-shadow: none; color: var(--ink); }
.day + .item { border-top: 0; }
.item.deviation:hover, .item.deviation:focus-within, .item.trend:hover, .item.trend:focus-within { background: #fafaf7; border-color: rgba(25, 31, 40, 0.07); box-shadow: none; }
.icon { width: 44px; height: 44px; border-radius: 50%; background: #fbefc4; border: 0; }
.icon svg { width: 24px; }
.icon svg path, .icon svg circle { stroke: #dd7d02; } .icon svg circle { fill: #dd7d02; }
.item.unread.deviation .icon { background: #ffc342; border: 0; }
.item.unread.deviation .icon svg path { stroke: #191f28; } .item.unread.deviation .icon svg circle { fill: #191f28; stroke: #191f28; }
.head b { font-size: 16px; font-weight: 500; }
time { color: var(--mid); font-size: 13px; }
.text p { font-size: 14px; color: var(--gray); margin-top: 2px; }
.more { border-top-color: rgba(25, 31, 40, 0.07); color: var(--mid); }
.item.unread .head b::before { background: #ffc342; box-shadow: none; }
.act, .item.unread .act { height: 34px; margin-top: 10px; padding: 0 14px 0 16px; border-radius: 17px; border: 1px solid rgba(25, 31, 40, 0.14); background: #fff; color: var(--ink); font-size: 14px; font-weight: 500; }
.item.unread .act { background: #ffc342; border-color: #ffc342; color: #191f28; }
.act:hover, .act:focus-visible { background: #ffc342; border-color: #ffc342; color: #191f28; }
/* ---- 원래 디자인: 옅은 판 위의 흰 카드. 일탈은 빨강, 이상 추세는 노랑으로 고정 ---- */
.panel { width: 448px; background: #eef0f4; border-radius: 30px; box-shadow: 0 0 0 1px rgba(25, 31, 40, 0.08), 0 30px 60px -24px rgba(45, 55, 80, 0.5); }
.list { padding: 4px 16px 18px; gap: 12px; }
.day { padding: 4px 8px 0; }
.item, .day + .item { grid-template-columns: 48px 1fr; gap: 14px; padding: 16px; border-radius: 22px; background: #fff; border: 1.5px solid transparent; box-shadow: 0 6px 14px -8px rgba(45, 55, 80, 0.3); transition: border-color 0.18s ease, box-shadow 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
.item.deviation { --k: #f04452; --k-soft: rgba(240, 68, 82, 0.14); --k-ink: #fff; }
.item.trend { --k: #ffc342; --k-soft: rgba(242, 201, 76, 0.3); --k-ink: #191f28; }
.item.deviation:hover, .item.deviation:focus-within, .item.trend:hover, .item.trend:focus-within { background: #fff; border-color: var(--k); box-shadow: 0 0 0 4px var(--k-soft), 0 12px 22px -10px rgba(45, 55, 80, 0.35); transform: translateY(-2px); }
.icon, .item.unread.deviation .icon { width: 48px; height: 48px; border-radius: 50%; background: var(--k); border: 0; }
.item.trend .icon { background: none; border-radius: 0; }
.icon svg { width: 26px; }
.item.trend .icon svg { width: 48px; }
.item.deviation .icon svg path, .item.unread.deviation .icon svg path { stroke: #fff; } .item.deviation .icon svg circle, .item.unread.deviation .icon svg circle { fill: #fff; stroke: #fff; }
.item.trend .icon svg path:first-child { fill: #ffc342; stroke: none; }
.item.trend .icon svg path:not(:first-child) { stroke: #191f28; } .item.trend .icon svg circle { fill: #191f28; stroke: #191f28; }
.item.unread .head b::before { background: var(--k); }
.act, .item.unread .act { border: 1.5px solid var(--k); background: #fff; color: #191f28; }
.item.unread .act { background: var(--k); color: var(--k-ink); }
.act:hover, .act:focus-visible { background: var(--k); border-color: var(--k); color: var(--k-ink); box-shadow: 0 0 0 4px var(--k-soft); }
/* 알림 창과 같은 결. 세모 느낌표가 수율 일탈은 빨강, 이상 추세는 노랑 */
.icon.nc-warn, .item.unread.deviation .icon.nc-warn, .item.trend .icon.nc-warn { width: 48px; height: 48px; border-radius: 16px; border: 0; background: rgba(240, 68, 82, 0.12); }
.item.trend .icon.nc-warn { background: rgba(255, 195, 66, 0.22); }
.icon.nc-warn svg, .item.trend .icon.nc-warn svg { width: 30px; height: 28px; }
.item .icon.nc-warn svg path.nc-tri { fill: #f04452; stroke: none; }
.item.trend .icon.nc-warn svg path.nc-tri { fill: #ffc342; stroke: none; }
.item .icon.nc-warn svg path.nc-bang { fill: none; stroke: #fff; stroke-width: 4.500; stroke-linecap: round; }
.item .icon.nc-warn svg circle.nc-bang-dot { fill: #fff; stroke: none; }
.item.trend .icon.nc-warn svg path.nc-bang { stroke: #191f28; }
.item.trend .icon.nc-warn svg circle.nc-bang-dot { fill: #191f28; }
.icon.nc-unlinked { background: var(--surface-muted); color: var(--text-secondary); }
.icon.nc-unlinked svg path { stroke: currentColor; fill: none; }
/* 카드(.item)는 뒤에 쌓인 층이 움직임을 다시 켜므로, 움직임 줄이기 설정은 맨 끝에서 같은 무게의 선택자로 끈다. 올릴 때 단추의 화살표가 옆으로 옮겨 앉는 것도 여기서 없앤다 */
@media (prefers-reduced-motion: reduce) {
  .item, .day + .item { transition: none; }
  .item.deviation:hover, .item.deviation:focus-within, .item.trend:hover, .item.trend:focus-within, .act:hover svg, .act:focus-visible svg { transform: none; }
}
</style>
