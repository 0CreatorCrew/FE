export const rcaReadRoutes = [false, true].flatMap(qa => {
  const path = `${qa ? '/qa' : ''}/rca/incidents/:incidentId([1-9]\\d*)`
  const meta = { menu: qa ? 'monitoring' : 'rca', qa, rcaIncident: true }
  return [
    { path, component: () => import('./views/Rca.vue'), meta },
    { path: path + '/sources/:tab?', component: () => import('./views/RcaSources.vue'), meta },
  ]
})
