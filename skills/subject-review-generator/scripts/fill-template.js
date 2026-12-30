#!/usr/bin/env node
/* fill-template.js — 模板填充器：识别 RV-TEMPLATE 单文件基础模板，注入 data.json 与可选扩展组件，输出成品网页
 * 用法: node fill-template.js <模板.html> <data.json> <输出.html> [--creative <目录或文件> ...]
 *
 * 数据映射（data.json → 模板数据结构）：
 *   categories[] → KNOWLEDGE_CATEGORIES[]（结构已兼容，保留扩展字段）
 *   questions[type=single]      → QUESTION_BANK.choice      （answer=正确选项索引）
 *   questions[type=multi]       → QUESTION_BANK.multi       （answer=索引数组）
 *   questions[type=tf]          → QUESTION_BANK.truefalse   （answer=对|错）
 *   questions[type=fill]        → QUESTION_BANK.fill        （answer=填空答案）
 *   questions[type=terminology] → QUESTION_BANK.terminology （term=题干, fullAnswer=答案）
 *   questions[type=essay]       → QUESTION_BANK.essay       （answer=简答要点）
 *
 * 占位替换：{{学科名}} / {{副标题}} / {{学科图标}} / STORAGE_FAV、STORAGE_WRONG、STORAGE_PROGRESS、STORAGE_DONE 前缀
 */
'use strict'
const fs = require('fs')
const path = require('path')
const { expandData } = require('./lib/formula-renderer')

if (process.argv.length < 5) {
  console.error('用法: node fill-template.js <模板.html> <data.json> <输出.html> [--creative <目录或文件> ...]')
  process.exit(1)
}
const tplPath = process.argv[2]
const dataPath = process.argv[3]
const outPath = process.argv[4]
const creativeInputs = []
for (let i = 5; i < process.argv.length; i++) {
  if (process.argv[i] === '--creative' && process.argv[i + 1]) {
    creativeInputs.push(process.argv[++i])
  }
}

function collectCreatives(inputs) {
  const cssList = []
  const jsList = []
  const seen = new Set()
  function addFile(fp) {
    const abs = path.resolve(fp)
    if (seen.has(abs) || !fs.existsSync(abs)) return
    seen.add(abs)
    const ext = path.extname(abs).toLowerCase()
    const rel = path.basename(abs)
    if (ext === '.css') cssList.push('/* creative: ' + rel + ' */\n' + fs.readFileSync(abs, 'utf8'))
    else if (ext === '.js') jsList.push('// creative: ' + rel + '\n' + fs.readFileSync(abs, 'utf8'))
  }
  for (const raw of inputs) {
    const abs = path.resolve(raw)
    if (!fs.existsSync(abs)) {
      console.warn('警告: 扩展组件路径不存在，已跳过 — ' + raw)
      continue
    }
    const st = fs.statSync(abs)
    if (st.isDirectory()) {
      for (const f of fs.readdirSync(abs).sort()) {
        const full = path.join(abs, f)
        if (fs.statSync(full).isFile()) addFile(full)
      }
    } else {
      addFile(abs)
    }
  }
  return { css: cssList.join('\n\n'), js: jsList.join('\n\n'), cssCount: cssList.length, jsCount: jsList.length }
}

if (!fs.existsSync(tplPath) || !fs.existsSync(dataPath)) {
  console.error('找不到模板或数据: ' + tplPath + ' / ' + dataPath + '（相对路径基于当前工作目录）')
  process.exit(1)
}
let tpl
let rawData
try {
  tpl = fs.readFileSync(tplPath, 'utf8')
  rawData = JSON.parse(fs.readFileSync(dataPath, 'utf8').replace(/^\uFEFF/, ''))
} catch (e) {
  console.error('读取/解析失败（data.json 请保存为 UTF-8 编码的 JSON）: ' + e.message)
  process.exit(1)
}

if (!tpl.includes('RV-TEMPLATE')) {
  console.warn('警告: 目标文件不含 RV-TEMPLATE 标记，可能不是基础单文件模板')
}

/* ==== 统一单次深度展开公式与化学结构式（summary/answer/fullAnswer 自动走 inline plain 模式） ==== */
const expandedResult = expandData(rawData)
const data = expandedResult.data
const { katexLoaded, chemCount, mathCount, circuitCount, unresolvedRefs } = expandedResult
if (!katexLoaded && mathCount > 0) {
  console.warn('警告: KaTeX 未载入，math 公式将降级为源码显示')
}

