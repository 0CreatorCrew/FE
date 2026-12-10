<script setup>
// RCA 분석 결과(RcaPanel)와 같은 자리, 같은 크기의 스켈레톤: 제목, 원인 후보 한 줄, 그래프 여섯 칸, 6M 세 칸, 5 Whys 한 칸.
import Sk from './Sk.vue'
</script>

<template>
  <div class="rsk" role="status" aria-label="분석 결과 불러오는 중">
    <div class="rsk-top"><Sk w="80px" h="28px" /></div>
    <Sk class="rsk-h near" w="76px" h="24px" />
    <div class="rsk-box rsk-cause"><Sk w="44px" h="30px" /><div><Sk w="min(180px, 100%)" h="20px" /><Sk w="min(320px, 100%)" h="16px" /></div></div>
    <div class="rsk-top far"><Sk w="95px" h="24px" /><Sk w="160px" h="21px" /></div>
    <div class="rsk-g3">
      <div v-for="i in 6" :key="i" class="rsk-chart"><Sk w="120px" h="20px" /><Sk h="133px" /></div>
    </div>
    <div class="rsk-top far"><Sk w="62px" h="24px" /><Sk w="240px" h="44px" /></div>
    <Sk class="rsk-h far" w="40px" h="24px" />
    <div class="rsk-g3 rsk-six">
      <div v-for="i in 3" :key="i" class="rsk-box rsk-pad"><Sk w="64px" h="20px" /><Sk w="170px" h="20px" /><Sk w="210px" h="16px" /><Sk w="83px" h="17px" /></div>
    </div>
    <Sk class="rsk-h far" w="70px" h="24px" />
    <div class="rsk-box rsk-pad rsk-why"><Sk w="200px" h="24px" /><Sk v-for="j in 5" :key="j" h="33px" /></div>
  </div>
</template>

<style scoped>
/* 여백과 높이는 실제 결과 틀에서 잰 값이다(전체 1318). 조각 사이는 가까운 것 14, 먼 것 28 */
/* 좁은 폭에서 안의 조각 폭 합(302)이 틀을 버텨 화면이 넘치지 않게 줄어들 수 있게 한다 */
.rsk { min-width: 0; overflow: hidden; padding: var(--space-20); border-radius: var(--radius-16); background: var(--surface-sub); border: 1px solid var(--border-line); }
.rsk-top { display: flex; align-items: center; justify-content: space-between; gap: var(--space-12); min-width: 0; height: 44px; }
.rsk-top :deep(.sk) { flex: 0 1 auto; min-width: 0; }
.rsk-h.near, .rsk-h.far + .rsk-g3, .rsk-h.far + .rsk-box { margin-top: 14px; }
.rsk-h.near + .rsk-box { margin-top: 10px; }
.far { margin-top: 28px; }
.rsk-g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-12) var(--space-16); }
.rsk-box { box-sizing: border-box; border-radius: var(--radius-12); background: var(--surface-card); border: 1px solid var(--border-line); }
.rsk-cause { height: 80px; padding: var(--space-12) var(--space-20) var(--space-12) 14px; display: flex; align-items: center; gap: var(--space-12); }
.rsk-cause > div { display: grid; gap: var(--space-8); min-width: 0; flex: 1; }
.rsk :deep(.sk) { max-width: 100%; }
.rsk-chart { box-sizing: border-box; height: 183px; padding-top: 14px; display: grid; gap: var(--space-12); align-content: start; }
.rsk-pad { padding: var(--space-16) 18px; display: grid; gap: var(--space-8); align-content: start; }
.rsk-six .rsk-pad { height: 149px; }
.rsk-why { height: 301px; gap: var(--space-12); }
/* 폭 1100 이하에서 실제로 잰 높이: 원인 후보 92(글이 두 줄), 그래프 한 칸 176, 6M 한 칸 138 */
@media (max-width: 1100px) { .rsk-g3 { grid-template-columns: 1fr 1fr; } .rsk-six { grid-template-columns: 1fr; } .rsk-cause { height: 92px; } .rsk-chart { height: 176px; } .rsk-six .rsk-pad { height: 138px; } }
/* 좁은 폭에서는 글이 줄을 바꿔 실제 화면이 더 길다. 처음 방문에도 그만큼 자리를 잡아 둔다(폭 360에서 잰 1858, 폭 320에서 잰 2014) */
@media (max-width: 400px) { .rsk { min-height: 1858px; } }
@media (max-width: 340px) { .rsk { min-height: 2014px; } }
</style>
