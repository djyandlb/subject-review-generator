#!/usr/bin/env node
/* scan-formulas.js — 公式 / 化学式 候选扫描器（rv-data-builder 第 5.5 步辅助）
 *
 * 用法:
 *   node scan-formulas.js <data.json>                    只扫描并打印报告
 *   node scan-formulas.js <data.json> --out cand.json     报告另存 JSON（交给 AI 逐条确认）
 *   node scan-formulas.js <data.json> --strict             存在未标记候选时退出码 2
 *
 * 职责边界：
 *   本脚本只做「发现」，不做「判定」。判定由 AI 读候选后写入 concept.formulas。
 *   扫描器宁可多报（假阳性由 AI 剔除），不可漏报——漏一个 = 页面少一张结构式。
 *
 * 识别的两类对象：
 *   chem  化学式 / 结构式 / 分子结构   → 需要 SMILES + InChIKey 联网校验后出 SVG
 *   math  数学/物理公式、方程、定理式  → 需要 LaTeX 后出 KaTeX
 */
'use strict'
const fs = require('fs')
const path = require('path')

const argv = process.argv.slice(2)
const dataPath = argv[0]
if (!dataPath) {
  console.error('用法: node scan-formulas.js <data.json> [--out cand.json] [--strict]')
  process.exit(1)
}
const outIdx = argv.indexOf('--out')
const outPath = outIdx >= 0 ? argv[outIdx + 1] : null
const strict = argv.includes('--strict')

let data
try {
  data = JSON.parse(fs.readFileSync(path.resolve(dataPath), 'utf8').replace(/^\uFEFF/, ''))
} catch (e) {
  console.error('读取/解析 data.json 失败（请确认 UTF-8 JSON）: ' + e.message)
  process.exit(1)
}

/* ── 文本归一化：先剥除已标占位符与代码标签，保留 sub/sup 结构线索，再压缩空白 ── */
const plain = s => String(s || '')
  .replace(/\[\[(?:math|chem|circuit):[A-Za-z0-9_\-]+\]\]/g, ' ')
  .replace(/<math\b[\s\S]*?<\/math>/gi, ' ')
  .replace(/<code\b[\s\S]*?<\/code>/gi, ' ')
  .replace(/<sub[^>]*>([^<]{1,12})<\/sub>/gi, '_$1')
  .replace(/<sup[^>]*>([^<]{1,12})<\/sup>/gi, '^$1')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<\/(p|div|li|tr|h[1-6])>/gi, ' ')
  .replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&minus;/gi, '−')
  .replace(/&middot;/gi, '·')
  .replace(/&times;/gi, '×')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim()

/* ── 规则 1：化学式字面量 C6H12O6 / H2SO4 / Ca(OH)2 ──
 * 判定要点：至少 2 个元素片段，且元素符号必须落在真实元素集合内，
 * 否则 "ADP" "KCl" 之外的普通大写缩写（如 DNA、ATP）会被误判成化学式。 */
const ELEMENT = new Set(('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn '
  + 'Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu '
  + 'Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm '
  + 'Bk Cf Es Fm Md No Lr').split(' '))

const RE_FORMULA = /(?:\(?[A-Z][a-z]?\d*\)?\d*){2,}/g
function looksLikeFormula(tok) {
  if (tok.length < 3 || tok.length > 40) return false
  const parts = tok.match(/[A-Z][a-z]?|\d+|\(|\)/g) || []
  const els = parts.filter(p => /^[A-Z]/.test(p))
  if (els.length < 2) return false
  /* 每个元素符号必须在元素表内，且不能出现连续 4 个以上纯大写（DNA/ATP/CPU 这类缩写） */
  if (!els.every(e => ELEMENT.has(e))) return false
  if (/^[A-Z]{3,}$/.test(tok)) return false
  /* 至少有一个数字（C6H12O6 有），或两元素以上且都是常见无机物写法（NaCl/HCl 无数字） */
  const hasDigit = /\d/.test(tok)
  const allShort = els.every(e => e.length <= 2)
  return hasDigit || (allShort && els.length >= 2 && els.length <= 4)
}