/* ---- 数据转换 ---- */
const allQuestions = Array.isArray(data.questions) ? data.questions : []
const allCategories = Array.isArray(data.categories) ? data.categories : []
const KNOWN_TYPES = new Set(['single', 'multi', 'tf', 'fill', 'terminology', 'essay'])
const skipped = allQuestions
  .filter(q => !q || !KNOWN_TYPES.has(q.type))
  .map(q => (q && q.id ? q.id : 'unknown') + '(' + (q && q.type ? q.type : 'missing-type') + ')')

function matchCardId(categories, stem, answer) {
  const hay = (stem || '') + ' ' + (answer || '')
  if (!hay.trim()) return ''
  let found = ''
  categories.forEach(c => (c.concepts || []).forEach(k => {
    if (found || !k.title) return
    const core = k.title.split(/[（(]/)[0].trim()
    if (core && core.length >= 2 && hay.indexOf(core) >= 0) found = k.id
  }))
  return found
}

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

const normTf = function (a) {
  if (a === '对' || a === '正确' || a === '√' || a === true || a === 'true' || a === 1 || a === '1' || a === 'T' || a === 't') return '对'
  if (a === '错' || a === '错误' || a === '×' || a === false || a === 'false' || a === 0 || a === '0' || a === 'F' || a === 'f') return '错'
  return a
}

const normMulti = function (a, opts) {
  var n = opts ? opts.length : 0
  var arr = Array.isArray(a)
    ? a
    : (typeof a === 'number'
      ? [a]
      : (typeof a === 'string'
        ? (/^[A-Z]{2,}$/i.test(a.trim()) ? a.trim().split('') : a.split(/[,，、;\s]+/).map(s => s.trim()).filter(Boolean))
        : []))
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

const normQMeta = (q) => {
  const isReal = !!(q.isReal || q.source === 'real' || q.star === true || (Array.isArray(q.tags) && q.tags.some(t => String(t).includes('真题'))))
  const source = q.source || (isReal ? 'real' : 'practice')
  const rawTags = Array.isArray(q.tags) ? q.tags.map(t => String(t).trim()).filter(Boolean) : []
  const tags = Array.from(new Set(isReal ? ['真题', ...rawTags] : (rawTags.length ? rawTags : ['练习'])))
  const extra = { source, isReal, tags }
  if (Array.isArray(q.optionNames) && q.optionNames.length) extra.optionNames = q.optionNames
  return extra
}

const toChoice = allQuestions.filter(q => q && q.type === 'single').map(q => ({
  id: q.id, stem: q.stem, options: q.options || [], answer: normChoice(q.answer, q.options),
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
  ...normQMeta(q)
}))

const toTruefalse = allQuestions.filter(q => q && q.type === 'tf').map(q => ({
  id: q.id, stem: q.stem, options: [], answer: normTf(q.answer),
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
  ...normQMeta(q)
}))

const toMulti = allQuestions.filter(q => q && q.type === 'multi').map(q => ({
  id: q.id, stem: q.stem, options: q.options || [], answer: normMulti(q.answer, q.options),
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
  ...normQMeta(q)
}))

const toFill = allQuestions.filter(q => q && q.type === 'fill').map(q => ({
  id: q.id, stem: q.stem, options: [], answer: q.answer || '',
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
  ...normQMeta(q)
}))

const toTerminology = allQuestions.filter(q => q && q.type === 'terminology').map(q => ({
  id: q.id, term: q.stem, chapter: q.chapter || '',
  explanation: q.explanation || '',
  fullAnswer: q.answer || q.explanation || '',
  answer: q.answer || '',
  cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
  ...normQMeta(q)
}))

const toEssay = allQuestions.filter(q => q && q.type === 'essay').map(q => ({
  id: q.id, stem: q.stem, options: [], answer: q.answer || '',
  chapter: q.chapter || '', explanation: q.explanation || '',
  cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
  ...normQMeta(q)
}))

const categories = allCategories.map(c => ({
  ...c,
  concepts: (c.concepts || []).map(k => {
    const sub = (c.subcategories || []).find(s => s.id === k.subcategory) || (c.subcategories || []).find(s => s.name === k.subcategory)
    if (sub) return { ...k, subcategory: sub.id, subcategoryKey: c.id + '/' + sub.id, subcategoryName: sub.name }
    return k
  })
}))

const questionBank = { choice: toChoice, multi: toMulti, truefalse: toTruefalse, fill: toFill, terminology: toTerminology, essay: toEssay }

/* ---- 占位替换（防 </script 大小写逃逸 + 兼容 CRLF） ---- */
const jsonSafe = obj => JSON.stringify(obj).replace(/<\/script/gi, '<\\/script')
let dataHits = 0
const rep = (pat, get) => { tpl = tpl.replace(pat, () => get()) }
rep(/const KNOWLEDGE_CATEGORIES = \[[\s\S]*?\r?\n\];/, () => { dataHits++; return 'const KNOWLEDGE_CATEGORIES = ' + jsonSafe(categories) + ';' })
rep(/const QUESTION_BANK = \{[\s\S]*?\r?\n\};/, () => { dataHits++; return 'const QUESTION_BANK = ' + jsonSafe(questionBank) + ';' })
rep(/\{\{学科名\}\}/g, () => data.subject || '学科')
rep(/\{\{副标题\}\}/g, () => data.subtitle || '期末复习')
rep(/\{\{学科图标\}\}/g, () => data.icon || '📚')

let slug = (data.subject || 'subject').replace(/[^\w一-龥]/g, '')
if (!slug) slug = 'subject'
rep(/const STORAGE_FAV = '[^']*'/, () => "const STORAGE_FAV = '" + slug + "_favorites'")
rep(/const STORAGE_WRONG = '[^']*'/, () => "const STORAGE_WRONG = '" + slug + "_wrongbook'")
if (/const STORAGE_PROGRESS = '[^']*'/.test(tpl)) {
  rep(/const STORAGE_PROGRESS = '[^']*'/, () => "const STORAGE_PROGRESS = '" + slug + "_progress'")
}
if (/const STORAGE_DONE = '[^']*'/.test(tpl)) {
  rep(/const STORAGE_DONE = '[^']*'/, () => "const STORAGE_DONE = '" + slug + "_done'")
}

