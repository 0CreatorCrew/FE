<script setup>
// 가운데 뜨는 작은 알림 창. 아이콘, 제목, 한 줄 설명, 단추 둘.
// 수율 일탈은 배치에, 보고서 알림은 해당 제출 건에 연결한다.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { auth, AUTH_STATE } from '../auth'
import { captureNotificationNavigation } from '../notificationNavigation'
import { alarm as processAlarm, alarmTarget } from '../alarm'
import AlarmMail from './AlarmMail.vue'
import { askChartReplay } from '../chartReplay'
import { generalNotice } from '../notificationPresentation'

const props = defineProps({ source: { type: Object, default: () => processAlarm }, review: Boolean })
const item = computed(() => props.source.item)
const documentNotice = computed(() => props.source.server || props.review || !!item.value?.revision)
// 일반 알림은 종류별 한 줄 설명과 그림 움직임을 쓴다. 보완 요청은 검토 의견을 그대로 보인다
const general = computed(() => item.value?.revision ? null : generalNotice(item.value?.type))
// 일반 알림 창: 수율 알림과 보완 요청이 아닌 문서 알림. 사건 색을 물려받지 않고 파랑으로 보인다
const generalAlarm = computed(() => documentNotice.value && !item.value?.revision && (!props.source.server || !item.value?.kind))
const router = useRouter(), route = useRoute()
let mounted = true
onBeforeUnmount(() => { mounted = false })
const go = ref(null)
const batch = computed(() => String(item.value?.batch ?? item.value?.title.match(/\d+/)?.[0] ?? ''))
const yieldNow = computed(() => item.value?.yield ?? null)
const LIMIT = computed(() => item.value?.limit ?? null) // 제품마다 다른 하한. 알림이 같이 준다
// 그림과 숫자는 수율, 하한, 앞 배치 수율이 다 있을 때만 그린다. 하나라도 없으면 알림의 글만 보인다
const full = computed(() => !documentNotice.value && yieldNow.value != null && LIMIT.value != null && item.value?.recent?.length >= 4)
// 서버 알림 가운데 하한에 못 미친 수율 일탈. 감지 당시 값(수율, 하한, 부족분)이 같이 오면 글 대신 숫자 둘을 나란히 보인다
const serverYield = computed(() => {
  const detail = props.source.server ? item.value?.yieldDetail : null
  const values = detail ? [detail.yieldPct, detail.yieldLowerLimit, detail.shortfall].map(Number) : []
  return detail && [detail.yieldPct, detail.yieldLowerLimit, detail.shortfall].every((value) => value != null) && values.every(Number.isFinite) && values[2] > 0 ? { process: detail.processName ?? '공정', now: values[0], limit: values[1], gap: values[2] } : null
})
// 그래프 다시 펴기는 도착한 곳이 수율 대시보드일 때만 청한다(보고서로 가는 알림이면 떠나는 그래프가 한 번 더 펴지지 않게)
const onYieldDashboard = () => /\/monitoring$/.test(router.currentRoute.value.path)
async function open() {
  const request = item.value, isDocument = documentNotice.value
  if (!request) return
  if (props.source.server) {
    const navigation = captureNotificationNavigation(api, router, auth, route, () => mounted && props.source.active && props.source.item?.id === request.id, AUTH_STATE.READY)
    await props.source.visit(request, navigation)
    if (onYieldDashboard()) askChartReplay()
    return
  }
  if (isDocument && !(await props.source.visit(request))) return
  if (!isDocument) void props.source.close()
  await router.push(alarmTarget(request, props.review))
  if (onYieldDashboard()) askChartReplay()
}

