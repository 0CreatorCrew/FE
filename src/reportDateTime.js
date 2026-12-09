export const REPORT_TIME_ZONE = 'Asia/Seoul'
export const REPORT_DATE_MISSING = '기록 없음'
const pad = value => String(value).padStart(2, '0')
const display = new Intl.DateTimeFormat('en-CA', { timeZone: REPORT_TIME_ZONE, calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
function calendarValid(year, month, day) {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
}
function normalized(value) {
  return value.replace(/^(\d{4})\.(\d{2})\.(\d{2})(?= |$)/, '$1-$2-$3')
    .replace(/^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일(?= |$)/, (_, y, m, d) => `${y}-${pad(m)}-${pad(d)}`)
}
function instant(value, naiveZone) {
  const match = normalized(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})?)?$/)
  if (!match) return null
  const [, y, m, d, h, min, sec, fraction, zone] = match, [year, month, day] = [y, m, d].map(Number)
  if (!calendarValid(year, month, day)) return null
  if (h === undefined) return { date: `${y}-${m}-${d}` }
  if (Number(h) > 23 || Number(min) > 59 || Number(sec ?? 0) > 59 || (!zone && naiveZone !== REPORT_TIME_ZONE) || zone === '-00:00') return null
  const offset = !zone ? '+09:00' : zone
  if (offset !== 'Z' && (Number(offset.slice(1, 3)) > 23 || Number(offset.slice(4)) > 59)) return null
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day); date.setUTCHours(Number(h), Number(min), Number(sec ?? 0), Number((fraction ?? '').padEnd(3, '0').slice(0, 3)))
  const minutes = offset === 'Z' ? 0 : (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4))) * (offset[0] === '-' ? -1 : 1)
  return { at: date.getTime() - minutes * 60000 }
}
// BE core/timezone.py는 tz 없는 DB datetime을 KST 벽시계 값으로 정의한다. 원본은 변경하지 않는다.
export function reportDateTime(value, { naiveZone = REPORT_TIME_ZONE } = {}) {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? { at: value } : typeof value === 'string' ? instant(value.trim(), naiveZone) : null
  if (!parsed) return REPORT_DATE_MISSING
  if (parsed.date) return parsed.date
  const at = new Date(parsed.at)
  if (!Number.isFinite(at.getTime())) return REPORT_DATE_MISSING
  const parts = Object.fromEntries(display.formatToParts(at).map(part => [part.type, part.value]))
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`
}
export const reportDatePeriod = (start, end) => `${reportDateTime(start)} ~ ${reportDateTime(end)}`

function periodField(source) {
  const parts = source.split(/\s*~\s*/)
  if (parts.length !== 2) return null
  const start = reportDateField(parts[0]), date = start.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
  let end = parts[1], short = false
  if (date && /^\d{2}\.\d{2} /.test(end)) { end = `${date.slice(0, 4)}.${end}`; short = true }
  else if (date && /^\d{2}:/.test(end)) { end = `${date} ${end}`; short = true }
  const shown = reportDateField(end)
  return `${start} ~ ${short && shown.slice(0, 10) < date ? REPORT_DATE_MISSING : shown}`
}

// 날짜 필드의 기존 PDF/탭 저장 형식만 처리한다. 주석·조치 ID는 보존하고 일반 본문은 호출하지 않는다.
export function reportDateField(value) {
  if (typeof value !== 'string' || !value.trim() || value === REPORT_DATE_MISSING) return reportDateTime(value)
  return value.split('\n').map(line => {
    const prefix = line.match(/^(?:(?:CA|PA)-R\d+-\d+:\s*|평가 승인:\s*)/)?.[0] ?? ''
    const source = line.slice(prefix.length).trim(), direct = reportDateTime(source)
    if (direct !== REPORT_DATE_MISSING) return prefix + direct
    const period = periodField(source)
    if (period !== null) return prefix + period
    let date = '', found = false, invalid = false
    const token = /(?<![\w:+.-])(?:\d{4}(?:-\d{2}-\d{2}|\.\d{2}\.\d{2}|년\s*\d{1,2}월\s*\d{1,2}일)(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?|\d{2}\.\d{2} \d{2}:\d{2}|\d{2}:\d{2}(?::\d{2})?)(?![\w:+-])/g
    const text = source.replace(token, match => {
      const expanded = /^\d{2}\.\d{2} /.test(match) && date ? `${date.slice(0, 4)}.${match}` : /^\d{2}:/.test(match) && date ? `${date} ${match}` : match
      const result = reportDateTime(expanded); found = true
      if (result === REPORT_DATE_MISSING || date && /^\d{2}(?:\.|:)/.test(match) && result.slice(0, 10) < date) invalid = true
      else date = result.slice(0, 10)
      return result
    })
    return prefix + (found && !invalid && !/[TZ]|[+-]\d{2}:\d{2}/.test(text) ? text : REPORT_DATE_MISSING)
  }).join('\n')
}
