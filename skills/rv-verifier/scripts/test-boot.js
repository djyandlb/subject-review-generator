#!/usr/bin/env node
/* test-boot.js — 端到端冒烟与 Core-1/2/3 自动校验（兼容路线 A 模板、模块化与路线 B 创意定制）
 * 用法: node test-boot.js <index.html>
 * 检查：
 *   1. Core-2 单文件离线：拦截 <script src="http..."> / <link href="http..."> 外部资源
 *   2. Core-3 零占位残留：拦截未替换的 {{学科名}}、[[math:id]]、[[chem:id]]
 *   3. Core-1 零运行时报错：在完备的现代 DOM/SVG/Canvas vm 沙箱中执行全部内联 <script>
 *   4. 按检测到的架构（模块化 / v3 模板 / 路线 B 创意定制）输出对应运行时自检
 */
'use strict'
const fs = require('fs')
const vm = require('vm')
const path = require('path')

const target = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'index.html')
if (!fs.existsSync(target)) {
  console.error('找不到页面: ' + target)
  process.exit(1)
}
const html = fs.readFileSync(target, 'utf8')

/* ---- 1. Core-2 外部资源检查（允许 data: / 相对锚点，禁止 http(s):// 外链脚本与样式） ---- */
const extScripts = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']\s*https?:\/\/[^"']+["'][^>]*>/gi)].map(m => m[0])
const extLinks = [...html.matchAll(/<link\b[^>]*\bhref\s*=\s*["']\s*https?:\/\/[^"']+["'][^>]*>/gi)].map(m => m[0])
const coreFails = []
if (extScripts.length) coreFails.push('Core-2 含外部 <script src="http..."> 共 ' + extScripts.length + ' 处（违背单文件离线底线）')
if (extLinks.length) coreFails.push('Core-2 含外部 <link href="http..."> 共 ' + extLinks.length + ' 处（违背单文件离线底线）')

/* ---- 2. Core-3 占位符残留检查 ---- */
const rawTplPlaceholders = html.match(/\{\{(?:学科名|副标题|学科图标)\}\}/g) || []
const rawFormulaPlaceholders = html.match(/\[\[(?:math|chem):[A-Za-z0-9_\-]+\]\]/g) || []
if (rawTplPlaceholders.length) coreFails.push('Core-3 残留模板占位符: ' + [...new Set(rawTplPlaceholders)].join(', '))
if (rawFormulaPlaceholders.length) coreFails.push('Core-3 残留未展开公式/化学式占位符: ' + [...new Set(rawFormulaPlaceholders)].slice(0, 10).join(', '))

/* ---- 3. 提取全部内联 <script>（兼容带 type="text/javascript" 等属性，跳过 JSON/非 JS 类型） ---- */
const scripts = []
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi
let m
while ((m = re.exec(html))) {
  const attrs = m[1] || ''
  if (/\bsrc\s*=/i.test(attrs)) continue
  const typeM = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i)
  if (typeM) {
    const t = typeM[1].toLowerCase().trim()
    if (t && !/(?:javascript|ecmascript|module)$/.test(t)) continue
  }
  if (m[2].trim()) scripts.push(m[2])
}
if (scripts.length === 0) {
  console.log('FAIL: 页面没有可执行的内联 <script>（成品必须内联脚本，无法执行 boot 验证）')
  process.exit(1)
}

