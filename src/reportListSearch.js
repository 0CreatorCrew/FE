import { readIncidentQuery } from './incidentQuery'

// The BE free-text search covers document/batch numbers, not the displayed product label.
export function createReportListSearch(read) {
  return async (value, options) => {
    const query = readIncidentQuery(value), code = /^code\s+(\d+)$/i.exec(query.q.trim())?.[1]
    if (code == null) return read(value, options)
    const conflict = query.product_code.length > 0 && !query.product_code.includes(code)
    const product_code = conflict ? query.product_code : [code]
    const result = await read({ ...query, q: '', product_code }, options)
    // Empty intersection must not become an empty API filter (which means all products).
    return conflict ? { ...result, items: [], total: 0 } : result
  }
}
