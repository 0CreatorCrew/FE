<script setup>
import { computed, ref } from 'vue'
import { useRoute, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { auth } from '../auth'
import { ROLE, role } from '../role'
import { useServerRcaReport } from '../useServerRcaReport'
import { canEditRcaReport, canSubmitRcaReport } from '../rcaReportData'
import { serverRcaReportBack } from '../rcaReportNavigation'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

const route = useRoute(), editor = ref(null)
const { state, actions, session } = useServerRcaReport(route)
const editable = computed(() => !state.blocked && canEditRcaReport(state.report, session()))
const submittable = computed(() => !state.blocked && canSubmitRcaReport(state.report, session()))
const back = computed(() => serverRcaReportBack(state.report, route, window.history.state, auth.user?.personId))
const save = () => actions.save().catch(() => {})
const focusMissing = item => { if (item.section && item.key) editor.value?.focusRow(item.section, item.key) }
onBeforeRouteLeave(actions.leave)
onBeforeRouteUpdate(actions.leave)
</script>

<template>
  <TopBar :crumbs="[back, { label: state.report ? `Code ${state.report.code}, Batch ${state.report.batch}` : 'RCA 보고서' }]" />
  <ReportEditor ref="editor" :key="state.report?.id ?? route.fullPath" :report="state.report" :actor="role.value" review-type="rca" managed :read-only="!editable" :show-completeness="false" :busy="state.posting || state.blocked" :failed="!!state.loadError" :error="state.loadError" :validation-error="state.validationError" @retry="actions.reload" @edit-row="actions.edit">
    <template #header-actions>
      <template v-if="state.report && role.value === ROLE.PROCESS">
        <button class="btn" type="button" :disabled="!editable || !state.dirty || state.saving || state.submitting || state.loading" @click="save">{{ state.saving ? '저장 중' : '저장' }}</button>
        <button class="btn primary" type="button" :disabled="!submittable || state.submitting || state.loading" @click="actions.submit">{{ state.submitting ? '보내는 중' : '품질 담당자에게 보내기' }}</button>
      </template>
    </template>
    <template #feedback>
      <p v-if="state.notice" role="status">{{ state.notice }}</p>
      <p v-if="state.dirty" role="status">미저장 입력이 있습니다. <button class="btn" type="button" :disabled="state.saving || state.submitting || state.loading" @click="actions.discard">입력 변경 취소</button></p>
      <p v-if="state.error" class="serverrca-error" role="alert">{{ state.error }} <button class="btn" type="button" :disabled="state.saving || state.submitting || state.loading" @click="actions.reload">다시 불러오기</button></p>
      <ul v-if="state.missing.length" class="serverrca-missing" aria-label="제출 전 확인할 항목">
        <li v-for="(item, index) in state.missing" :key="index"><button v-if="editable && item.section" class="btn" type="button" @click="focusMissing(item)">{{ item.label }}</button><span v-else>{{ item.label }}</span></li>
      </ul>
    </template>
  </ReportEditor>
</template>

<style scoped>
.serverrca-error { color: var(--status-danger-strong); margin: 0 0 var(--space-16); }
.serverrca-missing { color: var(--text-secondary); margin: 0 0 var(--space-16); padding-left: var(--space-24); }
</style>
