<script setup>
// 공정 엔지니어가 배치를 골랐을 때의 단계 줄. 품질 화면과 같은 모양(왼쪽에 번호 원, 선, 제목, 상태 글, 오른쪽에 그 단계의 내용)이고,
// 단계는 생길 때마다 한 줄씩 늘어난다. 일탈 발생 줄에는 배치 요약이, RCA 줄에는 배치 카드의 분석 구역이 옮겨 와 붙는다
import { computed, provide, ref } from 'vue'
import { flow } from '../flow'
import { processStages, PROCESS_STAGE_TEXT } from '../processStages'

const props = defineProps({ batch: { type: Object, required: true } })
const stages = computed(() => processStages(props.batch.kind, flow))
// 배치 카드가 분석 구역을 이 자리로 옮겨 그린다
const rcaSlot = ref(null)
provide('processRailRca', rcaSlot)
const setRca = (el) => { rcaSlot.value = el }
</script>

<template>
  <div v-if="stages.length" class="prail" :aria-label="'Batch ' + batch.no + ' 업무 진행'">
    <section v-for="(stage, index) in stages" :key="stage.id" class="prail-stage" :class="stage.state" :aria-current="stage.state === 'current' ? 'step' : undefined">
      <div class="prail-track">
        <span class="prail-mark" aria-hidden="true">
          <svg v-if="stage.state === 'done'" width="12" height="10" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <b v-else class="num">{{ index + 1 }}</b>
        </span>
        <div class="prail-labels"><b>{{ stage.label }}</b><small v-if="stage.state === 'current'">{{ PROCESS_STAGE_TEXT[stage.state] }}</small></div>
      </div>
      <div v-if="stage.id === 'incident'" class="prail-content prail-body"><slot /></div>
      <div v-else-if="stage.id === 'rca'" :ref="setRca" class="prail-content"></div>
      <div v-else class="prail-content"></div>
    </section>
  </div>
  <slot v-else />
</template>

<style scoped>
.prail { grid-column: 1 / -1; display: grid; gap: var(--space-12); min-width: 0; }
/* 단계마다 옅은 틀로 영역을 나눈다. 지금 단계의 틀만 키 컬러의 옅은 파랑으로 켠다 */
.prail-stage { --stage-bg: var(--surface-sub); --gauge-bg: var(--stage-bg); }
.prail-stage.current { --stage-bg: color-mix(in srgb, var(--action-primary) 2.5%, var(--surface-card)); border-color: color-mix(in srgb, var(--action-primary) 18%, var(--border-line)); background: var(--stage-bg); }
.prail-stage { position: relative; display: grid; grid-template-columns: 184px minmax(0, 1fr); min-width: 0; padding: var(--space-20) var(--space-24); border: 1px solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-sub); animation: prail-in 0.4s var(--ease-out) both; }
@keyframes prail-in { from { opacity: 0; } }
.prail-body { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: var(--space-24) calc(var(--space-16) * 2); align-content: start; }
.prail-content { min-width: 0; }
/* 배치 카드의 '일탈 발생' 제목은 줄의 제목과 겹치므로 눈에만 감춘다(초점과 읽어 주기는 그대로) */
.prail-body :deep(.bcase-incident-title) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.prail-track { display: flex; gap: var(--space-8); align-items: flex-start; padding-top: var(--space-16); }
/* 다음 단계로 이어지는 선. 끝난 단계 아래는 파란 실선 */
.prail-stage:not(:last-child)::after { content: ''; position: absolute; left: calc(var(--space-24) + 13px); top: calc(var(--space-20) + var(--space-16) + 28px); bottom: calc(-1 * var(--space-12) - var(--space-20) - var(--space-16) - 1px); z-index: 1; border-left: 2px solid var(--action-primary); }
.prail-mark { position: relative; z-index: 1; width: 28px; height: 28px; flex: none; display: grid; place-items: center; border-radius: 50%; background: var(--action-primary); color: var(--text-on-accent); font-size: var(--font-13); }
.prail-mark b { font-weight: 700; line-height: 1; }
/* 지금 단계는 되풀이되는 움직임 없이 옅은 테 한 겹으로만 알린다 */
.prail-stage.current .prail-mark { box-shadow: 0 0 0 4px var(--action-primary-tint); }
.prail-labels { display: grid; gap: calc(var(--space-4) / 2); min-width: 0; padding-top: 3px; }
.prail-labels b { font-size: var(--font-17); font-weight: 500; line-height: normal; white-space: nowrap; }
.prail-labels small { font-size: var(--font-12); font-weight: 500; line-height: normal; white-space: nowrap; color: var(--text-sub-strong); }
.prail-stage.current .prail-labels { color: var(--action-primary-pressed); }
.prail-stage.current .prail-labels b { font-weight: 700; }
.prail-stage.current .prail-labels small { color: var(--action-primary-pressed); }
/* 좁은 화면에서는 단계 제목을 내용 위에 둔다 */
@media (max-width: 1000px) {
  .prail-stage { grid-template-columns: minmax(0, 1fr); gap: var(--space-12); }
  .prail-body { grid-template-columns: minmax(0, 1fr); }
  .prail-stage:not(:last-child)::after { display: none; }
}
@media (prefers-reduced-motion: reduce) { .prail-stage { animation: none; } }
</style>
