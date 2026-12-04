import { createRouter, createWebHashHistory } from 'vue-router'

// 보고서 관리와 RCA 분석은 뒤의 PR에서 붙는다. 그때까지 준비 중 화면을 보여 준다.
const soon = () => import('./views/ComingSoon.vue')
const routes = [
  { path: '/', redirect: '/monitoring' },
  { path: '/monitoring', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/monitoring/history', component: () => import('./views/Monitoring.vue'), meta: { menu: 'monitoring' } },
  { path: '/reports/:rest(.*)*', component: soon, meta: { menu: 'reports', title: '보고서 관리' } },
  { path: '/rca/:rest(.*)*', component: soon, meta: { menu: 'rca', title: 'RCA 분석' } },
  // 디자인 토큰과 공통 조각을 한 화면에서 확인한다
  { path: '/system', component: () => import('./views/DesignSystem.vue'), meta: { title: '디자인 시스템' } },
  { path: '/:rest(.*)*', redirect: '/monitoring' },
]

export default createRouter({ history: createWebHashHistory(), routes })