const box = ref(null)
// 포커스가 어디에 있든 Esc로 닫는다. Tab은 창 안의 단추 둘 사이에서만 돈다
function onKey(e) {
  if (e.key === 'Escape') return props.source.close()
  if (e.key !== 'Tab') return
  const stops = [...(box.value?.querySelectorAll('button') ?? [])].filter((button) => !button.disabled)
  if (!stops.length) return
  const at = stops.indexOf(document.activeElement)
  e.preventDefault()
  stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus()
}
let previousFocus = null
watch(() => item.value?.id, async (id, before) => {
  window.removeEventListener('keydown', onKey)
  if (!id) {
    await nextTick()
    if (mounted && !item.value && before && props.source.active !== false) {
      const target = previousFocus?.isConnected && previousFocus !== document.body ? previousFocus : document.querySelector(props.source.server ? 'button[aria-controls="server-notification-panel"]' : '[data-qa-notice-trigger]')
      target?.focus()
    }
    return
  }
  if (!before) previousFocus = document.activeElement
  window.addEventListener('keydown', onKey)
  await nextTick()
  if (mounted && item.value?.id === id) go.value?.focus()
}, { immediate: true })
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Transition name="alarm">
    <div v-if="item" class="veil" :class="[generalAlarm ? null : item.kind, { 'alarm-unlinked': generalAlarm, 'alarm-revision': item.revision }]" @click.self="props.source.close()">
      <section ref="box" class="box" role="alertdialog" aria-modal="true" aria-labelledby="alarm-head" aria-describedby="alarm-text">
        <!-- 그림: 봉투가 열리고 쪽지가 올라온다. 수율 알림은 떨어지는 그래프, 일반 알림은 문서나 돋보기 -->
        <div class="alarm-art"><AlarmMail :key="item.id" :request="full ? undefined : { ...item, kind: generalAlarm ? null : item.kind ?? 'deviation', category: documentNotice && (generalAlarm || item.revision) ? item.category ?? 'report' : 'yield', motion: general?.motion ?? null }" :value="yieldNow" :limit="LIMIT" :recent="item.recent" /></div>
        <h2 id="alarm-head">{{ source.server ? item.popupTitle : documentNotice ? item.title : `Batch ${batch} 수율 일탈` }}</h2>
        <!-- 수율 일탈은 숫자 둘을 나란히: 이번 수율과 하한, 그리고 얼마나 낮은지 -->
        <div v-if="!documentNotice && full" id="alarm-text" class="alarm-nums num">
          <p class="now"><small>타정 수율</small><b>{{ yieldNow.toFixed(3) }}</b></p>
          <i aria-hidden="true"></i>
          <p><small>하한</small><b>{{ LIMIT.toFixed(3) }}</b></p>
          <span class="alarm-gap">하한보다 {{ (LIMIT - yieldNow).toFixed(3) }} 낮음</span>
        </div>
        <div v-else-if="serverYield" id="alarm-text" class="alarm-nums num">
          <p class="now"><small>{{ serverYield.process }} 수율</small><b>{{ serverYield.now.toFixed(3) }}</b></p>
          <i aria-hidden="true"></i>
          <p><small>하한</small><b>{{ serverYield.limit.toFixed(3) }}</b></p>
          <span class="alarm-gap">하한보다 {{ serverYield.gap.toFixed(3) }} 낮음</span>
        </div>
        <p v-else-if="!general" id="alarm-text" class="text num">{{ item.text }}</p>
        <!-- 일반 알림은 어느 배치의 어떤 문서인지를 수율 알림의 숫자 칸과 같은 모양으로 보인다 -->
        <div v-if="generalAlarm" :id="general ? 'alarm-text' : undefined" class="alarm-nums alarm-info num">
          <p><small>배치</small><b>{{ source.server ? `Batch ${item.target.batchNo}` : `Code ${item.code}, Batch ${item.batch}` }}</b></p>
          <i aria-hidden="true"></i>
          <p><small>문서번호</small><b>{{ item.docNo || '기록 없음' }}</b></p>
          <span v-if="general" class="alarm-gap">{{ general.brief }}</span>
        </div>
        <p v-else-if="source.server" class="alarm-identity num">Batch {{ item.target.batchNo }}<template v-if="item.target.processName"> / {{ item.target.processName }}</template></p>
        <p v-else-if="documentNotice" class="alarm-identity num">Code {{ item.code }}, Batch {{ item.batch }}<br>{{ item.docNo }}</p>
        <p v-if="source.server && source.message(item.id)" class="alarm-entry-message" role="status">{{ source.message(item.id) }}</p>
        <div class="acts">
          <button type="button" class="later" :disabled="source.processing" @click="props.source.close()">나중에 보기</button>
          <button ref="go" type="button" class="go" :disabled="source.processing" @click="open"><span>{{ documentNotice ? item.frontAction ?? '지금 확인하기' : '지금 확인하기' }}</span><svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M4 9h10M10 5l4 4-4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
