import { ref } from 'vue'

export function createReportListChanges() {
  const version = ref(0)
  const invalidate = () => { version.value++ }
  const after = action => async (...args) => {
    const result = await action(...args)
    if (result != null && result.created !== false) invalidate()
    return result
  }
  return { version, invalidate, after }
}
export const reportListChanges = createReportListChanges()
