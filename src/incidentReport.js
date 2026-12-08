import { reactive } from 'vue'
import { ROLE } from './role'
import { editorReportBody } from './reportDraftSource'
import { editReportRow } from './reportReview'

export const INCIDENT_FIELD = { SECTION: 4, KEY: '초기 원인 추정 및 공정 영향' }
export const INCIDENT_STORAGE_KEY = 'yield-incident-reports'
export const incidentIdentity = report => ({ code: String(report.code), batch: String(report.batch), docNo: report.docNo })
const keyOf = report => JSON.stringify(Object.values(incidentIdentity(report)))
const approvals = reactive({})
export const incidentIsApproved = report => !!report && approvals[keyOf(report)]?.approved === true
export function receiveIncidentStatus(report) {
  if (!report) return report
  const key = keyOf(report), revision = report.incidentRevision ?? 0, current = approvals[key]
  if (!current || revision > current.revision || revision === current.revision && (!current.approved || report.incidentApproved)) {
    approvals[key] = { revision, approved: report.incidentApproved === true }
  }
  return report
}
const copy = value => JSON.parse(JSON.stringify(value))
export const isIncidentRow = (section, key) => section === INCIDENT_FIELD.SECTION && key === INCIDENT_FIELD.KEY
export function incidentBody(report) {
  const body = editorReportBody(report)
  delete body.incidentRevision; delete body.incidentApproved
  return body
}
// 구성과 잠긴 값은 바이트 단위로 비교해 직접 이벤트·변조 요청도 거부한다.
export function applyIncidentEdits(original, input, actor, approved) {
  const base = incidentBody(original), edited = incidentBody(input), expected = copy(base)
  if (actor !== ROLE.PROCESS || approved) {
    if (JSON.stringify(base) !== JSON.stringify(edited)) throw new Error('잠긴 발생 보고서는 변경할 수 없습니다')
    return base
  }
  const row = expected.sections.find(s => s.no === INCIDENT_FIELD.SECTION)?.rows.find(r => r.k === INCIDENT_FIELD.KEY)
  const incoming = edited.sections?.find(s => s.no === INCIDENT_FIELD.SECTION)?.rows.find(r => r.k === INCIDENT_FIELD.KEY)
  if (!row || typeof incoming?.v !== 'string') throw new Error('발생 보고서 항목을 확인해 주세요')
  editReportRow(row, incoming.v, true)
  if (JSON.stringify(expected) !== JSON.stringify(edited)) throw new Error('잠긴 발생 보고서 항목과 구성은 변경할 수 없습니다')
  return expected
}
export function createIncidentReportStore(storage) {
  const read = () => {
    const records = JSON.parse(storage.getItem(INCIDENT_STORAGE_KEY) || '{}')
    if (!records || Array.isArray(records) || typeof records !== 'object' || !Object.entries(records).every(([key, r]) => r?.report && keyOf(r.report) === key && Number.isInteger(r.revision) && r.revision > 0 && typeof r.approved === 'boolean')) throw new Error('발생 보고서 저장본을 읽지 못했습니다')
    return records
  }
  return {
    get: report => copy(read()[keyOf(report)] ?? null),
    save(base, input, actor, approve = false) {
      if (actor !== ROLE.PROCESS) throw new Error('발생 보고서 작성 권한이 없습니다')
      const records = read(), key = keyOf(base), saved = records[key]
      if ((saved?.revision ?? 0) !== base.incidentRevision) throw new Error('발생 보고서 저장 버전이 변경됐습니다. 다시 불러와 주세요')
      if (saved?.approved || base.incidentApproved) throw new Error('승인한 발생 보고서는 읽기 전용입니다')
      const report = applyIncidentEdits(base, input, actor, false)
      const record = { report, revision: (saved?.revision ?? 0) + 1, approved: approve }
      storage.setItem(INCIDENT_STORAGE_KEY, JSON.stringify({ ...records, [key]: record }))
      return copy({ ...report, incidentRevision: record.revision, incidentApproved: approve })
    },
  }
}

// 승인 대기 중 중복 클릭을 막고, 화면·사건이 바뀌면 늦은 응답의 후속 동작을 버린다.
export function createIncidentActions(state, api, active, approved) {
  let saving = null
  async function persist() {
    if (saving) { await saving; return persist() }
    if (!active() || !state.dirty || state.report.incidentApproved) return state.report
    const input = copy(state.report), version = state.editVersion
    saving = api.saveIncidentReport(input)
    try {
      const result = await saving
      if (!active()) return null
      state.report.incidentRevision = result.incidentRevision
      if (version === state.editVersion) state.dirty = false
      state.error = ''
      return result
    } catch (error) { if (active()) state.error = error.message; throw error }
    finally { saving = null }
  }
  return {
    edit({ section, key, value }) {
      if (!active() || state.processing || state.report?.incidentApproved || !isIncidentRow(section, key)) return
      const row = state.report.sections.find(s => s.no === section)?.rows.find(r => r.k === key)
      if (!row || typeof value !== 'string' || row.v === value) return
      editReportRow(row, value, true); state.editVersion++; state.dirty = true
    },
    save: persist,
    async approve() {
      if (!active() || state.processing || !state.report || state.report.incidentApproved) return false
      state.processing = true
      try {
        await persist()
        if (!active()) return false
        const result = await api.approveIncidentReport(copy(state.report))
        if (!active()) return false
        state.report = result; state.dirty = false; state.error = ''
        await approved(result)
        return true
      } catch (error) { if (active()) state.error = error.message; return false }
      finally { if (active()) state.processing = false }
    },
  }
}