const isV3 = tpl.includes('v3 Soft UI') || tpl.includes('--elev-card')
if (dataHits < 2) {
  console.error('错误: 模板数据占位未匹配替换（命中 ' + dataHits + '/2），请确认模板含 const KNOWLEDGE_CATEGORIES = [...] 与 const QUESTION_BANK = {...}')
  process.exit(1)
}

/* ---- 挂载可选扩展组件（并双保险校验 RV-KIT 统一样式已挂载） ---- */
const creative = collectCreatives(creativeInputs)
const hasCreative = creative.jsCount > 0 || creative.cssCount > 0
if (hasCreative && !tpl.includes('RV-KIT-STYLES')) {
  const slotCssPath = path.join(__dirname, '..', 'template-kit', 'styles', '06-creative-slots.css')
  if (fs.existsSync(slotCssPath)) {
    const slotCss = fs.readFileSync(slotCssPath, 'utf8')
    const stIdx = tpl.lastIndexOf('</style>')
    if (stIdx >= 0) {
      tpl = tpl.slice(0, stIdx) + '\n' + slotCss + '\n' + tpl.slice(stIdx)
      console.log('ℹ️ 已自动补挂载 template-kit 统一扩展组件样式（06-creative-slots.css）')
    }
  }
}
if (tpl.includes('/*__CREATIVE_CSS__*/')) {
  tpl = tpl.replace('/*__CREATIVE_CSS__*/', () => creative.css ? ('/* ── Creative Styles ── */\n' + creative.css) : '')
} else if (creative.css) {
  const stIdx = tpl.lastIndexOf('</style>')
  if (stIdx >= 0) tpl = tpl.slice(0, stIdx) + '\n/* ── Creative Styles ── */\n' + creative.css + '\n' + tpl.slice(stIdx)
}
if (tpl.includes('/*__CREATIVE_JS__*/')) {
  tpl = tpl.replace('/*__CREATIVE_JS__*/', () => creative.js ? ('// ── Creative Plugins ──\n' + creative.js) : '')
} else if (creative.js) {
  const bootMark = "document.addEventListener('DOMContentLoaded', init);"
  const bIdx = tpl.lastIndexOf(bootMark)
  if (bIdx >= 0) tpl = tpl.slice(0, bIdx) + '// ── Creative Plugins ──\n' + creative.js + '\n' + tpl.slice(bIdx)
}

