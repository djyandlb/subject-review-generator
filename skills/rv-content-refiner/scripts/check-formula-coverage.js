#!/usr/bin/env node
/* check-formula-coverage.js — 公式/化学式占位符闭环校验（rv-content-refiner 阶段自检）
 *
 * 用法:
 *   node check-formula-coverage.js <data.json>
 *   node check-formula-coverage.js <data.json> --katex <katex.min.js>
 *
 * 校验项:
 *   C1  content 里每个 [[chem:id]] / [[math:id]] 都能在 concept.formulas 找到定义（定义缺失 = 页面漏图）
 *   C2  每个定义都至少被引用一次（定义没人用 = 白算一遍）
 *   C3  chem 条目已校验（verified===true）、有 inchikey、有 svg；不得残留 placeholder
 *   C4  math 条目的 latex 能被 KaTeX 解析（--katex 未提供且找不到内置 katex 时跳过该项）
 *   C5  不存在只写在 formulas 里、却忘了在正文插入占位符的「文档里有图但读者看不到」
 *   C6  chem 必须有 inchi（L4 指纹判据，InChIKey 27 位存在碰撞风险，只比 Key 不够）
 *   C7  chem 必须有 source（记录权威库标识，可回查是哪个库的哪个条目）
 *   C8  不许残留 ocrSmiles / ocr / sourceImage（本流程已不采用图片 OCR 结构，出图只用权威库）
 *
 * 退出码: 0 通过 / 1 存在 FAIL
 */
'use strict'
const fs = require('fs')
const path = require('path')

const argv = process.argv.slice(2)
const dataPath = argv[0]
if (!dataPath) {
  console.error('用法: node check-formula-coverage.js <data.json> [--katex <katex.min.js>]')
  process.exit(1)
}
const katexArgIdx = argv.indexOf('--katex')
const katexArg = katexArgIdx >= 0 ? argv[katexArgIdx + 1] : null
const allowRawMath = argv.includes('--allow-raw-math')

let data
try {
  data = JSON.parse(fs.readFileSync(path.resolve(dataPath), 'utf8').replace(/^\uFEFF/, ''))
} catch (e) {
  console.error('读取/解析 data.json 失败: ' + e.message)
  process.exit(1)
}

/* ── 定位 KaTeX（可选能力，找不到只降级不失败） ── */
let katex = null
const katexCandidates = [
  katexArg,
  path.join(__dirname, '..', '..', 'chem-math-render', 'vendor', 'katex', 'katex.min.js'),
  path.join(__dirname, '..', '..', 'subject-review-generator', 'vendor', 'katex', 'katex.min.js'),
  path.join(__dirname, '..', '..', '..', 'subject-review-generator', 'vendor', 'katex', 'katex.min.js')
].filter(Boolean)
for (const c of katexCandidates) {
  if (katex) break
  try { if (fs.existsSync(c)) katex = require(path.resolve(c)) } catch (e) { /* 继续找 */ }
}

const fails = []
const warns = []
const defined = new Map()   // id -> {kind, conceptId, entry}
const refs = new Map()      // id -> [{conceptId, kind}]

const RE_REF = /\[\[(chem|math|circuit):([A-Za-z0-9_\-]+)\]\]/g
const WHITE_FILL_RE = /fill\s*[:=]\s*"?(?:white|bg|#fff(?:fff)?|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i

const concepts = []
;(data.categories || []).forEach(cat => (cat.concepts || []).forEach(k => concepts.push(k)))

/* 先收定义 */
concepts.forEach(k => {
  const f = k.formulas
  if (!f || typeof f !== 'object') return
  ;(f.chem || []).forEach(c => { if (c && c.id) defined.set(c.id, { kind: 'chem', conceptId: k.id, entry: c }) })
  ;(f.math || []).forEach(m => { if (m && m.id) defined.set(m.id, { kind: 'math', conceptId: k.id, entry: m }) })
  ;(f.circuit || []).forEach(cir => { if (cir && cir.id) defined.set(cir.id, { kind: 'circuit', conceptId: k.id, entry: cir }) })
})

/* 再收引用（概念正文 + 题干/选项/解析都算） */
function scanRefs(text, where, conceptId) {
  const s = String(text || '')
  let m
  RE_REF.lastIndex = 0
  while ((m = RE_REF.exec(s))) {
    const kind = m[1]
    const id = m[2]
    if (!refs.has(id)) refs.set(id, [])
    refs.get(id).push({ where, kind, conceptId })
  }
}
/* 递归扫描节点中所有字符串字段（跳过 formulas 定义子树），兼容路线 B 学科扩展字段 */
function scanNodeRefs(node, where, conceptId) {
  if (typeof node === 'string') {
    scanRefs(node, where, conceptId)
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => scanNodeRefs(v, where + '[' + i + ']', conceptId))
  } else if (node && typeof node === 'object') {
    Object.keys(node).forEach(k => {
      if (k === 'formulas') return
      scanNodeRefs(node[k], where + ':' + k, conceptId)
    })
  }
}
concepts.forEach(k => scanNodeRefs(k, 'concept:' + k.id, k.id))
;(data.questions || []).forEach(q => scanNodeRefs(q, 'question:' + q.id, q.chapter || ''))