/* ---- 4. 完备的现代 DOM / SVG / Canvas mock（支持路线 B 创意交互与图表） ---- */
class El {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase()
    this.nodeName = this.tagName
    this._t = ''
    this._html = ''
    this.value = ''
    this.checked = false
    this.disabled = false
    this.children = []
    this.childNodes = this.children
    this.parentNode = null
    this.parentElement = null
    this._attrs = {}
    this.style = new Proxy({
      setProperty() {},
      getPropertyValue() { return '' },
      removeProperty() {}
    }, {
      get(target, prop) { return prop in target ? target[prop] : '' },
      set(target, prop, val) { target[prop] = val; return true }
    })
    this.dataset = {}
    this._classes = new Set()
    const self = this
    this.classList = {
      add(...cs) { cs.forEach(c => self._classes.add(c)) },
      remove(...cs) { cs.forEach(c => self._classes.delete(c)) },
      toggle(c, force) {
        if (force === true) { self._classes.add(c); return true }
        if (force === false) { self._classes.delete(c); return false }
        if (self._classes.has(c)) { self._classes.delete(c); return false }
        self._classes.add(c); return true
      },
      contains(c) { return self._classes.has(c) }
    }
  }
  get className() { return Array.from(this._classes).join(' ') }
  set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)) }
  get firstChild() { return this.children[0] || null }
  get firstElementChild() { return this.children[0] || null }
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 640, height: 360, x: 0, y: 0 } }
  get offsetWidth() { return 640 }
  get offsetHeight() { return 360 }
  get offsetTop() { return 0 }
  get offsetLeft() { return 0 }
  get clientWidth() { return 640 }
  get clientHeight() { return 360 }
  get scrollWidth() { return 640 }
  get scrollHeight() { return 360 }
  get scrollTop() { return 0 }
  set scrollTop(v) {}
  get scrollLeft() { return 0 }
  set scrollLeft(v) {}
  set innerHTML(v) { this._html = String(v == null ? '' : v); this.children = []; this.childNodes = this.children }
  get innerHTML() { return this._html }
  set textContent(v) { this._t = String(v == null ? '' : v) }
  get textContent() { return this._t }
  set innerText(v) { this._t = String(v == null ? '' : v) }
  get innerText() { return this._t }
  appendChild(c) { if (c) { c.parentNode = this; c.parentElement = this; this.children.push(c) } return c }
  append(...cs) { cs.forEach(c => this.appendChild(c)) }
  prepend(...cs) { cs.forEach(c => this.appendChild(c)) }
  insertBefore(c) { return this.appendChild(c) }
  removeChild(c) { return c }
  replaceChildren(...cs) { this.children = []; this.append(...cs) }
  insertAdjacentHTML() {}
  addEventListener() {}
  removeEventListener() {}
  dispatchEvent() { return true }
  click() {}
  cloneNode() { return new El(this.tagName) }
  querySelector() { return new El('div') }
  querySelectorAll() { return [] }
  getElementsByTagName() { return [] }
  getElementsByClassName() { return [] }
  setAttribute(k, v) { this._attrs[k] = String(v) }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : '' }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) }
  removeAttribute(k) { delete this._attrs[k] }
  closest() { return null }
  matches() { return false }
  contains() { return false }
  scrollIntoView() {}
  focus() {}
  blur() {}
  remove() {}
  getContext() {
    const noop = () => {}
    return {
      save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      clearRect: noop, fillRect: noop, strokeRect: noop,
      beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
      arc: noop, quadraticCurveTo: noop, bezierCurveTo: noop, rect: noop,
      fill: noop, stroke: noop, clip: noop, setLineDash: noop,
      fillText: noop, strokeText: noop,
      measureText: (s) => ({ width: String(s || '').length * 8 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop })
    }
  }
}

const elCache = new Map()
const getMockEl = (id) => {
  if (!elCache.has(id)) elCache.set(id, new El('div'))
  return elCache.get(id)
}

const bodyEl = new El('body')
const headEl = new El('head')
const docEl = new El('html')

const documentMock = {
  body: bodyEl,
  head: headEl,
  documentElement: docEl,
  readyState: 'complete',
  title: '',
  createElement(tag) {
    if (String(tag).toLowerCase() === 'template') {
      const t = new El('template')
      t.content = { firstChild: new El('div'), firstElementChild: new El('div'), cloneNode: () => new El('div') }
      return t
    }
    return new El(tag)
  },
  createElementNS(_ns, tag) { return new El(tag) },
  createTextNode(t) { const n = new El('#text'); n.textContent = t; return n },
  createDocumentFragment() { return new El('#fragment') },
  getElementById(id) { return getMockEl(id) },
  querySelector() { return new El('div') },
  querySelectorAll() { return [] },
  getElementsByTagName() { return [] },
  getElementsByClassName() { return [] },
  addEventListener(type, fn) { if (type === 'DOMContentLoaded' && typeof fn === 'function') fn() },
  removeEventListener() {}
}

const makeStorage = () => ({
  _s: {},
  getItem(k) { return Object.prototype.hasOwnProperty.call(this._s, k) ? this._s[k] : null },
  setItem(k, v) { this._s[k] = String(v) },
  removeItem(k) { delete this._s[k] },
  clear() { this._s = {} },
  get length() { return Object.keys(this._s).length },
  key(i) { return Object.keys(this._s)[i] || null }
})

const sandbox = {
  console,
  document: documentMock,
  localStorage: makeStorage(),
  sessionStorage: makeStorage(),
  innerWidth: 1280,
  innerHeight: 800,
  devicePixelRatio: 1,
  location: { href: 'file:///index.html', hash: '', search: '', pathname: '/index.html', origin: 'null' },
  history: { pushState() {}, replaceState() {} },
  navigator: { userAgent: 'Mozilla/5.0', clipboard: { writeText: () => Promise.resolve() } },
  performance: { now: () => Date.now() },
  URLSearchParams,
  requestAnimationFrame(fn) { try { fn(0) } catch (e) {} return 0 },
  cancelAnimationFrame() {},
  setTimeout(fn) { return 0 },
  clearTimeout() {},
  setInterval() { return 0 },
  clearInterval() {},
  getComputedStyle() { return { getPropertyValue() { return '' } } },
  matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} } },
  IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  MutationObserver: class { observe() {} disconnect() {} },
  CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail } },
  Event: class { constructor(type) { this.type = type } },
  HTMLElement: El,
  Node: El,
  scrollTo() {},
  alert() {},
  confirm() { return true }
}
sandbox.window = sandbox
sandbox.self = sandbox
sandbox.globalThis = sandbox
sandbox.addEventListener = function (type, fn) { if (type === 'load' && typeof fn === 'function') fn() }
sandbox.removeEventListener = function () {}
vm.createContext(sandbox)

