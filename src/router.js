import { createRouter, createWebHashHistory } from 'vue-router'
import { flow } from './flow'

// 보고서 관리는 뒤의 PR에서 붙는다. 그때까지 준비 중 화면을 보여 준다.
const soon = () => import('./views/ComingSoon.vue')
const routes = [
  { path: '/', redirect: '/monitoring' },
  { path: '/monitoring', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/monitoring/history', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/reports/:rest(.*)*', component: soon, meta: { menu: 'reports', title: '보고서 관리' } },
  { path: '/rca', component: () => import('./views/RcaList.vue'), meta: { menu: 'rca' } },
  { path: '/rca/:batch(\\d+)', component: () => import('./views/Rca.vue'), meta: { menu: 'rca' } },
  { path: '/rca/:batch(\\d+)/sources/:tab?', component: () => import('./views/RcaSources.vue'), meta: { menu: 'rca', needs: 'analysed' } },
  // 디자인 토큰과 공통 조각을 한 화면에서 확인한다
  { path: '/system', component: () => import('./views/DesignSystem.vue'), meta: { title: '디자인 시스템' } },
  { path: '/:rest(.*)*', redirect: '/monitoring' },
]

const router = createRouter({ history: createWebHashHistory(), routes })
const KNOWN = [851] // 분석 결과 화면이 있는 배치
router.beforeEach((to) => {
  const batch = to.params.batch
  if (!batch) return true
  const home = '/rca/' + Number(batch)
  // 0851처럼 적은 주소는 숫자 주소로 바꿔 보낸다(화면들이 같은 번호를 보게)
  if (String(Number(batch)) !== batch) return to.fullPath.replace('/rca/' + batch, home)
  // 결과 화면이 없는 배치는 분석 기록(/rca/850)만 볼 수 있다. 근거 자료는 결과 화면이 있는 배치만
  if (!KNOWN.includes(Number(batch))) return to.path === home ? true : '/rca'
  // 발생 보고서를 승인해야 분석이 생기고, 분석이 끝나야 근거 자료가 생긴다
  if (!flow.confirmed) return '/rca'
  if (to.meta.needs && !flow[to.meta.needs]) return home
  return true
})
export default router
