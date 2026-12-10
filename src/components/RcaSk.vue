<script setup>
// RCA 분석 화면의 결과(RcaPanel detail)와 같은 자리의 스켈레톤: 제목, 원인 후보 세 칸, 그래프 여섯 칸, 6M 세 칸, 5 Whys 두 칸.
import Sk from './Sk.vue'
</script>

<template>
  <div class="rsk" aria-hidden="true">
    <div class="rsk-row"><Sk w="92px" h="26px" /></div>
    <Sk w="76px" h="20px" />
    <div class="rsk-g3">
      <div v-for="i in 3" :key="i" class="rsk-box rsk-cause"><Sk w="44px" h="30px" /><div><Sk w="120px" h="18px" /><Sk w="150px" h="13px" /></div><Sk w="70px" h="34px" /></div>
    </div>
    <Sk class="rsk-gap" w="110px" h="20px" />
    <div class="rsk-g3">
      <div v-for="i in 6" :key="i" class="rsk-box rsk-chart"><div class="rsk-row"><Sk w="96px" h="18px" /><Sk w="56px" h="18px" /></div><Sk h="110px" /></div>
    </div>
    <Sk class="rsk-gap" w="40px" h="20px" />
    <div class="rsk-g3">
      <div v-for="i in 3" :key="i" class="rsk-box rsk-pad"><Sk w="40px" h="14px" /><Sk w="150px" h="18px" /><Sk w="190px" h="13px" /></div>
    </div>
    <Sk class="rsk-gap" w="70px" h="20px" />
    <div class="rsk-g2">
      <div v-for="i in 2" :key="i" class="rsk-box rsk-pad"><Sk w="160px" h="22px" /><Sk v-for="j in 4" :key="j" h="40px" /></div>
    </div>
  </div>
</template>

<style scoped>
.rsk { display: grid; gap: 12px; padding: 20px; border-radius: 16px; background: #f5f7fb; border: 1px solid #e3e9f3; }
.rsk-row { display: flex; align-items: center; justify-content: space-between; min-height: 44px; }
.rsk-gap { margin-top: 16px; }
.rsk-g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; }
.rsk-g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.rsk-box { border-radius: 14px; background: #fff; border: 1px solid #e9ebef; }
.rsk-cause { height: 80px; padding: 0 20px 0 14px; display: flex; align-items: center; gap: 12px; }
.rsk-cause > div { display: grid; gap: 8px; margin-right: auto; }
.rsk-chart { padding: 6px 16px 14px; }
.rsk-chart .rsk-row { min-height: 34px; }
.rsk-pad { padding: 16px 18px; display: grid; gap: 10px; }
@media (max-width: 1100px) { .rsk-g3, .rsk-g2 { grid-template-columns: 1fr; } }
</style>