/* ── 规则 2：公式判定分强弱两级 ──
 * 教训：首版把 → · ² 全当公式信号，97 卡里报出 173 个候选，等于没报。
 * 强信号 = 一定该出公式；弱信号 = 可能，只提示不计入漏标。
 *   strong: 真等式 / √∑∫∂≈≤≥≠∝∞ / 字母带上下标
 *   weak  : 单独希腊字母 / 公式类关键词（正文只是提到「运动方程」这个名字，不含式子）
 */
const STRONG_SYMBOL = /[√∑∫∮∂≈≤≥≠∝∞]/
const SUBSUP = /[A-Za-z\u0391-\u03c9][²³⁴ⁿ⁰¹⁵⁶⁷⁸⁹]|[A-Za-z\u0391-\u03c9][_^]\{?[A-Za-z0-9]/
/* 真等式：先剥离 URL，匹配含运算或复杂右侧的代数等式（兼容 ASCII 与 Unicode − · × 及 _/^ 上下标） */
const TRUE_EQ = /(?<![A-Za-z0-9\u0391-\u03c9\/:])[A-Za-z\u0391-\u03c9][A-Za-z0-9\u0391-\u03c9\u2080-\u209c_^()\[\]{}\s'′″*\/\-+−·×]{0,36}=\s*[^=\s，。；！？、）)][^，。；！？]{1,64}/g
const RAW_FRAC = /[A-Za-z\u0391-\u03c9][A-Za-z0-9_^]{0,6}\s*\/\s*\([^()]{2,28}\)|\([^()]{2,28}\)\s*\/\s*[A-Za-z0-9_^()]{1,16}/g
const GREEK = /[\u0391-\u03c9]/
const MATH_WORD = /(公式|方程|方程式|定理|定律|表达式|运动方程|平衡方程|特征方程|频率方程|微分方程|积分|导数|偏导|矩阵|行列式)/
const CHEM_WORD = /(分子式|结构式|结构简式|化学式|分子结构|骨架式|构造式|官能团|同分异构|立体结构)/

/* ── 已有 formulas 索引 ── */
const declared = { chem: new Map(), math: new Map() }
function collectDeclared(catId, concept) {
  const f = concept.formulas
  if (!f || typeof f !== 'object') return
  ;(f.chem || []).forEach(c => { if (c && c.id) declared.chem.set(c.id, { catId, conceptId: concept.id, name: c.name, placeholder: !!c.placeholder, verified: !!c.verified }) })
  ;(f.math || []).forEach(m => { if (m && m.id) declared.math.set(m.id, { catId, conceptId: concept.id, note: m.note || '' }) })
}

const chemCandidates = []
const mathCandidates = []
const alreadyDeclared = []

function scanText(text, where) {
  const raw = String(text || '')
  const t = plain(raw)
  if (!t) return
  const hits = []

  /* ── 化学式 ── */
  const toks = t.match(RE_FORMULA) || []
  const chemToks = [...new Set(toks.filter(looksLikeFormula))]
  const mChem = t.match(CHEM_WORD)
  if (chemToks.length) {
    hits.push({ kind: 'chem', level: 'strong', why: '化学式字面量', tokens: chemToks })
  } else if (mChem) {
    hits.push({ kind: 'chem', level: 'strong', why: '含「' + mChem[0] + '」，需结构图' })
  }

  /* ── 公式：强信号（已剥离 [[math:id]]，故此处命中的均为正文残留未转公式） ── */
  const tNoUrl = t.replace(/https?:\/\/\S+/gi, ' ')
  const eqs = [...new Set((tNoUrl.match(TRUE_EQ) || []).map(s => s.trim()).filter(s => s.length >= 4 && !/^\d{4}\/\d{1,2}/.test(s)))]
  const fracs = [...new Set((tNoUrl.match(RAW_FRAC) || []).map(s => s.trim()))]
  const strongSymbol = tNoUrl.match(STRONG_SYMBOL)
  const subSup = tNoUrl.match(SUBSUP)
  if (eqs.length) {
    hits.push({ kind: 'math', level: 'strong', why: '未转裸等式 ×' + eqs.length, expr: eqs.slice(0, 4).join('  ／  ') })
  } else if (fracs.length) {
    hits.push({ kind: 'math', level: 'strong', why: '未转裸分式 ×' + fracs.length, expr: fracs.slice(0, 4).join('  ／  ') })
  } else if (strongSymbol) {
    hits.push({ kind: 'math', level: 'strong', why: '数学符号 ' + strongSymbol[0] })
  } else if (subSup && /[=+\-−\/·×()]/.test(tNoUrl)) {
    hits.push({ kind: 'math', level: 'strong', why: '带上下标裸算式 ' + subSup[0] })
  } else {
    /* ── 弱信号：只提示 ── */
    const mWord = t.match(MATH_WORD)
    const greek = t.match(GREEK)
    if (mWord) hits.push({ kind: 'math', level: 'weak', why: '关键词「' + mWord[0] + '」（无式子）' })
    else if (greek) hits.push({ kind: 'math', level: 'weak', why: '希腊字母 ' + greek[0] + '（无式子）' })
  }

  hits.forEach(h => {
    const rec = { where, kind: h.kind, level: h.level, why: h.why, sample: t.slice(0, 90) }
    if (h.tokens && h.tokens.length) rec.tokens = h.tokens
    if (h.expr) rec.expr = h.expr
    ;(h.kind === 'chem' ? chemCandidates : mathCandidates).push(rec)
  })
}

let conceptCount = 0
let conceptWithFormulas = 0
;(data.categories || []).forEach(cat => {
  (cat.concepts || []).forEach(k => {
    conceptCount++
    collectDeclared(cat.id, k)
    if (k.formulas && ((k.formulas.chem || []).length || (k.formulas.math || []).length)) {
      conceptWithFormulas++
      alreadyDeclared.push({ conceptId: k.id, title: k.title, chem: (k.formulas.chem || []).length, math: (k.formulas.math || []).length })
    }
    scanText(k.content, 'concept:' + k.id + ':' + (k.title || ''))
    scanText(k.summary, 'concept-summary:' + k.id)
  })
})
;(data.questions || []).forEach(q => {
  scanText(q.stem, 'question:' + q.id + ':stem')
  ;(q.options || []).forEach((o, i) => scanText(o, 'question:' + q.id + ':opt' + i))
  scanText(q.explanation, 'question:' + q.id + ':explanation')
})

/* ── 报告 ── */
const byWhere = list => {
  const m = new Map()
  list.forEach(r => { const k = r.where.split(':').slice(0, 2).join(':'); if (!m.has(k)) m.set(k, []); m.get(k).push(r) })
  return m
}
const chemMap = byWhere(chemCandidates)
const mathMap = byWhere(mathCandidates)
const declaredByConcept = new Set(alreadyDeclared.map(d => d.conceptId))
const strongOf = list => list.filter(r => r.level === 'strong').length > 0

const missing = []
const missingSeen = new Set()
for (const [k, list] of chemMap) {
  const cid = k.split(':')[1]
  const key = cid + '|chem'
  if (!declaredByConcept.has(cid) && !missingSeen.has(key)) { missingSeen.add(key); missing.push({ conceptId: cid, kind: 'chem', where: k, why: list[0].why }) }
}
for (const [k, list] of mathMap) {
  const cid = k.split(':')[1]
  const key = cid + '|math'
  /* 关键修复：不再因该概念卡「已有 1 条 formulas」就放过正文剩余裸公式！
     plain() 已提前剥掉 [[math:id]]，此处仍命中强信号说明该卡仍有漏网未转公式。 */
  if (strongOf(list) && !missingSeen.has(key)) {
    missingSeen.add(key)
    missing.push({ conceptId: cid, kind: 'math', where: k, why: list[0].why, expr: list[0].expr || '' })
  }
}
const strongChem = [...chemMap].filter(([, v]) => strongOf(v))
const strongMath = [...mathMap].filter(([, v]) => strongOf(v))

const report = {
  data: path.resolve(dataPath),
  concept_total: conceptCount,
  concept_with_formulas: conceptWithFormulas,
  chem_strong: strongChem.length,
  math_strong: strongMath.length,
  weak_total: [...chemMap, ...mathMap].filter(([, v]) => !strongOf(v)).length,
  unmarked: missing.length,
  chem: [...chemMap].map(([k, v]) => ({ where: k, level: v[0].level, count: v.length, why: v.map(x => x.why), tokens: [...new Set(v.flatMap(x => x.tokens || []))], sample: v[0].sample })),
  math: [...mathMap].map(([k, v]) => ({ where: k, level: v[0].level, count: v.length, why: v.map(x => x.why), expr: v.map(x => x.expr).filter(Boolean).slice(0, 3), sample: v[0].sample })),
  declared: alreadyDeclared,
  missing
}

console.log('=== 公式 / 化学式 候选扫描 ===')
console.log('概念总数              ' + conceptCount)
console.log('已带 formulas 的概念    ' + conceptWithFormulas)
console.log('化学式强候选概念        ' + strongChem.length)
console.log('公式强候选概念          ' + strongMath.length)
console.log('弱提示概念（仅供参考）  ' + report.weak_total)
console.log('疑似漏标（仅强候选）    ' + missing.length)

if (strongChem.length) {
  console.log('\n--- 化学式候选 ---')
  strongChem.slice(0, 25).forEach(([k, v]) => {
    const toks = [...new Set(v.flatMap(x => x.tokens || []))]
    console.log('  ' + k + '  ' + v[0].why + (toks.length ? '  字面量: ' + toks.join(', ') : ''))
  })
}
if (strongMath.length) {
  console.log('\n--- 公式候选（前 25，带原式）---')
  strongMath.slice(0, 25).forEach(([k, v]) => {
    const expr = v.map(x => x.expr).filter(Boolean)[0]
    console.log('  ' + k + '  ' + v[0].why)
    if (expr) console.log('      ' + expr)
  })
}
const weakList = [...mathMap].filter(([, v]) => !strongOf(v))
if (weakList.length) {
  console.log('\n--- 弱提示（正文提到公式名但无式子，忽略即可）（前 10）---')
  weakList.slice(0, 10).forEach(([k, v]) => console.log('  ' + k + '  ' + v[0].why))
}
if (missing.length) {
  console.log('\n--- 疑似漏标（有强候选但该概念无 formulas 字段）---')
  missing.slice(0, 40).forEach(m => console.log('  ' + m.conceptId + ' [' + m.kind + ']  ' + m.why))
  if (missing.length > 40) console.log('  … 另有 ' + (missing.length - 40) + ' 处')
}
if (declared.chem.size || declared.math.size) {
  const ph = [...declared.chem.values()].filter(c => c.placeholder).length
  console.log('\n已声明: chem ' + declared.chem.size + ' 条（其中占位 ' + ph + ' 条）| math ' + declared.math.size + ' 条')
}

if (outPath) {
  fs.writeFileSync(path.resolve(outPath), JSON.stringify(report, null, 2), 'utf8')
  console.log('\n报告已写出: ' + path.resolve(outPath))
}

/* --strict：有疑似漏标即失败，逼 AI 把候选逐条判过一遍 */
if (strict && missing.length) {
  console.error('\n[FAIL] 存在 ' + missing.length + ' 处未标记候选——逐条判定后写入 concept.formulas 再重跑')
  process.exit(2)
}
process.exit(0)