/* C1 引用必须有定义 */
for (const [id, list] of refs) {
  if (!defined.has(id)) {
    fails.push('C1 占位符 [[' + list[0].kind + ':' + id + ']] 在 ' + list[0].where + ' 被引用，但没有任何 concept.formulas 定义它')
  } else if (defined.get(id).kind !== list[0].kind) {
    fails.push('C1 占位符 [[XXX:' + id + ']] 类型与定义不符（引用为 ' + list[0].kind + '，定义为 ' + defined.get(id).kind + '）')
  }
}

/* C2 / C3 / C4 / C5 */
for (const [id, def] of defined) {
  const used = refs.get(id) || []
  if (!used.length) {
    fails.push('C5 ' + def.kind + ' "' + id + '"（' + (def.entry.name || def.entry.note || '') + '）已定义但正文未插 [[' + def.kind + ':' + id + ']]——读者看不到它')
  }

  if (def.kind === 'chem') {
    const c = def.entry
    if (c.placeholder) fails.push('C3 chem "' + id + '" 仍为占位（' + (c.note || '无 note') + '），交付前必须检索补全')
    if (c.verified !== true) fails.push('C3 chem "' + id + '" verified 未置 true（未经 InChIKey 校验）')
    if (!c.inchikey) fails.push('C3 chem "' + id + '" 缺 inchikey')
    if (!c.svg) fails.push('C3 chem "' + id + '" 缺 svg（未渲染，跑 build-formulas.py）')
    if (!c.inchi) fails.push('C6 chem "' + id + '" 缺 inchi（InChIKey 有碰撞风险，须存完整 InChI）')
    if (!c.source) fails.push('C7 chem "' + id + '" 缺 source（应记录权威库标识）')
    if (c.ocrSmiles != null || c.ocr != null || c.sourceImage != null) {
      fails.push('C8 chem "' + id + '" 残留 OCR 字段（已改为只用权威库结构，删掉 ocrSmiles/ocr/sourceImage）')
    }
  } else if (def.kind === 'circuit') {
    const cir = def.entry
    if (!cir.svg && !cir.imageDataUri) fails.push('C9 circuit "' + id + '" 缺 svg 或 imageDataUri（未出图，请运行 render-circuit.py <data.json> --write）')
    else if (cir.svg && WHITE_FILL_RE.test(String(cir.svg))) fails.push('C9 circuit "' + id + '" svg 含白色填充（必须全透明背景无白块）')
  } else {
    const m = def.entry
    if (!m.latex) fails.push('C4 math "' + id + '" 缺 latex')
    else if (katex) {
      try {
        katex.renderToString(m.latex, { throwOnError: true, displayMode: true, output: 'mathml' })
      } catch (e) {
        fails.push('C4 math "' + id + '" latex 无法被 KaTeX 解析: ' + String(e.message || e).slice(0, 120))
      }
    }
  }
}

