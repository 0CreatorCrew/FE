import { REAL_REPORT_QUERY } from './reportQueryConfig'
import { createRouter, createWebHashHistory } from 'vue-router'
import { flow } from './flow'
import { auth } from './auth'
import { role, roleInfo, LOGIN_PATH, ROLE_SELECTION, roleRedirect } from './role'

const routes = [
  ...['/reports', '/qa/reports'].map(path => ({ path: path + '/incidents/:incidentId(\\d+)/:kind(incident|rca|capa|completion)', component: () => import('./views/ReportQueryBoundary.vue'), meta: { menu: 'reports', qa: path.startsWith('/qa/'), serverReport: true } })),
  { path: LOGIN_PATH, component: () => import('./views/RoleSelection.vue') },
  { path: ROLE_SELECTION, redirect: LOGIN_PATH },
  { path: '/', redirect: '/monitoring' },
  { path: '/monitoring', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/monitoring/history', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/reports', component: () => REAL_REPORT_QUERY ? import('./views/IncidentReportList.vue') : import('./views/ReportList.vue'), meta: { menu: 'reports' } },
  { path: '/reports/:batch(\\d+)', component: () => import('./views/IncidentReport.vue'), meta: { menu: 'reports' } },
  { path: '/reports/:batch(\\d+)/rca', component: () => import('./views/RcaReport.vue'), meta: { menu: 'reports', needs: 'analysed' } },
  { path: '/rca', component: () => import('./views/RcaList.vue'), meta: { menu: 'rca' } },
  { path: '/rca/:batch(\\d+)', component: () => import('./views/Rca.vue'), meta: { menu: 'rca' } },
  { path: '/rca/:batch(\\d+)/sources/:tab?', component: () => import('./views/RcaSources.vue'), meta: { menu: 'rca', needs: 'analysed' } },
  { path: '/qa/reports', component: () => REAL_REPORT_QUERY ? import('./views/IncidentReportList.vue') : import('./views/QaReportList.vue'), meta: { menu: 'reports', qa: true } },
  ...['', '/incident', '/evidence'].map((suffix) => ({
    path: '/qa/reports/:code(\\d+)/:batch(\\d+)/:docNo/:submission' + suffix,
    component: () => import('./views/QaReport.vue'),
    meta: { menu: 'reports', qa: true, incident: suffix === '/incident', evidence: suffix === '/evidence' },
  })),
  { path: '/qa/monitoring', component: () => import('./views/QaMonitoring.vue'), meta: { menu: 'monitoring', qa: true } },
  { path: '/qa/monitoring/history', component: () => import('./views/QaMonitoring.vue'), meta: { menu: 'monitoring', qa: true } },
  { path: '/qa/capa', component: () => import('./views/QaCapa.vue'), meta: { menu: 'capa', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission', component: () => import('./views/QaCapa.vue'), meta: { menu: 'capa', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission/evaluation/:runId', component: () => import('./views/QaCapaEvaluation.vue'), meta: { menu: 'capa', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission/report/:runId/:resultId/:evaluationRevision(\\d+)', component: () => import('./views/QaCapaReport.vue'), meta: { menu: 'reports', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission/report/:runId/:resultId/:evaluationRevision(\\d+)/completion/:capaRevision(\\d+)', component: () => import('./views/QaCompletionReport.vue'), meta: { menu: 'reports', qa: true } },
  { path: '/qa', redirect: '/qa/reports' },
  { path: '/qa/:rest(.*)*', component: () => import('./views/NotFound.vue'), meta: { missing: true } },
  // 옛 주소. 조사 보고서는 보고서 관리 아래에 있다
  { path: '/rca/:batch(\\d+)/report', redirect: (to) => `/reports/${to.params.batch}/rca` },
  // 디자인 토큰과 공통 조각을 한 화면에서 확인한다
  { path: '/system', component: () => import('./views/DesignSystem.vue'), meta: { title: '디자인 시스템' } },
  // 없는 주소는 다른 화면으로 보내지 않고 없다고 알린다
  { path: '/:rest(.*)*', component: () => import('./views/NotFound.vue'), meta: { missing: true } },
]

const router = createRouter({ history: createWebHashHistory(), routes })
const KNOWN = [851] // 분석 결과 화면과 보고서 화면이 있는 배치
router.beforeEach(async (to) => {
  await auth.ensure()
  if (auth.reloading) return false
  const redirect = roleRedirect(role.value, to)
  if (redirect) return redirect
  // 없는 주소의 404 화면은 로그인한 역할의 것으로 본다(윗줄의 종이 그 역할의 알림을 연다)
  if (to.meta.missing) to.meta.qa = roleInfo(role.value)?.qa ?? false
  if (to.meta.qa) return true // 제출본 유무는 API 조회로 구분한다. 역할 권한 검사가 아니다
  const batch = to.params.batch
  if (!batch) return true
  const no = Number(batch)
  // 0851처럼 적은 주소는 숫자 주소로 바꿔 보낸다(화면들이 같은 번호를 보게)
  if (String(no) !== batch) return to.fullPath.replace('/' + batch, '/' + no)
  const home = '/rca/' + no
  if (to.meta.menu === 'reports') {
    // 보고서 화면은 결과 화면이 있는 배치만. 조사 보고서는 분석이 끝나야 생긴다(그 전에는 분석 화면이나 발생 보고서로)
    if (!KNOWN.includes(no)) return '/reports'
    if (to.meta.needs && !flow[to.meta.needs]) return flow.confirmed ? home : '/reports/' + no
    return true
  }
  // 결과 화면이 없는 배치는 분석 기록(/rca/850)만 볼 수 있다. 근거 자료는 결과 화면이 있는 배치만
  if (!KNOWN.includes(no)) return to.path === home ? true : '/rca'
  // 발생 보고서를 승인해야 분석이 생기고, 분석이 끝나야 근거 자료가 생긴다
  if (!flow.confirmed) return '/rca'
  if (to.meta.needs && !flow[to.meta.needs]) return home
  return true
})
export default router
