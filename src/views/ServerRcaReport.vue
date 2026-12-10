<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { auth } from '../auth'
import { ROLE, role } from '../role'
import { useServerRcaReport } from '../useServerRcaReport'
import { canEditRcaReport, canSubmitRcaReport, canApproveRcaReport } from '../rcaReportData'
import { serverRcaReportBack, approvedRcaCapaTarget } from '../rcaReportNavigation'
import { rcaApprovalNotice, rcaApprovalCapaNotice } from '../rcaReportApproval'
import TopBar from '../components/TopBar.vue'
// 검토 의견 서버 API 연결 전까지 영역 숨김
// import QaReviewPanel from '../components/QaReviewPanel.vue'
import ReportEditor from '../components/ReportEditor.vue'

const route = useRoute(), router = useRouter(), editor = ref(null)
const { state, actions, session } = useServerRcaReport(route, router)
const editable = computed(() => !state.blocked && canEditRcaReport(state.report, session()))
const submittable = computed(() => !state.blocked && canSubmitRcaReport(state.report, session()))
const approvalTarget = computed(() => canApproveRcaReport(state.report, session()))
const approvable = computed(() => canApproveRcaReport(state.report, session()) && !state.blocked && !state.uncertain && !state.approving && !state.loading && !state.saving && !state.submitting && !state.capaChecking)
const back = computed(() => serverRcaReportBack(state.report, route, window.history.state, auth.user?.personId))
const approvalNotice = computed(() => rcaApprovalNotice(state))
const capaNotice = computed(() => rcaApprovalCapaNotice(state))
const capaTarget = computed(() => state.capaStatus === 'ready' && !state.loading && !state.approving && !state.capaChecking ? approvedRcaCapaTarget(state.report, state.capa, session(), back.value) : null)
const submit = () => actions.submit()
const save = () => actions.save().catch(() => {})
const focusMissing = item => { if (item.section && item.key) editor.value?.focusRow(item.section, item.key) }
onBeforeRouteLeave(actions.leave)
onBeforeRouteUpdate(actions.leave)
</script>

<template>
  <TopBar :crumbs="[back, { label: state.report ? `Code ${state.report.code}, Batch ${state.report.batch}` : 'RCA 보고서' }]" />
  <ReportEditor ref="editor" :key="state.report?.id ?? route.fullPath" :report="state.report" :actor="role.value" review-type="rca" managed :read-only="!editable" :status-label="state.report?.status" :busy="state.posting || state.blocked" :failed="!!state.loadError" :error="state.loadError" :validation-error="state.validationError" @retry="actions.reload" @edit-row="actions.edit">
    <template #header-actions>
      <template v-if="state.report && role.value === ROLE.PROCESS && ['RCA 보고서 작성 중', 'RCA 보고서 검토 중'].includes(state.report.serverRcaReport.status)">
        <button class="btn" type="button" :disabled="!editable || !state.dirty || state.saving || state.submitting || state.loading" @click="save">{{ state.saving ? '저장 중' : '저장' }}</button>
        <button class="btn primary" type="button" :disabled="!submittable || state.submitting || state.loading" @click="submit">{{ state.submitting ? '보내는 중' : '품질 담당자에게 보내기' }}</button>
      </template>
      <button v-if="role.value === ROLE.QUALITY && approvalTarget" class="btn primary" type="button" :disabled="!approvable" @click="actions.approve">{{ state.approving ? '승인 확인 중' : '승인하기' }}</button>
      <RouterLink v-if="capaTarget" class="btn" :to="capaTarget">CAPA 보고서 보기</RouterLink>
    </template>
    <!-- 검토 의견 서버 API 연결 후 복원
    <template v-if="state.report && role.value === ROLE.QUALITY" #toc-footer>
      <QaReviewPanel :state="{ comment: '', status: 'pending', processing: false, error: '' }" read-only>
        <small class="serverrca-review-unavailable">검토 의견 저장 기능은 아직 연결되지 않았습니다.</small>
      </QaReviewPanel>
    </template>
    -->
    <template #feedback>
      <p v-if="state.notice" role="status">{{ state.notice }}</p>
      <p v-if="approvalNotice" role="status">{{ approvalNotice }}</p>
      <p v-if="capaNotice" role="status">{{ capaNotice }}</p>
      <p v-if="state.dirty" role="status">미저장 입력이 있습니다. <button class="btn" type="button" :disabled="state.saving || state.submitting || state.loading" @click="actions.discard">입력 변경 취소</button></p>
      <p v-if="state.error" class="serverrca-error" role="alert">{{ state.error }} <button class="btn" type="button" :disabled="state.saving || state.submitting || state.approving || state.capaChecking || state.loading" @click="actions.reload">다시 불러오기</button></p>
      <ul v-if="state.missing.length" class="serverrca-missing" aria-label="제출 전 확인할 항목">
        <li v-for="(item, index) in state.missing" :key="index"><button v-if="editable && item.section" class="btn" type="button" @click="focusMissing(item)">{{ item.label }}</button><span v-else>{{ item.label }}</span></li>
      </ul>
    </template>
  </ReportEditor>
</template>

<style scoped>
.serverrca-review-unavailable { color: var(--text-secondary); font-size: var(--font-12); line-height: 1.6; }
.serverrca-error { color: var(--status-danger-strong); margin: 0 0 var(--space-16); }
.serverrca-missing { color: var(--text-secondary); margin: 0 0 var(--space-16); padding-left: var(--space-24); }
</style>