/* ── C10：正文/题库残留高置信度裸数学公式检测（防 AI 偷懒用 <sub> + / 手打公式漏网） ── */
function detectRawMathLeaks(text) {
  let s = String(text || '')
  /* 剥离已占位公式、已渲染 MathML、代码块、URL、HTML 实体与增强标记块头 */
  s = s
    .replace(/\[\[(?:math|chem|circuit):[A-Za-z0-9_\-]+\]\]/g, ' ')
    .replace(/<math\b[\s\S]*?<\/math>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<code\b[\s\S]*?<\/code>/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/<sub[^>]*>([^<]{1,12})<\/sub>/gi, '_$1')
    .replace(/<sup[^>]*>([^<]{1,12})<\/sup>/gi, '^$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&minus;/gi, '−')
    .replace(/&middot;/gi, '·')
    .replace(/&times;/gi, '×')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
  if (!s) return []

  const leaks = []
  /* 1) 裸 LaTeX 命令残留 */
  const rawTex = s.match(/\\(?:frac|sqrt|sum|int|partial|ddot|dot|boldsymbol|alpha|beta|omega|theta|lambda)\b/g)
  if (rawTex) leaks.push('裸 LaTeX: ' + [...new Set(rawTex)].slice(0, 3).join(', '))

  /* 2) 高置信度代数方程/推导式：左侧变量（或比值）= 右侧含运算符（/、+、-、−、·、×、^、()） */
  const eqRe = /(?<![A-Za-z0-9\u0391-\u03c9\/:])([A-Za-z\u0391-\u03c9][A-Za-z0-9\u0391-\u03c9_^()\/·×+\-−\s]{0,28})=\s*([A-Za-z0-9\u0391-\u03c9_^()\/·×+\-−√∑∫.\s]{2,72})/g
  let m
  while ((m = eqRe.exec(s))) {
    const lhs = m[1].trim()
    const rhs = m[2].trim().replace(/[，。；！？、）)]+$/, '')
    const full = (lhs + ' = ' + rhs).trim()
    /* 排除纯数值参数赋值（如 RL = 8、V = 12V）和纯单变量等式（如 R1 = R2）；
       只要左右任一侧出现运算符号（/、+、-、−、·、×、^、括号嵌套、√∑∫）即为漏网公式 */
    const hasOp = /[\/+−·×^√∑∫]|\([^()]{2,}\)|[A-Za-z0-9_]\s*-\s*[A-Za-z0-9_]/.test(lhs + ' ' + rhs)
    const isAsciiIdOnly = /^[A-Za-z_][A-Za-z0-9_]*$/.test(lhs) && /^[A-Za-z0-9_.+-]+$/.test(rhs) && !/[\/·×^()]/.test(rhs)
    if (hasOp && !isAsciiIdOnly && full.length >= 7) {
      leaks.push(full.slice(0, 64))
    }
  }

  /* 3) 无等号但明显的嵌套括号分式，如 (R3/(R2+R3)) 或 R3/(R2+R3) */
  const fracRe = /[A-Za-z\u0391-\u03c9][A-Za-z0-9_]{0,6}\s*\/\s*\([A-Za-z0-9\u0391-\u03c9_+\-−·×\s]{3,28}\)/g
  while ((m = fracRe.exec(s))) {
    const hit = m[0].trim()
    if (!leaks.some(l => l.includes(hit))) leaks.push(hit)
  }

  return [...new Set(leaks)]
}

const rawMathLeaks = []
if (!allowRawMath) {
  concepts.forEach(k => {
    const hits = detectRawMathLeaks(k.content)
    if (hits.length) rawMathLeaks.push({ where: 'concept:' + k.id + '「' + (k.title || '') + '」', hits })
  })
  ;(data.questions || []).forEach(q => {
    const hits = [
      ...detectRawMathLeaks(q.stem),
      ...detectRawMathLeaks(q.explanation),
      ...detectRawMathLeaks(q.answer)
    ]
    if (hits.length) rawMathLeaks.push({ where: 'question:' + q.id, hits: [...new Set(hits)] })
  })
  rawMathLeaks.forEach(item => {
    fails.push(
      'C10 漏网裸公式 ' + item.where + ' → ' + item.hits.slice(0, 3).join(' ｜ ') +
      '（禁止用 <sub> + / 手打公式，请转入 formulas.math[] 并插 [[math:id]]，行内短式可设 "display":"inline"）'
    )
  })
}

if (!katex) warns.push('未找到 KaTeX，C4（latex 语法）本轮跳过——可用 --katex <path> 指定')

const result = {
  concepts: concepts.length,
  defined: defined.size,
  referenced: refs.size,
  chem: [...defined.values()].filter(d => d.kind === 'chem').length,
  math: [...defined.values()].filter(d => d.kind === 'math').length,
  circuit: [...defined.values()].filter(d => d.kind === 'circuit').length,
  katex: !!katex,
  fail: fails.length,
  warn: warns.length
}

console.log('=== 公式/化学式 占位符闭环校验 ===')
console.log('概念 ' + result.concepts + ' | 定义 ' + result.defined + '（chem ' + result.chem + ' / math ' + result.math + ' / circuit ' + result.circuit + '）| 被引用 ' + result.referenced)
console.log('KaTeX: ' + (katex ? '可用' : '未加载'))
if (fails.length) {
  console.log('\n[FAIL] ' + fails.length + ' 项')
  fails.slice(0, 40).forEach(s => console.log('  ✗ ' + s))
  if (fails.length > 40) console.log('  … 另有 ' + (fails.length - 40) + ' 项')
}
if (warns.length) {
  console.log('\n[WARN]')
  warns.forEach(s => console.log('  ! ' + s))
}
if (!fails.length) console.log('\n[PASS] 占位符与定义一一对应，chem 已经两库交叉校验（含完整 InChI）并出图')

if (argv.includes('--json')) console.log('\n' + JSON.stringify(result, null, 2))
process.exit(fails.length ? 1 : 0)
