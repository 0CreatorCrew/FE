export const capaProcessRoutes = [
  { name: 'process-capa-report', path: '/reports/incidents/:incidentId([1-9]\\d*)/capa', component: () => import('./views/QaCapaReport.vue'), meta: { menu: 'reports', qa: false, capaQuery: true, capaFinalReport: true, processCapaQuery: 'capa' } },
  { name: 'process-capa-effectiveness', path: '/reports/incidents/:incidentId([1-9]\\d*)/evaluation', component: () => import('./views/QaCapaEvaluation.vue'), meta: { menu: 'reports', qa: false, capaQuery: true, processCapaQuery: 'effectiveness' } },
  { name: 'process-completion-report', path: '/reports/incidents/:incidentId([1-9]\\d*)/completion', component: () => import('./views/QaCompletionReport.vue'), meta: { menu: 'reports', qa: false, capaQuery: true, capaCompletionQuery: true, processCapaQuery: 'completion' } },
]
