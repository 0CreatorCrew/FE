<script setup>
import RcaList from './RcaList.vue'
import { qaCapaList } from '../useQaCapaList'
</script>

<template>
  <RcaList title="CAPA 관리" :source="qaCapaList" />
</template>
