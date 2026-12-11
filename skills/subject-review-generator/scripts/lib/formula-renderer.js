'use strict'
/* formula-renderer.js — 共享公式与化学结构式构建期渲染引擎
 * 供 fill-template.js（路线 A）、assemble.js（模块化）及路线 B 定制构建脚本共用。
 *
 * 能力：
 *   - math -> KaTeX MathML（零外部字体依赖，单文件离线渲染）
 *   - chem -> 内联精简 <svg>（RDKit 校验产出的矢量结构图）
 *   - expandData(data) -> 深度展开整棵数据树（含路线 B 扩展字段），
 *     自动将 summary / answer / fullAnswer 走 inline plain 模式，避免块级公式撑破摘要与答案行。
 */
const fs = require('fs')
const path = require('path')

function loadKatex(customPath) {
  const candidates = [
    customPath,
    path.join(__dirname, '..', '..', 'vendor', 'katex', 'katex.min.js'),
    path.join(__dirname, '..', '..', '..', 'chem-math-render', 'vendor', 'katex', 'katex.min.js')
  ].filter(Boolean)
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        return require(path.resolve(p))
      } catch (e) {
        console.warn('警告: KaTeX 载入失败（' + p + '）— ' + e.message)
      }
    }
  }
  return null
}

const escHtml = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

function slimSvg(svg) {
  return String(svg || '')
    .replace(/<\?xml[^>]*\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .trim()
}

function createRenderer(data, opts = {}) {
  const katex = opts.katex !== undefined ? opts.katex : loadKatex(opts.katexPath)
  const formulaMap = new Map()
  const formulaInline = new Map()
  const formulaPlain = new Map()
  let chemCount = 0
  let mathCount = 0

  function renderChemFigure(e) {
    const svg = slimSvg(e.svg)
    const cap = [e.name, e.formula].filter(Boolean).join(' · ')
    const body = svg
      ? '<div class="formula-svg">' + svg + '</div>'
      : '<div class="formula-missing">结构图未生成（' + escHtml(e.name || e.id) + '）</div>'
    return '<figure class="formula-figure formula-chem">' + body +
      (cap ? '<figcaption class="formula-cap">' + escHtml(cap) + '</figcaption>' : '') + '</figure>'
  }

  function renderMathBlock(e) {
    if (!katex) return '<code class="formula-raw">' + escHtml(e.latex) + '</code>'
    let html
    try {
      html = katex.renderToString(e.latex, {
        displayMode: e.display !== 'inline',
        output: 'mathml',
        throwOnError: true,
        strict: false
      })
    } catch (err) {
      console.warn('警告: 公式 ' + (e.id || '') + ' 解析失败 — ' + String(err.message || err).slice(0, 100))
      return '<code class="formula-raw" title="KaTeX 解析失败">' + escHtml(e.latex) + '</code>'
    }
    if (e.display === 'inline') return '<span class="formula-inline">' + html + '</span>'
    return '<figure class="formula-figure formula-math"><div class="formula-eq">' + html + '</div>' +
      (e.note ? '<figcaption class="formula-cap">' + escHtml(e.note) + '</figcaption>' : '') + '</figure>'
  }

  function renderMathInline(e) {
    const wrap = h => '<span class="formula-inline">' + h + '</span>'
    if (!katex) return wrap('<code class="formula-raw">' + escHtml(e.latex) + '</code>')
    try {
      return wrap(katex.renderToString(e.latex, {
        displayMode: false,
        output: 'mathml',
        throwOnError: true,
        strict: false
      }))
    } catch (err) {
      console.warn('警告: 行内公式 ' + (e.id || '') + ' 解析失败 — ' + String(err.message || err).slice(0, 100))
      return wrap('<code class="formula-raw" title="KaTeX 解析失败">' + escHtml(e.latex) + '</code>')
    }
  }

  ;(data && data.categories || []).forEach(c => (c.concepts || []).forEach(k => {
    const f = k && k.formulas
    if (!f || typeof f !== 'object') return
    ;(f.chem || []).forEach(e => {
      if (!e || !e.id) return
      formulaMap.set('chem:' + e.id, renderChemFigure(e))
      formulaPlain.set('chem:' + e.id, e.name || e.id)
      chemCount++
    })
    ;(f.math || []).forEach(e => {
      if (!e || !e.id) return
      formulaMap.set('math:' + e.id, renderMathBlock(e))
      formulaInline.set('math:' + e.id, renderMathInline(e))
      formulaPlain.set('math:' + e.id, e.note || e.latex || e.id)
      mathCount++
    })
  }))

  const unresolvedRefs = []

  function expandPlaceholders(text, mode) {
    const s0 = String(text == null ? '' : text)
    if (s0.indexOf('[[') < 0) return s0
    const plain = mode === 'plain'
    return s0.replace(/\[\[(chem|math):([A-Za-z0-9_\-]+)\]\]/g, (m, kind, id) => {
      const key = kind + ':' + id
      if (plain) {
        if (kind === 'math' && formulaInline.has(key)) return formulaInline.get(key)
        if (formulaPlain.has(key)) return escHtml(formulaPlain.get(key))
      } else if (formulaMap.has(key)) {
        return formulaMap.get(key)
      }
      unresolvedRefs.push(key)
      return '<span class="formula-missing">［未定义结构：' + escHtml(key) + '］</span>'
    })
  }

  const PLAIN_FIELDS = new Set(['summary', 'answer', 'fullAnswer'])
  const RAW_FIELDS = new Set(['id', 'cardId', 'type', 'chapter', 'chapterId', 'slug', 'subcategory'])

  function expandDeep(node, key) {
    if (typeof node === 'string') {
      if (RAW_FIELDS.has(key)) return node
      return expandPlaceholders(node, PLAIN_FIELDS.has(key) ? 'plain' : undefined)
    }
    if (Array.isArray(node)) return node.map(v => expandDeep(v, key))
    if (node && typeof node === 'object') {
      const out = {}
      for (const k of Object.keys(node)) {
        out[k] = (k === 'formulas') ? node[k] : expandDeep(node[k], k)
      }
      return out
    }
    return node
  }

  return {
    katexLoaded: !!katex,
    chemCount,
    mathCount,
    unresolvedRefs,
    expandPlaceholders,
    expandData: (target) => expandDeep(target || data)
  }
}

function expandData(data, opts) {
  const r = createRenderer(data, opts)
  const expanded = r.expandData(data)
  return {
    data: expanded,
    katexLoaded: r.katexLoaded,
    chemCount: r.chemCount,
    mathCount: r.mathCount,
    unresolvedRefs: [...new Set(r.unresolvedRefs)]
  }
}

module.exports = {
  loadKatex,
  escHtml,
  slimSvg,
  createRenderer,
  expandData
}
