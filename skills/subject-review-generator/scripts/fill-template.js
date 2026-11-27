#!/usr/bin/env node
/* fill-template.js — 模板填充器：识别 RV-TEMPLATE 单文件基础模板，注入 data.json 数据，输出成品网页
 * 用法: node fill-template.js <模板.html> <data.json> <输出.html>
 *
 * 数据映射（data.json → 模板数据结构）：
 *   categories[] → KNOWLEDGE_CATEGORIES[]（结构已兼容）
 *   questions[type=single]      → QUESTION_BANK.choice      （answer=正确选项索引）
 *   questions[type=multi]       → QUESTION_BANK.multi       （answer=索引数组）
 *   questions[type=tf]          → QUESTION_BANK.truefalse   （answer=对|错）
 *   questions[type=fill]        → QUESTION_BANK.fill        （answer=填空答案）
 *   questions[type=terminology] → QUESTION_BANK.terminology （term=题干, fullAnswer=答案）
 *   questions[type=essay]       → QUESTION_BANK.essay       （answer=简答要点）
 *
 * 占位替换：{{学科名}} / {{副标题}} / {{学科图标}} / STORAGE_FAV、STORAGE_WRONG 前缀
 */
'use strict'
const fs = require('fs')
const path = require('path')

if (process.argv.length < 5) {
  console.error('用法: node fill-template.js <模板.html> <data.json> <输出.html>')
  process.exit(1)
}
/* 用相对路径（基于当前工作目录），便于 skill 文件夹整体移动 */
const tplPath = process.argv[2]
const dataPath = process.argv[3]
const outPath = process.argv[4]

if (!fs.existsSync(tplPath) || !fs.existsSync(dataPath)) {
  console.error('找不到模板或数据: ' + tplPath + ' / ' + dataPath + '（相对路径基于当前工作目录）')
  process.exit(1)
}
let tpl
let data
try {
  tpl = fs.readFileSync(tplPath, 'utf8')
  data = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
} catch (e) {
  console.error('读取/解析失败（data.json 请保存为 UTF-8 编码的 JSON）: ' + e.message)
  process.exit(1)
}

/* ---- 模板识别 ---- */
if (!tpl.includes('RV-TEMPLATE')) {
  console.warn('警告: 目标文件不含 RV-TEMPLATE 标记，可能不是基础单文件模板')
}

/* ==== 公式 / 化学式 渲染层 ================================================
 * 数据侧：concept.formulas.{chem[],math[]} + 正文占位符 [[chem:id]] / [[math:id]]
 * 构建侧：本层把占位符换成页面可直接显示的 HTML
 *   chem  → 内联 <svg>（rdkit 出的矢量图，随页面走，零外部请求）
 *   math  → KaTeX MathML（浏览器原生渲染，不需要 kaTeX.css、不需要字体文件）
 * 为什么用 MathML 而不是 HTML 输出：HTML 输出必须配 KaTeX 字体（上百个 woff2），
 * 单文件页面没法内联；MathML 由浏览器用系统数学字体渲染，产物零外部依赖。
 * ======================================================================= */
let katex = null
const katexPath = path.join(__dirname, '..', 'vendor', 'katex', 'katex.min.js')
if (fs.existsSync(katexPath)) {
  try { katex = require(katexPath) } catch (e) { console.warn('警告: KaTeX 载入失败，公式将降级为源码显示 — ' + e.message) }
} else {
  console.warn('警告: 未找到 vendor/katex/katex.min.js，公式将降级为源码显示')
}

