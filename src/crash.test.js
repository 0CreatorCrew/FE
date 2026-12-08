import { describe, expect, it, vi } from 'vitest'
import { brokeWhileDrawing, insideView, isStaleChunk, reloadOnce, staleAction } from './crash'

const store = (init = {}) => ({
  data: { ...init },
  getItem(k) {
    return this.data[k] ?? null
  },
  setItem(k, v) {
    this.data[k] = v
  },
})

describe('brokeWhileDrawing', () => {
  it('개발 때의 낱말과 운영 빌드의 번호를 모두 알아본다', () => {
    expect(brokeWhileDrawing('render function')).toBe(true)
    expect(brokeWhileDrawing('setup function')).toBe(true)
    expect(brokeWhileDrawing('https://vuejs.org/error-reference/#runtime-1')).toBe(true)
    expect(brokeWhileDrawing('https://vuejs.org/error-reference/#runtime-0')).toBe(true)
  })
  it('단추 처리나 감시에서 난 오류는 화면을 바꾸지 않는다', () => {
    expect(brokeWhileDrawing('native event handler')).toBe(false)
    expect(brokeWhileDrawing('https://vuejs.org/error-reference/#runtime-5')).toBe(false)
    expect(brokeWhileDrawing('https://vuejs.org/error-reference/#runtime-10')).toBe(false)
  })
})

describe('isStaleChunk', () => {
  it('묶음 파일을 못 받은 오류만 고른다', () => {
    expect(isStaleChunk(new TypeError('Failed to fetch dynamically imported module: http://x/assets/Rca-abc.js'))).toBe(true)
    expect(isStaleChunk(new Error('Unable to preload CSS for /assets/Rca-abc.css'))).toBe(true)
    expect(isStaleChunk(new TypeError("Cannot read properties of undefined (reading 'no')"))).toBe(false)
    expect(isStaleChunk(undefined)).toBe(false)
  })
})

describe('reloadOnce', () => {
  it('처음에는 새로 고치고, 1분 안에 또 부르면 고치지 않는다', () => {
    const s = store()
    const reload = vi.fn()
    expect(reloadOnce(s, 100000, reload)).toBe(true)
    expect(reloadOnce(s, 130000, reload)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(reloadOnce(s, 170000, reload)).toBe(true)
  })
  it('저장소에 적지 못하면 되풀이를 막을 수 없으니 고치지 않는다', () => {
    const reload = vi.fn()
    const s = {
      getItem: () => null,
      setItem: () => {
        throw new Error('막힘')
      },
    }
    expect(reloadOnce(s, 100000, reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('insideView', () => {
  const view = { $options: { name: 'RouterView' }, $parent: { $options: { name: 'App' }, $parent: null } }
  it('본문 아래의 조각이면 true', () => {
    expect(insideView({ $options: { name: 'RcaList' }, $parent: { $options: {}, $parent: view } })).toBe(true)
  })
  it('본문 밖의 조각이면 false', () => {
    expect(insideView({ $options: { name: 'Ask' }, $parent: { $options: { name: 'App' }, $parent: null } })).toBe(false)
    expect(insideView(null)).toBe(false)
  })
})

describe('staleAction', () => {
  it('연결이 끊겼으면 새로 고치지 않는다', () => {
    expect(staleAction({ online: false, reloaded: false })).toBe('offline')
  })
  it('방금 새로 고침을 걸었으면 기다린다', () => {
    expect(staleAction({ online: true, reloading: true, reloaded: false })).toBe('wait')
  })
  it('새로 고쳤으면 reload, 1분 안에 또 실패했으면 안내', () => {
    expect(staleAction({ online: true, reloaded: true })).toBe('reload')
    expect(staleAction({ online: true, reloaded: false })).toBe('notice')
  })
})