const errors = []
scripts.forEach((src, i) => {
  try {
    vm.runInContext(src, sandbox, { filename: 'script' + i + '.js' })
  } catch (e) {
    errors.push('script' + i + ': ' + e.message)
  }
})

if (coreFails.length) {
  console.log('FAIL 核心离线/占位校验未通过:')
  coreFails.forEach(e => console.log('  ✗ ' + e))
}
if (errors.length) {
  console.log('FAIL 页面脚本运行时异常:')
  errors.forEach(e => console.log('  ✗ ' + e))
}
if (coreFails.length || errors.length) {
  process.exit(1)
}

console.log('PASS: 页面脚本执行无异常（Core-1 零报错 / Core-2 零外链 / Core-3 零占位残留 ✅）')

const ctx = sandbox.RV && sandbox.RV.ctx
const isV3Template = html.includes('RV-TEMPLATE') || typeof sandbox.getAllConceptsFlat === 'function'

if (ctx) {
  console.log('[模块化架构] ctx.dom 填充数:', Object.keys(ctx.dom).length, '| 初始视图:', ctx.ui && ctx.ui.view)
  if (ctx.conceptMatchesSearch) {
    const c = { title: 'CPU（中央处理器）', content: '<p>CPU 由运算器、控制器、寄存器组组成</p>' }
    console.log('[模块化架构] 搜索校验:', ctx.conceptMatchesSearch(c, '中央处理器') === true && ctx.conceptMatchesSearch(c, '不存在词') === false ? '✅' : '❌')
  }
} else if (isV3Template) {
  const need = ['init', 'getAllConceptsFlat', 'getConceptById', 'getQuestionBank', 'renderAll',
    'parseContentEnhancements', 'bindEnhancements', 'renderDetailPanel']
  const missing = need.filter(f => typeof sandbox[f] !== 'function')
  if (missing.length) console.log('[v3 统一模板] 未找到可选函数: ' + missing.join(', '))
  else console.log('[v3 统一模板] 核心函数 ' + need.length + ' 个全部就绪 ✅')
  if (typeof sandbox.renderAll === 'function') {
    try {
      sandbox.renderAll()
      console.log('[v3 统一模板] renderAll 执行无异常 ✅')
    } catch (e) {
      console.log('[v3 统一模板] renderAll 异常: ' + e.message)
      process.exit(1)
    }
  }
  if (sandbox.RV_KIT && typeof sandbox.RV_KIT.listTabs === 'function') {
    const cTabs = sandbox.RV_KIT.listTabs()
    if (cTabs.length) {
      for (const ct of cTabs) {
        try {
          sandbox.RV_KIT.switchTab(ct.id)
        } catch (e) {
          console.log('FAIL [扩展组件 Tab] "' + ct.id + '" 渲染/挂载异常: ' + e.message)
          process.exit(1)
        }
      }
      sandbox.RV_KIT.switchTab(null)
      console.log('[扩展组件] 已注册 ' + cTabs.length + ' 个互动 Tab（' + cTabs.map(t => t.id).join(', ') + '）切换冒烟全通过 ✅')
    }
  }
  if (typeof sandbox.renderContentWithEnhancements === 'function') {
    try {
      const sample = '<h4>一、前段</h4>\n\n【对比表:甲 vs 乙】\n- 键 | 左 | 右\n\n<h4>二、后段</h4>'
      const r = sandbox.renderContentWithEnhancements(sample)
      const okOrder = r && r.indexOf('一、前段') < r.indexOf('cmp-wrap') && r.indexOf('cmp-wrap') < r.indexOf('二、后段')
      console.log('[v3 统一模板] 正文原位穿插增强解析:', okOrder ? '✅' : '❌')
      if (!okOrder) process.exit(1)
    } catch (e) {
      console.log('[v3 统一模板] 原位增强解析异常: ' + e.message)
      process.exit(1)
    }
  } else if (typeof sandbox.parseContentEnhancements === 'function') {
    try {
      const r = sandbox.parseContentEnhancements('【对比表:甲 vs 乙】\n- 键 | 左 | 右')
      console.log('[v3 统一模板] 增强解析(对比表):', r && r.indexOf('对比项') >= 0 ? '✅' : '❌')
    } catch (e) {
      console.log('[v3 统一模板] 增强解析异常: ' + e.message)
    }
  }
} else {
  console.log('FAIL 未检测到 v3 统一模板骨架（RV-TEMPLATE）')
  process.exit(1)
}
