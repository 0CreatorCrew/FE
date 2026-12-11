import { readFileSync } from 'node:fs'
import * as Vue from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'
// 실제 SFC setup/template를 컴파일해 Vue 메모리 renderer로 그린다. DOM·브라우저·HTTP는 사용하지 않는다.
const components = new Map(), apps = []
export function compileView(name, modules) {
  if (!components.has(name)) {
    const part = parse(readFileSync(new URL(`../../src/${name.includes('/') ? name : 'views/' + name}.vue`, import.meta.url), 'utf8')).descriptor
    components.set(name, compileScript(part, { id: name, inlineTemplate: true }).content)
  }
  const bindings = {}, source = components.get(name).replace(/^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?\s*$/gm, (_, clause, from) => {
    // 들어오는 움직임 장치는 화면 내용과 무관하므로 따로 등록하지 않아도 움직임 없는 상태로 채운다
    const module = from === 'vue' ? { ...Vue, ...modules.vue } : modules[from] ?? (from === '../entrance' ? { useEntrance: () => Vue.ref(false), firstEntrance: () => false, entranceOnce: () => () => false, nextVisit() {} } : undefined)
    if (!module) throw new Error('Missing isolated test module: ' + from)
    if (clause.trim().startsWith('{')) for (const entry of clause.trim().slice(1, -1).split(',').filter(Boolean)) {
      const [imported, local = imported] = entry.trim().split(/\s+as\s+/); bindings[local] = module[imported]
    } else bindings[clause.trim()] = module.default
    return ''
  })
  return new Function(...Object.keys(bindings), source.replace('export default', 'return'))(...Object.values(bindings))
}
const node = (tag, text = '') => ({ tag, text, props: {}, children: [], parent: null })
function remove(child) { if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1); child.parent = null }
const renderer = Vue.createRenderer({
  createElement: tag => node(tag), createText: text => node('#text', text), createComment: text => node('#comment', text),
  insert(child, parent, anchor) { remove(child); const index = anchor ? parent.children.indexOf(anchor) : -1; parent.children.splice(index < 0 ? parent.children.length : index, 0, child); child.parent = parent },
  remove, setText: (child, text) => { child.text = text }, setElementText: (child, text) => { child.children = []; child.text = text },
  parentNode: child => child.parent, nextSibling: child => child.parent?.children[child.parent.children.indexOf(child) + 1],
  patchProp: (child, key, _previous, value) => { child.props[key] = value },
})
export function mount(view, props) {
  const root = node('root'), app = renderer.createApp(view, props)
  app.component('RouterLink', { props: { to: [String, Object] }, setup: (props, { slots }) => () => Vue.h('a', { 'data-to': props.to }, slots.default?.()) })
  app.mount(root); apps.push(app); return root
}
export const nodes = root => [root, ...root.children.flatMap(nodes)]
export const text = root => root.tag === '#comment' ? '' : root.text + root.children.map(text).join('')

export function unmountViews() { apps.splice(0).forEach(app => app.unmount()) }
