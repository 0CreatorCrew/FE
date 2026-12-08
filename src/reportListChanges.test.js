import { expect, it, vi } from 'vitest'
import { nextTick, watch } from 'vue'
import { createReportListChanges } from './reportListChanges'

it('작성 시작·저장·완료 성공만 목록을 무효화하고 중복 시작·실패는 갱신하지 않는다', async () => {
  const { version, after } = createReportListChanges(), reload = vi.fn(), stop = watch(version, reload)
  const successful = after(async value => value)
  for (const value of [{ created: true }, { revision: 1, status: 'draft' }, { revision: 2, status: 'completed' }]) {
    await successful(value); await nextTick()
  }
  expect(reload).toHaveBeenCalledTimes(3)
  for (const value of [null, undefined, { created: false }]) await successful(value)
  await expect(after(async () => { throw new Error('저장 실패') })()).rejects.toThrow('저장 실패')
  await nextTick(); expect(version.value).toBe(3); expect(reload).toHaveBeenCalledTimes(3)
  stop()
})

it('목록 갱신 이후 늦게 끝난 이전 조회가 새 문서 상태를 덮지 않는다', async () => {
  const { useLoad } = await import('./api'), pending = []
  const list = useLoad(() => new Promise(resolve => pending.push(resolve)))
  const changes = createReportListChanges(), stop = watch(changes.version, list.reload)
  await changes.after(async () => ({ revision: 1 }))(); await nextTick()
  pending[1]([{ status: '작성 완료' }]); await Promise.resolve()
  pending[0]([{ status: '작성 중' }]); await Promise.resolve()
  expect(list.data.value).toEqual([{ status: '작성 완료' }])
  expect(list.loading.value).toBe(false)
  stop()
})
