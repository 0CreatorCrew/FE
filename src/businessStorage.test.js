import { expect, it } from 'vitest'
import { createBusinessStorage } from './businessStorage'

it('실제 사용자별 저장 영역은 기존 mock·다른 사용자 값을 읽거나 지우지 않는다', () => {
  const values = new Map([['yield-rca-drafts', 'legacy']])
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) }
  const first = createBusinessStorage(storage, true, '7'), second = createBusinessStorage(storage, true, '8')
  first.setItem('yield-rca-drafts', 'first')
  expect(second.getItem('yield-rca-drafts')).toBeNull()
  second.setItem('yield-rca-drafts', 'second')
  first.setItem('yield-rca-drafts', 'late-first')
  expect(second.getItem('yield-rca-drafts')).toBe('second')
  second.removeItem('yield-rca-drafts')
  expect(first.getItem('yield-rca-drafts')).toBe('late-first')
  expect(values.get('yield-rca-drafts')).toBe('legacy')
  expect(createBusinessStorage(storage, false).getItem('yield-rca-drafts')).toBe('legacy')
})
