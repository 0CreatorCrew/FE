import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parse, compileScript } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'

export function loadWorkflowSfc(url, overrides = {}) {
  const descriptor = parse(readFileSync(url, 'utf8'), { filename: url.pathname }).descriptor
  const compiled = compileScript(descriptor, { id: url.pathname, inlineTemplate: true })
  const code = transformSync(compiled.content, { format: 'cjs', loader: 'js' }).code
  const module = { exports: {} }, require = createRequire(url)
  new Function('require', 'module', 'exports', code)(id => id === 'vue' ? Vue : id in overrides ? overrides[id] : id.endsWith('.vue') ? { render: () => null } : require(id), module, module.exports)
  return module.exports.default
}
export function mountWorkflowSfc(component, props) {
  const node = (type, text = '') => ({ type, text, props: {}, children: [], parent: null, style: {}, scrollHeight: 40, offsetHeight: 40, clientHeight: 40, focus() { this.focused = true }, scrollIntoView() { this.scrolled = true } })
  const renderer = Vue.createRenderer({
    createElement: type => node(type), createText: text => node('text', text), createComment: text => node('comment', text),
    setText: (n, text) => { n.text = text }, setElementText: (n, text) => { n.text = text; n.children = [] },
    patchProp: (n, key, _old, value) => { n.props[key] = value }, parentNode: n => n.parent,
    nextSibling: n => n.parent?.children[n.parent.children.indexOf(n) + 1] ?? null,
    insert(n, parent, anchor) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = parent; const at = parent.children.indexOf(anchor); parent.children.splice(at < 0 ? parent.children.length : at, 0, n) },
    remove(n) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = null },
  })
  const root = node('root'), values = Vue.reactive(props), child = Vue.ref(null)
  const app = renderer.createApp({ render: () => Vue.h(component, { ...values, ref: child }) }); app.mount(root)
  const find = test => { const walk = n => [n, ...n.children.flatMap(walk)]; return walk(root).filter(test) }
  return { find, root, exposed: child.value, update: async next => { Object.assign(values, next); await Vue.nextTick() }, unmount: () => app.unmount() }
}
