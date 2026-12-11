import { hasActualBatchRecord } from './demoCurrentBatch'
import { incidentReportRows } from './incidentReports'
import { qaReportListRows } from './qaReportListPresentation'
import { reportListDocumentTargets } from './reportListDocumentTargets'
import { reviewKey } from './reviews'
import { SIDEBAR_MENU } from './sidebarHistory'

export function sidebarBatchRecords(runs, code, mode) {
  return runs
    .filter((run) => !run.filler && !run.history && (mode === 'server' ? run.live === true : run.batches.some((batch) => batch.state !== 'done')))
    .flatMap((run) =>
      run.batches
        .filter(
          (batch) =>
            !batch.filler &&
            !batch.demoCurrent &&
            !batch.placeholder &&
            !(mode === 'mock' && batch.state === 'planned') &&
            (hasActualBatchRecord(batch) || batch.state === 'running'),
        )
        .map((batch) => ({
          menu: SIDEBAR_MENU.MONITORING,
          ref: `${mode}:batch:${code}:${batch.no}`,
          key: JSON.stringify([
            mode,
            'batch',
            String(code),
            String(run.id ?? run.from),
            String(batch.no),
            batch.serverState ?? batch.state,
            batch.yield,
            batch.incidentId ?? null,
          ]),
        })),
    )
}
export function sidebarReportRecords(rows, mode, opened = null) {
  return rows
    .filter((row) => !opened || opened.has(row.id))
    .flatMap((row) =>
      row.documents
        .filter((doc) => doc.action?.to && doc.number && doc.number !== '기록 없음')
        .map((doc) => ({
          menu: SIDEBAR_MENU.REPORTS,
          ref: `${mode}:case:${row.incident?.incidentId ?? row.id}`,
          key: JSON.stringify([mode, 'document', row.id, doc.id, doc.number, doc.status, doc.sidebarRevision ?? null]),
          documentNo: doc.number,
          documentId: doc.id,
          capa: (doc.reference?.kind ?? doc.sidebarKind) === 'capa',
        })),
    )
}
export function sidebarCaseEvidence(value, real) {
  const id = value?.incident_id ?? value?.report?.incident_id
  const identity = value?.identity ?? value?.source?.identity
  return {
    ref: real ? (Number.isSafeInteger(id) ? `server:case:${id}` : null) : identity ? `mock:case:${reviewKey(identity)}` : null,
    documentNo: value?.capa_no ?? value?.report?.capa_no ?? value?.report?.docNo,
    documentId: real ? null : value?.key,
  }
}

async function incidents(api, signal, owner) {
  let offset = 0,
    total = 0
  const items = []
  do {
    signal?.throwIfAborted()
    const page = await api.incidents({ limit: 100, offset }, { signal })
    if (page.offset !== offset || (!page.items.length && page.total > offset)) throw new Error('전체 문서 목록을 확인하지 못했습니다')
    items.push(...page.items)
    total = page.total
    offset += page.limit
  } while (offset < total)
  return reportListDocumentTargets(incidentReportRows({ items }, {}, owner?.personId, true), { owner, path: '/qa/reports' })
}
export async function readSidebarCatalog(api, { realYield, realReports, signal, owner }) {
  const result = {}
  const outcomes = await Promise.allSettled([
    realYield
      ? api
          .yieldProducts({ signal })
          .then(async (products) =>
            (await Promise.all(Object.keys(products).map(async (code) => sidebarBatchRecords(await api.monitoring({ code, signal }), code, 'server')))).flat(),
          )
      : api.monitoring().then((data) => Object.entries(data.products).flatMap(([code, product]) => sidebarBatchRecords(product.runs, code, 'mock'))),
    realReports ? incidents(api, signal, owner) : api.qaReports().then((groups) => qaReportListRows(groups, {})),
  ])
  if (outcomes[0].status === 'fulfilled') result.monitoring = outcomes[0].value
  if (outcomes[1].status === 'fulfilled') {
    const records = sidebarReportRecords(outcomes[1].value, realReports ? 'server' : 'mock')
    result.reports = records
    result.capa = records.filter((item) => item.capa).map((item) => ({ ...item, menu: SIDEBAR_MENU.CAPA, key: 'capa:' + item.key }))
  }
  if (!Object.keys(result).length) throw outcomes[0].reason
  return result
}
