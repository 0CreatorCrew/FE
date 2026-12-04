import { createRouter, createWebHashHistory } from 'vue-router'

// 화면은 뒤의 PR에서 하나씩 붙는다. 그때까지 세 메뉴는 준비 중 화면을 보여 준다.
const soon = () => import('./views/ComingSoon.vue')
const routes = [
  { path: '/', redirect: '/monitoring' },
  { path: '/monitoring', component: soon, meta: { menu: 'monitoring', title: '수율 대시보드' } },
  { path: '/reports', component: soon, meta: { menu: 'reports', title: '보고서 관리' } },
  { path: '/rca', component: soon, meta: { menu: 'rca', title: 'RCA 분석' } },
  // 디자인 토큰과 공통 조각을 한 화면에서 확인한다
  { path: '/system', component: () => import('./views/DesignSystem.vue'), meta: { title: '디자인 시스템' } },
  { path: '/:rest(.*)*', redirect: '/monitoring' },
]

export default createRouter({ history: createWebHashHistory(), routes })