/* 가운데 뜨는 작은 창: 작은 그림, 제목, 한 줄 설명, 단추 둘. 단추 모양은 모든 알림이 같고 그림의 색만 알림마다 다르다 */
.veil { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: var(--space-24); background: color-mix(in srgb, var(--text-primary) 55%, transparent); --tone: var(--status-danger); --tone-strong: var(--status-danger-strong); }
.veil.trend { --tone: var(--status-warn); --tone-strong: var(--status-warn-text); }
.veil.alarm-unlinked, .veil.alarm-revision { --tone: var(--action-primary); --tone-strong: var(--action-primary-pressed); }
.box { width: min(calc(var(--space-24) * 19), 100%); max-height: calc(100dvh - var(--space-24) * 2); overflow-x: hidden; overflow-y: auto; padding: var(--space-24) var(--space-20) var(--space-20); border-radius: var(--radius-24); background: var(--surface-card); box-shadow: 0 var(--space-24) calc(var(--space-24) * 2) calc(var(--space-12) * -1) color-mix(in srgb, var(--text-primary) 40%, transparent); text-align: center; }
.alarm-art { position: relative; height: calc(var(--space-24) * 11); margin: calc(var(--space-24) * -1) calc(var(--space-20) * -1) var(--space-20); display: grid; place-items: center; overflow: hidden; background: linear-gradient(180deg, color-mix(in srgb, var(--tone) 7%, var(--surface-muted)), var(--surface-card)); }
.box h2 { margin: 0; font-size: var(--font-24); font-weight: 700; line-height: 1.35; color: var(--text-primary); overflow-wrap: anywhere; }
.text { white-space: pre-wrap; overflow-wrap: anywhere; max-height: calc(var(--space-24) * 6); overflow-y: auto; margin: var(--space-8) 0 0; font-size: var(--font-18); line-height: 1.5; color: var(--text-sub-strong); }
.alarm-identity { margin-top: var(--space-8); color: var(--text-secondary); font-size: var(--font-13); line-height: 1.6; overflow-wrap: anywhere; }
.alarm-entry-message { color: var(--status-danger-strong); font-size: var(--font-14); }
.alarm-nums { margin-top: var(--space-16); display: grid; grid-template-columns: 1fr 1px 1fr; align-items: center; row-gap: var(--space-12); padding: var(--space-12) var(--space-8); border-radius: var(--radius-16); background: var(--surface-muted); }
.alarm-nums p { margin: 0; display: grid; gap: var(--space-4); justify-items: center; }
.alarm-nums small { font-size: var(--font-13); font-weight: 500; color: var(--text-secondary); }
.alarm-nums b { font-size: var(--font-28); font-weight: 700; line-height: 1.2; color: var(--text-primary); }
.alarm-nums p.now b { color: var(--tone-strong); }
.alarm-nums > i { width: 1px; height: var(--btn-h-sm); background: var(--border-line); }
.alarm-gap { grid-column: 1 / -1; justify-self: center; padding: var(--space-4) var(--space-12); border-radius: var(--radius-8); background: color-mix(in srgb, var(--tone) 14%, transparent); color: var(--tone-strong); font-size: var(--font-14); font-weight: 700; }
/* 일반 알림의 정보 칸: 이름은 왼쪽, 값은 오른쪽에 한 줄씩 */
.alarm-nums.alarm-info { grid-template-columns: minmax(0, 1fr); row-gap: var(--space-8); padding: var(--space-12) var(--space-16); }
.alarm-nums.alarm-info p { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-12); }
.alarm-nums.alarm-info b { font-size: var(--font-16); font-weight: 600; text-align: right; overflow-wrap: anywhere; }
.alarm-nums.alarm-info > i { display: none; }
.alarm-nums.alarm-info .alarm-gap { margin-top: var(--space-4); }
.acts { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-8); margin-top: var(--space-24); }
.acts button { height: var(--btn-h-xl); border: 0; border-radius: var(--radius-16); font: inherit; font-size: var(--font-16); font-weight: 600; cursor: pointer; transition: transform 0.1s ease-in-out, background 0.2s var(--ease-out); }
.acts button:disabled { cursor: wait; opacity: 0.6; }
.acts button:active { transform: scale(var(--press-scale)); }
.acts button:focus-visible { outline: none; filter: brightness(0.94); }
.later { background: var(--surface-muted); color: var(--text-sub-strong); }
.later:hover { background: var(--action-neutral); }
/* 주 단추: 모양은 같고, 수율 일탈만 빨강, 나머지는 기준색 파랑 */
.go { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-4); background: var(--action-primary); color: var(--text-on-accent); }
.go:hover { background: var(--action-primary-pressed); }
.deviation .go { background: var(--status-danger); }
.deviation .go:hover { background: var(--status-danger-strong); }
.go svg { transition: transform 0.2s var(--ease-out); }
.go:hover svg { transform: translateX(var(--space-4)); }
/* 나타나고 사라지는 움직임. 이름이 템플릿의 name에만 나오므로 지울 때 조심한다 */
.alarm-enter-active, .alarm-leave-active { transition: opacity 0.2s ease; }
.alarm-enter-active .box { transition: transform 0.35s cubic-bezier(0.3, 1.4, 0.5, 1), opacity 0.2s ease; }
.alarm-leave-active .box { transition: transform 0.18s ease-in, opacity 0.18s ease-in; }
.alarm-enter-from, .alarm-leave-to { opacity: 0; }
.alarm-enter-from .box { transform: scale(0.9); opacity: 0; }
.alarm-leave-to .box { transform: scale(0.96); opacity: 0; }
@media (prefers-reduced-motion: reduce) { .alarm-enter-active .box, .alarm-leave-active .box, .go svg { transition: none; } .go:hover svg { transform: none; } }
</style>