const escHtml = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/* SVG 精简：去掉 XML 声明与注释，省几 KB；不动坐标与样式 */
function slimSvg(svg) {
  return String(svg || '')
    .replace(/<\?xml[^>]*\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .trim()
}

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

/* 行内公式：摘要、列表、表格单元格、选项这些位置插块级公式会把版式撑爆，
 * 但摘要里塞一串 LaTeX 源码同样不能看。KaTeX 的 inline MathML 本就是标准
 * 数学排版（真字体、正确上下标、行内小分式），插进去既准确又不破版。 */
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

/* id -> 渲染结果（全局唯一 id，跨概念不重名由 check-formulas.js 保证）
 * formulaMap    块级/正文版：math 按 display 走 figure 或 span
 * formulaInline 摘要等窄版式专用：math 强制 inline MathML（已渲染，不再转义）
 * formulaPlain  纯文字版：chem 用化合物名，兜底用 LaTeX 源码 */
const formulaMap = new Map()
const formulaInline = new Map()
const formulaPlain = new Map()
let chemCount = 0, mathCount = 0
;(data.categories || []).forEach(c => (c.concepts || []).forEach(k => {
  const f = k.formulas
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
/* mode='plain' 走窄版式：math 用 inline MathML，chem 用名字 */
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

/* 整棵数据树统一展开占位符。
 * 早先只展开了 stem / options / explanation 三项，answer 整段漏掉 ——
 * 术语卡与简答卡的答案正文（`答案：阻尼比：…ξ=c/Cc=n/ωn…`）公式密度最高，
 * 模板侧是 q.answer 直接拼 HTML，构建期不展开就在页面上留着 [[math:c2-9-m1]] 原文。
 *
 * 两处细节：
 *  1) answer / fullAnswer 走 plain 模式 —— 答案在卡片里是正文流，插块级 <figure>
 *     会把卡片撑开一大截；plain 模式对 math 给行内 MathML、对 chem 给化合物名。
 *     其余字段（stem / explanation / options）保留 HTML 模式，题干里的块级公式照旧居中。
 *  2) 跳过 formulas 子树（存的是 LaTeX 源码，不是待展开文本）与纯标识字段，
 *     避免把 id 里的字符组合误当占位符。 */
const PLAIN_FIELDS = new Set(['answer', 'fullAnswer'])
const RAW_FIELDS = new Set(['id', 'cardId', 'type', 'chapter', 'chapterId', 'slug'])
function expandDeep(node, key) {
  if (typeof node === 'string') {
    if (RAW_FIELDS.has(key)) return node
    return expandPlaceholders(node, PLAIN_FIELDS.has(key) ? 'plain' : undefined)
  }
  if (Array.isArray(node)) return node.map(v => expandDeep(v, key))
  if (node && typeof node === 'object') {
    const out = {}
    for (const k of Object.keys(node)) out[k] = (k === 'formulas') ? node[k] : expandDeep(node[k], k)
    return out
  }
  return node
}
data = expandDeep(data)

/* ---- 数据转换 ---- */
const skipped = []
/* 自动关联 cardId：题干(或填空答案)含概念标题核心词 → 关联知识点（模板「相关题」回跳用） */
function matchCardId(categories, stem, answer) {
  const hay = (stem || '') + ' ' + (answer || '')
  if (!hay.trim()) return ''
  let found = ''
  categories.forEach(c => (c.concepts || []).forEach(k => {
    if (found || !k.title) return
    const core = k.title.split(/[（(]/)[0].trim() /* 标题去括号核心词：CPU（中央处理器）→CPU */
    if (core && core.length >= 2 && hay.indexOf(core) >= 0) found = k.id
  }))
  return found
}
/* choice 答案规范化：兼容数字索引/'A'/'0' → 合法索引数字
 * （模板渲染 labels[q.answer] + q.options[q.answer] 需要索引，防止文本答案 → undefined. undefined） */
const normChoice = function (a, opts) {
  var n = opts ? opts.length : 0
  if (typeof a === 'number') return (a >= 0 && a < n) ? a : 0
  if (typeof a === 'string') {
    var t = a.trim().toUpperCase()
    if (/^[A-Z]$/.test(t)) return Math.min(t.charCodeAt(0) - 65, Math.max(n - 1, 0))
    if (/^\d+$/.test(t)) { var d = parseInt(t, 10); return (d >= 0 && d < n) ? d : 0 }
  }
  return 0
}
const toChoice = data.questions.filter(q => q.type === 'single').map(q => ({
  id: q.id, stem: q.stem, options: q.options || [], answer: normChoice(q.answer, q.options),
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(data.categories, q.stem, q.answer)
}))
/* tf 答案规范化：兼容 true/false、1/0、'正确'/'错误'、'T'/'F' → 统一 '对'/'错'
 * （模板判定契约 q.answer === '对'，防止数据端写法不一导致判定颠倒/失效） */
const normTf = function (a) {
  if (a === '对' || a === '正确' || a === true || a === 'true' || a === 1 || a === '1' || a === 'T' || a === 't') return '对'
  if (a === '错' || a === '错误' || a === false || a === 'false' || a === 0 || a === '0' || a === 'F' || a === 'f') return '错'
  return a
}
const toTruefalse = data.questions.filter(q => q.type === 'tf').map(q => ({
  id: q.id, stem: q.stem, options: [], answer: normTf(q.answer),
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(data.categories, q.stem, q.answer)
}))
/* multi 答案规范化：索引数组/'A,B'/单个 → 去重合法索引数组（模板多选判题用） */
const normMulti = function (a, opts) {
  var n = opts ? opts.length : 0
  var arr = Array.isArray(a) ? a : (typeof a === 'number' ? [a] : (typeof a === 'string' ? a.split(/[,，、]/).map(s => s.trim()) : []))
  return arr.map(function (x) {
    if (typeof x === 'number') return (x >= 0 && x < n) ? x : 0
    if (typeof x === 'string') {
      var t = x.trim().toUpperCase()
      if (/^[A-Z]$/.test(t)) return Math.min(t.charCodeAt(0) - 65, Math.max(n - 1, 0))
      if (/^\d+$/.test(t)) { var d = parseInt(t, 10); return (d >= 0 && d < n) ? d : 0 }
    }
    return 0
  }).filter(function (v, i, s) { return s.indexOf(v) === i })
}
const toMulti = data.questions.filter(q => q.type === 'multi').map(q => ({
  id: q.id, stem: q.stem, options: q.options || [], answer: normMulti(q.answer, q.options),
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(data.categories, q.stem, q.answer)
}))
const toFill = data.questions.filter(q => q.type === 'fill').map(q => ({
  id: q.id, stem: q.stem, options: [], answer: q.answer || '',
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(data.categories, q.stem, q.answer)
}))
const toTerminology = data.questions.filter(q => q.type === 'terminology').map(q => ({
  id: q.id, term: q.stem, chapter: q.chapter || '',
  /* explanation 是精炼解析，fullAnswer 才是完整答案；两者不可互相覆盖，
     否则页面会把答案原文当解析重复渲染一遍（表现为双「答案：」） */
  explanation: q.explanation || '',
  fullAnswer: q.answer || q.explanation || '',
  answer: q.answer || '',
  cardId: q.cardId || matchCardId(data.categories, q.stem, q.answer)
}))
const toEssay = data.questions.filter(q => q.type === 'essay').map(q => ({
  id: q.id, stem: q.stem, options: [], answer: q.answer || '',
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(data.categories, q.stem, q.answer)
}))

/* 概念子分类：concept.subcategory=子分类 id；subcategoryKey=「章节id/子分类id」全局唯一（防跨章节同 id 冲突）；
 * subcategoryName=显示名。模板按 subcategoryKey 过滤、详情显示用 subcategoryName */
const categories = (data.categories || []).map(c => ({
  ...c,
  concepts: (c.concepts || []).map(k => {
    const sub = (c.subcategories || []).find(s => s.id === k.subcategory) || (c.subcategories || []).find(s => s.name === k.subcategory)
    /* 占位符在概念层展开：正文与摘要都要，摘要里保留化合物名（图注文本）可读 */
    const expanded = { ...k, content: expandPlaceholders(k.content), summary: expandPlaceholders(k.summary, 'plain') }
    if (sub) return { ...expanded, subcategory: sub.id, subcategoryKey: c.id + '/' + sub.id, subcategoryName: sub.name }
    return expanded
  })
}))
const questionBank = { choice: toChoice, multi: toMulti, truefalse: toTruefalse, fill: toFill, terminology: toTerminology, essay: toEssay }

/* ---- 占位替换（跨行非贪婪匹配整个数据块，模板占位为「声明 + 注释 + 收尾」多行结构） ---- */
/* 占位替换：
 *  - 行尾兼容 CRLF：Windows 下模板以 \r\n 保存时数组结束行是 \r\n];，原 \n\]; 会失配导致静默不替换
 *  - 一律函数式 replace：避免 replacement 字符串里 $&/$1 等记号被展开破坏产物
 *  - 数据注入转义 </script>：防 data.json 含该串时提前闭合脚本标签
 *  - 替换后校验：两个数据占位必须命中，否则报错退出而非静默出空页面
 */
const jsonSafe = obj => JSON.stringify(obj).replace(/<\/script>/g, '<\\/script>')
let dataHits = 0
const rep = (pat, get) => { tpl = tpl.replace(pat, () => get()) }
rep(/const KNOWLEDGE_CATEGORIES = \[[\s\S]*?\r?\n\];/, () => { dataHits++; return 'const KNOWLEDGE_CATEGORIES = ' + jsonSafe(categories) + ';' })
rep(/const QUESTION_BANK = \{[\s\S]*?\r?\n\};/, () => { dataHits++; return 'const QUESTION_BANK = ' + jsonSafe(questionBank) + ';' })
rep(/\{\{学科名\}\}/g, () => data.subject || '学科')
rep(/\{\{副标题\}\}/g, () => data.subtitle || '期末复习')
rep(/\{\{学科图标\}\}/g, () => data.icon || '📚')
/* localStorage 前缀学科化，避免多学科串数据（slug 空时兜底，防键变 _favorites） */
let slug = (data.subject || 'subject').replace(/[^\w一-龥]/g, '')
if (!slug) slug = 'subject'
rep(/const STORAGE_FAV = '[^']*'/, () => "const STORAGE_FAV = '" + slug + "_favorites'")
rep(/const STORAGE_WRONG = '[^']*'/, () => "const STORAGE_WRONG = '" + slug + "_wrongbook'")
/* v3 Soft UI：进度（章节展开/筛选/选中详情）也按学科隔离 */
if (/const STORAGE_PROGRESS = '[^']*'/.test(tpl)) {
  rep(/const STORAGE_PROGRESS = '[^']*'/, () => "const STORAGE_PROGRESS = '" + slug + "_progress'")
}
const isV3 = tpl.includes('v3 Soft UI') || tpl.includes('--elev-card')
if (dataHits < 2) {
  console.error('错误: 模板数据占位未匹配替换（命中 ' + dataHits + '/2），请确认模板含 const KNOWLEDGE_CATEGORIES = [...] 与 const QUESTION_BANK = {...}')
  process.exit(1)
}

fs.writeFileSync(outPath, tpl, 'utf8')

if (unresolvedRefs.length) {
  console.warn('警告: ' + unresolvedRefs.length + ' 处占位符找不到定义 — ' + [...new Set(unresolvedRefs)].join(', ') + '（页面会显示「未定义结构」占位块）')
}

const report = [
  '--- 模板填充报告 ---',
  '模板: ' + tplPath + (isV3 ? ' [v3 Soft UI]' : ''),
  '数据: ' + dataPath,
  '输出: ' + outPath,
  '知识点分类: ' + categories.length + ' 章',
  'choice: ' + toChoice.length + ' | multi: ' + toMulti.length + ' | truefalse: ' + toTruefalse.length + ' | fill: ' + toFill.length + ' | terminology: ' + toTerminology.length + ' | essay: ' + toEssay.length,
  skipped.length ? '跳过题: ' + skipped.join(', ') : '无跳过题',
  'localStorage 键: ' + slug + '_favorites / ' + slug + '_wrongbook' + (isV3 ? ' / ' + slug + '_progress' : ''),
  '公式: math ' + mathCount + ' 条（KaTeX ' + (katex ? 'MathML' : '未载入') + '）| 结构式: chem ' + chemCount + ' 条（内联 SVG）',
  unresolvedRefs.length ? '未解析占位符: ' + [...new Set(unresolvedRefs)].join(', ') : '未解析占位符: 无'
].join('\n')
console.log(report)
const reportPath = outPath + '-fill-report.txt'
fs.writeFileSync(reportPath, report, 'utf8')
