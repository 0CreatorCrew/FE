<script setup>
// 디자인 토큰과 공통 조각을 한 화면에서 확인한다. 피그마의 디자인 시스템 페이지와 견줘 볼 때 쓴다.
import TopBar from '../components/TopBar.vue'
import Sk from '../components/Sk.vue'
import LoadFail from '../components/LoadFail.vue'
import { reactive, ref } from 'vue'
import Alarm from '../components/Alarm.vue'
import { NOTIFICATION_PREVIEWS, notificationPreviewItem } from '../notificationPreview'
import { toast } from '../toast'

const preview = reactive({ active: true, server: true, processing: false, item: null,
  close() { this.item = null }, message() { return '' } })
function showNotification(index, server) {
  preview.server = server
  preview.item = notificationPreviewItem(index, server)
}
const COLORS = ['--action-primary', '--text-primary', '--text-secondary', '--text-tertiary', '--bg-canvas', '--surface-card', '--surface-muted', '--border-line', '--status-danger', '--status-warn', '--status-ok']
const RADII = ['--radius-8', '--radius-10', '--radius-12', '--radius-14', '--radius-16', '--radius-20', '--radius-24']
// 실패 안내 견본에 넣어 볼 코드. null은 코드가 없는 보통 오류, 0은 서버에 닿지 못함
const FAILS = [null, 0, 401, 403, 404, 429, 500, 503]
const fail = ref(null)
// 견본의 단추는 실제로 로그아웃하거나 화면을 떠나지 않게, 누른 것을 여기서 받아 알림 띠만 띄운다
function sample(event) {
  const button = event.target.closest('button')
  if (!button) return
  event.stopPropagation()
  toast.show('ok', button.textContent.trim())
}
const FONTS = ['--font-12', '--font-14', '--font-16', '--font-18', '--font-20', '--font-24', '--font-28']
</script>

<template>
  <TopBar :crumbs="[{ label: '디자인 시스템' }]" />
  <Alarm :source="preview" preview />
  <div class="dsys">
    <section class="card dsys-block">
      <h2>전면 알림</h2>
      <p>격리 견본입니다. 알림 읽음이나 업무 상태를 변경하지 않습니다.</p>
      <div v-for="(notice, index) in NOTIFICATION_PREVIEWS" :key="index" class="dsys-row">
        <span>{{ notice.title }}</span>
        <button type="button" class="btn small" @click="showNotification(index, false)">mock {{ index + 1 }}</button>
        <button type="button" class="btn small" @click="showNotification(index, true)">API {{ index + 1 }}</button>
      </div>
    </section>
    <section class="card dsys-block">
      <h2>단추</h2>
      <div class="dsys-row">
        <button class="btn primary btn-xl" type="button">56 / 16</button>
        <button class="btn primary btn-lg" type="button">48 / 14</button>
        <button class="btn primary" type="button">40 / 12</button>
        <button class="btn primary small" type="button">34 / 10</button>
      </div>
      <div class="dsys-row">
        <button class="btn primary" type="button">주요</button>
        <button class="btn tonal" type="button">보조</button>
        <button class="btn" type="button">기본</button>
        <button class="btn" type="button" disabled>못 누름</button>
      </div>
    </section>

    <section class="card dsys-block">
      <h2>칩과 상태</h2>
      <div class="dsys-row">
        <span class="chip">기본</span><span class="chip quiet">조용한</span><span class="chip dark">강조</span><span class="chip danger">위험</span><span class="chip ok">정상</span>
      </div>
      <div class="dsys-row">
        <span class="status draft">초안</span><span class="status review">검토 중</span>
      </div>
    </section>

    <section class="card dsys-block">
      <h2>색</h2>
      <ul class="dsys-swatches">
        <li v-for="c in COLORS" :key="c"><i :style="{ background: `var(${c})` }"></i><code>{{ c }}</code></li>
      </ul>
    </section>

    <section class="card dsys-block">
      <h2>모서리와 글자 크기</h2>
      <div class="dsys-row">
        <span v-for="r in RADII" :key="r" class="dsys-radius" :style="{ borderRadius: `var(${r})` }">{{ r.replace('--radius-', '') }}</span>
      </div>
      <div class="dsys-row dsys-fonts">
        <span v-for="f in FONTS" :key="f" :style="{ fontSize: `var(${f})` }">수율 {{ f.replace('--font-', '') }}</span>
      </div>
    </section>

    <section class="card dsys-block">
      <h2>스켈레톤</h2>
      <div class="dsys-sk"><Sk w="160px" h="20px" /><Sk w="72px" h="30px" shape="pill" /><Sk w="48px" h="48px" shape="circle" /><Sk w="105px" h="40px" /></div>
      <Sk h="64px" />
    </section>

    <section class="card dsys-block">
      <h2>실패 화면과 토스트</h2>
      <div class="dsys-row" aria-label="실패 코드">
        <button v-for="c in FAILS" :key="String(c)" type="button" class="btn small" :aria-pressed="fail === c" @click="fail = c">{{ c ?? '보통' }}</button>
      </div>
      <div class="dsys-fails" @click.capture="sample">
        <LoadFail :error="fail == null ? null : { status: fail, message: '서버에 닿지 못했습니다' }" />
        <LoadFail plain :error="fail == null ? null : { status: fail, message: '서버에 닿지 못했습니다' }" />
      </div>
      <div class="dsys-row">
        <button class="btn" type="button" @click="toast.show('ok', '저장했습니다')">토스트 띄우기</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dsys-sk { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-12); }
.dsys { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: var(--space-16); padding-bottom: var(--space-24); }
.dsys-block { display: grid; gap: var(--space-16); align-content: start; padding: var(--space-24); }
.dsys-block h2 { margin: 0; font-size: var(--font-18); font-weight: 700; color: var(--text-primary); }
.dsys-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-12); }
.dsys-swatches { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--space-8); }
.dsys-swatches li { display: flex; align-items: center; gap: var(--space-8); font-size: var(--font-12); color: var(--text-secondary); }
.dsys-swatches i { width: 28px; height: 28px; border-radius: var(--radius-8); box-shadow: inset 0 0 0 1px var(--border-line); flex: none; }
.dsys-radius { width: 56px; height: 56px; display: grid; place-items: center; background: var(--surface-muted); font-size: var(--font-12); color: var(--text-secondary); }
.dsys-fonts { align-items: baseline; color: var(--text-primary); }
</style>
