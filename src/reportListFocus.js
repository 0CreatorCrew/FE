export function createReportListFocus(identity) {
  let pending = identity, busy = false
  return {
    take(groups, resolve) {
      if (!pending || busy) return null
      const row = resolve(groups, pending)
      if (row) busy = true
      return row
    },
    complete(scrolled) { if (scrolled) pending = null; busy = false },
  }
}
