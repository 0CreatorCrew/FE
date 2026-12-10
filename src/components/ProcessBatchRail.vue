<script setup>
// 공정 엔지니어가 배치를 골랐을 때 왼쪽에 서는 단계 줄. 품질 화면의 단계 줄과 같은 네 단계와 같은 모양(번호 원, 선, 제목, 상태 글)이다
import { computed } from 'vue'
import { flow } from '../flow'
import { processStages, PROCESS_STAGE_TEXT } from '../processStages'

const props = defineProps({ batch: { type: Object, required: true } })
const stages = computed(() => processStages(props.batch.kind, flow))
</script>

<template>
  <div class="prail">
    <ol class="prail-steps" :aria-label="'Batch ' + batch.no + ' 업무 진행'">
      <li v-for="(stage, index) in stages" :key="stage.id" :class="stage.state" :aria-current="stage.state === 'current' ? 'step' : undefined">
        <span class="prail-mark" aria-hidden="true">
          <svg v-if="stage.state === 'done'" width="12" height="10" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <b v-else class="num">{{ index + 1 }}</b>
        </span>
        <div class="prail-labels"><b>{{ stage.label }}</b><small>{{ PROCESS_STAGE_TEXT[stage.state] }}</small></div>
      </li>
    </ol>
    <div class="prail-body"><slot /></div>
  </div>
</template>

<style scoped>
.prail { grid-column: 1 / -1; display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: var(--space-24); min-width: 0; }
.prail-body { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: var(--space-24) calc(var(--space-16) * 2); min-width: 0; align-content: start; }
.prail-steps { display: grid; align-content: start; gap: var(--space-24); margin: 0; padding: var(--space-4) 0 0; list-style: none; }
.prail-steps li { position: relative; display: flex; gap: var(--space-8); align-items: flex-start; }
/* 단계와 단계를 잇는 선. 끝난 단계 아래는 파란 실선, 나머지는 옅은 점선 */
.prail-steps li:not(:last-child)::after { content: ''; position: absolute; left: 13.5px; top: 28px; bottom: calc(-1 * var(--space-24)); border-left: 1px dashed var(--border-line); }
.prail-steps li.done:not(:last-child)::after { border-left: 2px solid var(--action-primary); left: 13px; }
.prail-mark { position: relative; z-index: 1; width: 28px; height: 28px; flex: none; display: grid; place-items: center; border-radius: 50%; background: var(--border-line); color: var(--text-secondary); font-size: var(--font-13); }
.prail-mark b { font-weight: 700; line-height: 1; }
.prail-steps li.done .prail-mark, .prail-steps li.current .prail-mark { background: var(--action-primary); color: var(--text-on-accent); }
/* 지금 단계는 되풀이되는 움직임 없이 옅은 테 한 겹으로만 알린다 */
.prail-steps li.current .prail-mark { box-shadow: 0 0 0 4px var(--action-primary-tint); }
.prail-labels { display: grid; gap: calc(var(--space-4) / 2); min-width: 0; padding-top: 3px; }
.prail-labels b { font-size: var(--font-17); font-weight: 500; line-height: normal; white-space: nowrap; }
.prail-labels small { font-size: var(--font-12); font-weight: 500; line-height: normal; white-space: nowrap; color: var(--text-sub-strong); }
.prail-steps li.current .prail-labels { color: var(--action-primary-pressed); }
.prail-steps li.current .prail-labels b { font-weight: 700; }
.prail-steps li.current .prail-labels small { color: var(--action-primary-pressed); }
.prail-steps li.wait, .prail-steps li.none, .prail-steps li.unknown { color: var(--text-secondary); }
.prail-steps li.wait small, .prail-steps li.none small, .prail-steps li.unknown small { color: var(--text-secondary); }
/* 좁은 화면에서는 단계 줄을 위로 올려 가로 한 줄로 둔다 */
@media (max-width: 1000px) {
  .prail { grid-template-columns: minmax(0, 1fr); gap: var(--space-16); }
  .prail-body { grid-template-columns: minmax(0, 1fr); }
  .prail-steps { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: var(--space-8); padding: 0; }
  .prail-steps li { flex-direction: column; gap: var(--space-4); }
  .prail-steps li:not(:last-child)::after, .prail-steps li.done:not(:last-child)::after { left: 32px; right: calc(-1 * var(--space-8)); top: 13.5px; bottom: auto; border-left: 0; border-top: 1px dashed var(--border-line); }
  .prail-steps li.done:not(:last-child)::after { border-top: 2px solid var(--action-primary); top: 13px; }
  .prail-labels b { font-size: var(--font-14); white-space: normal; }
}
</style>
