<script setup>
import { formatCapaActionText } from '../capaActionText'
defineProps({ action: { type: Object, required: true }, kind: { type: String, required: true }, real: Boolean })
</script>

<template>
  <article class="ccdetail-box rca-analysis-card ccdetail-action">
    <header><h4>{{ kind }}</h4></header>
    <dl class="ccdetail-rows">
      <div><dt>조치 내용</dt><dd><b>{{ formatCapaActionText(action.content) }}</b></dd></div>
      <div><dt>적용 범위</dt><dd>{{ action.scope }}</dd></div>
      <div><dt>{{ real ? '연계 원인 / 위험' : '도출 이유' }}</dt><dd>{{ action.reason }}</dd></div>
    </dl>
  </article>
</template>

<style scoped src="../styles/qaCapaDetail.css"></style>