/* ---- 最终 RGB 令牌兜底同步（防止手改 --color-accent/--color-header 后漏改 --accent-rgb/--header-rgb 残留冷蓝） ---- */
function syncThemeRgbTokens(html) {
  function toRgb(val) {
    if (!val) return null
    const s = String(val).trim()
    const m6 = s.match(/#([0-9a-f]{6})(?![0-9a-f])/i)
    if (m6) {
      const h = m6[1]
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)].join(', ')
    }
    const m3 = s.match(/#([0-9a-f]{3})(?![0-9a-f])/i)
    if (m3) {
      const h = m3[1]
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)].join(', ')
    }
    const mRgb = s.match(/rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/i)
    if (mRgb) return [mRgb[1], mRgb[2], mRgb[3]].join(', ')
    return null
  }
  const styleBlocks = html.match(/<style[^>]*>[\s\S]*?<\/style>/gi)
  if (!styleBlocks) return html
  const cssAll = styleBlocks.join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
  const lastVar = name => {
    const re = new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;}\\n]+)', 'g')
    let m, last = null
    while ((m = re.exec(cssAll))) last = m[1].trim()
    return last
  }
  const norm = s => (s || '').replace(/\s+/g, '')
  const fixes = []
  const accRgb = toRgb(lastVar('--color-accent'))
  if (accRgb && norm(lastVar('--accent-rgb')) !== norm(accRgb)) fixes.push('--accent-rgb: ' + accRgb + ';')
  const hdrRgb = toRgb(lastVar('--color-header'))
  if (hdrRgb && norm(lastVar('--header-rgb')) !== norm(hdrRgb)) fixes.push('--header-rgb: ' + hdrRgb + ';')
  if (!fixes.length) return html
  const stIdx = html.lastIndexOf('</style>')
  if (stIdx < 0) return html
  console.log('ℹ️ 已自动同步失步的主题 RGB 令牌: ' + fixes.join(' '))
  return html.slice(0, stIdx) + '\n/* auto-sync RGB tokens */\n:root { ' + fixes.join(' ') + ' }\n' + html.slice(stIdx)
}
tpl = syncThemeRgbTokens(tpl)

fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true })
fs.writeFileSync(outPath, tpl, 'utf8')

if (unresolvedRefs.length) {
  console.warn('警告: ' + unresolvedRefs.length + ' 处占位符找不到定义 — ' + unresolvedRefs.join(', ') + '（页面会显示「未定义结构」占位块）')
}

const report = [
  '--- 模板填充报告 ---',
  '模板: ' + tplPath + (isV3 ? ' [v3 Soft UI]' : ''),
  '数据: ' + dataPath,
  '输出: ' + outPath,
  '知识点分类: ' + categories.length + ' 章',
  '扩展组件: JS ' + creative.jsCount + ' 个 | CSS ' + creative.cssCount + ' 个' + (hasCreative ? '（统一样式已挂载）' : ''),
  'choice: ' + toChoice.length + ' | multi: ' + toMulti.length + ' | truefalse: ' + toTruefalse.length + ' | fill: ' + toFill.length + ' | terminology: ' + toTerminology.length + ' | essay: ' + toEssay.length,
  skipped.length ? '跳过题(非模板六类): ' + skipped.join(', ') : '无跳过题',
  'localStorage 键: ' + slug + '_favorites / ' + slug + '_wrongbook' + (isV3 ? ' / ' + slug + '_progress / ' + slug + '_done' : ''),
  '公式: math ' + mathCount + ' 条（KaTeX ' + (katexLoaded ? 'MathML' : '未载入') + '）| 结构式: chem ' + chemCount + ' 条（SVG）| 电路图: circuit ' + circuitCount + ' 条（透明 SVG）',
  unresolvedRefs.length ? '未解析占位符: ' + unresolvedRefs.join(', ') : '未解析占位符: 无'
].join('\n')
console.log(report)
const reportPath = outPath + '-fill-report.txt'
fs.writeFileSync(reportPath, report, 'utf8')
