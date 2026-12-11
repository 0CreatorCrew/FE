import { REAL_REPORT_QUERY } from './reportQueryConfig'
import { createRouter, createWebHashHistory } from 'vue-router'
import { capaProcessRoutes } from './capaProcessRoutes'
import { rcaReadRoutes } from './rcaReadRoutes'
import { createRouteGuard, finalRoleGuard } from './routeGuard'
import { flow } from './flow'
import { REAL_INCIDENT_REPORT } from './incidentReportConfig'
import { auth, authRouteBlocked } from './auth'
import { role, LOGIN_PATH, ROLE_SELECTION } from './role'
import { welcoming } from './welcome'
import { nextVisit } from './entrance'

const routes = [
  ...rcaReadRoutes,
  ...capaProcessRoutes,
  ...[false, true].map(qa => ({ path: `${qa ? '/qa' : ''}/capa/incidents/:incidentId([1-9]\\d*)/analysis`, component: () => import('./views/ServerCapaAnalysis.vue'), meta: { menu: qa ? 'capa' : 'monitoring', qa, capaAnalysis: true } })),
  ...['/reports', '/qa/reports'].map(path => ({ path: path + '/incidents/:incidentId(\\d+)/incident', component: () => import('./views/IncidentReport.vue'), meta: { menu: 'reports', qa: path.startsWith('/qa/'), serverIncident: true } })),
  ...['/reports', '/qa/reports'].map(path => ({ path: path + '/incidents/:incidentId(\\d+)/:kind(rca|capa|completion)', component: () => import('./views/ReportQueryBoundary.vue'), meta: { menu: 'reports', qa: path.startsWith('/qa/'), serverReport: true } })),
  { path: LOGIN_PATH, component: () => import('./views/RoleSelection.vue') },
  { path: ROLE_SELECTION, redirect: LOGIN_PATH },
  { path: '/', redirect: '/monitoring' },
  { path: '/monitoring', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/monitoring/history', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/reports', component: () => REAL_REPORT_QUERY ? import('./views/IncidentReportList.vue') : import('./views/ReportList.vue'), meta: { menu: 'reports' } },
  { path: '/reports/:batch(\\d+)', component: () => import('./views/IncidentReport.vue'), meta: { menu: 'reports', incidentDetail: true } },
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
  { path: '/qa/capa/incidents/:incidentId(\\d+)/evaluation', component: () => import('./views/QaCapaEvaluation.vue'), meta: { menu: 'capa', qa: true, capaQuery: true } },
  { path: '/qa/capa/incidents/:incidentId(\\d+)/report', component: () => import('./views/QaCapaReport.vue'), meta: { menu: 'reports', qa: true, capaQuery: true, capaFinalReport: true } },
  { path: '/qa/capa/incidents/:incidentId(\\d+)/completion', component: () => import('./views/QaCompletionReport.vue'), meta: { menu: 'reports', qa: true, capaQuery: true, capaCompletionQuery: true } },
  { path: '/qa/capa', component: () => import('./views/QaCapaList.vue'), meta: { menu: 'capa', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission', component: () => import('./views/QaCapa.vue'), meta: { menu: 'capa', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission/evaluation/:runId', component: () => import('./views/QaCapaEvaluation.vue'), meta: { menu: 'capa', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission/report/:runId/:resultId/:evaluationRevision(\\d+)', component: () => import('./views/QaCapaReport.vue'), meta: { menu: 'reports', qa: true } },
  { path: '/qa/capa/:code(\\d+)/:batch(\\d+)/:docNo/:submission/report/:runId/:resultId/:evaluationRevision(\\d+)/completion/:capaRevision(\\d+)', component: () => import('./views/QaCompletionReport.vue'), meta: { menu: 'reports', qa: true } },
  { path: '/qa', redirect: '/qa/reports' },
  { path: '/qa/:rest(.*)*', component: () => import('./views/NotFound.vue'), meta: { missing: true } },
  // 옛 주소. 조사 보고서는 보고서 관리 아래에 있다
  { path: '/rca/:batch(\\d+)/report', redirect: (to) => `/reports/${to.params.batch}/rca` },
  // 디자인 토큰과 공통 조각을 한 화면에서 확인한다
  { path: '/qa/system', component: () => import('./views/DesignSystem.vue'), meta: { title: '디자인 시스템', qa: true } },
  { path: '/system', component: () => import('./views/DesignSystem.vue'), meta: { title: '디자인 시스템' } },
  // 없는 주소는 다른 화면으로 보내지 않고 없다고 알린다
  { path: '/:rest(.*)*', component: () => import('./views/NotFound.vue'), meta: { missing: true } },
]

// 다른 화면으로 옮기면 맨 위에서 시작한다(앞 화면에서 내려 둔 자리가 남아 새 화면이 중간부터 보이던 것을 막는다).
// 뒤로 가기는 떠날 때의 자리로 돌아가고, 같은 화면에서 고른 값만 바뀔 때(배치 선택, 근거 자료의 탭)는 자리를 그대로 둔다
const page = (route) => route.params.tab ? route.path.slice(0, route.path.lastIndexOf('/')) : route.path
const scrollBehavior = (to, from, saved) => {
  // 배치 상세가 자료를 받은 뒤 해당 영역으로 스크롤한다.
  if (['/monitoring', '/monitoring/history'].includes(to.path) && (window.history.state?.processApprovalRcaFocus || /\/reports\/incidents\/\d+\/rca$/.test(from.path))) return false
  return saved ?? (page(to) !== page(from) ? { top: 0, left: 0 } : false)
}
const router = createRouter({ history: createWebHashHistory(), routes, scrollBehavior })
const processGuard = createRouteGuard(role, flow, async no => {
  const { api } = await import('./api')
  return api.processRcaAccess(no)
}, REAL_INCIDENT_REPORT)
// 화면(주소의 길)이 바뀌면 들어오는 움직임을 다시 한 번 허락한다. 같은 화면 안의 주소 변화(검색어 등)는 세지 않는다
router.afterEach((to, from) => { if (to.path !== from.path) nextVisit() })
router.beforeEach(async to => {
  await auth.ensure()
  if (authRouteBlocked(auth)) return false
  // 로그인 직후 명찰로 맞이하는 동안에는 로그인 화면에 머문다(welcome.js)
  return welcoming.value && to.path === LOGIN_PATH ? true : processGuard(to)
})
// 역할은 지연 로딩 중에도 바뀔 수 있으므로 경로 확정 직전에 다시 확인한다.
const resolveRole = finalRoleGuard(role)
router.beforeResolve(to => authRouteBlocked(auth) ? false : welcoming.value && to.path === LOGIN_PATH ? true : resolveRole(to))
export default router
