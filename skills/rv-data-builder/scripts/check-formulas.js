#!/usr/bin/env node
/* check-formulas.js — concept.formulas 结构与状态校验（rv-data-builder 阶段自检 / rv-verifier 阶段①）
 *
 * 用法:
 *   node check-formulas.js <data.json>              结构校验（允许 placeholder 占位）
 *   node check-formulas.js <data.json> --require-verified   要求全部 verified，占位视为失败
 *   node check-formulas.js <data.json> --json       输出机器可读结果
 *
 * 校验项:
 *   F1  formulas 必须是对象，只允许 math / chem 两个键
 *   F2  id 全局唯一（跨概念不许重名，页面按 id 替换占位符）
 *   F3  math[].latex 非空、为字符串；禁止 $ 包裹（页面构建时才套定界符）
 *   F4  chem[].name 非空
 *   F5  chem 非占位必须有 smiles + verified===true + inchikey 形如 XXXXXXXX-XXXXXXXX-X
 *   F6  chem 占位必须有 placeholder===true 且 note 非空（说明为什么占位、待补什么）
 *   F7  --require-verified 下不允许任何 placeholder / verified!==true
 *   F8  chem[].style 只能 default|blue|mono
 *   F9  chem 非占位必须有 inchi（L4 指纹：InChIKey 会碰撞，只比 27 位不够）
 *   F10 chem 已出图（有 svg）时必须 verified===true，禁止未经校验就贴图
 *   F11 chem 非占位必须有 source（记录是哪个权威库的哪个 id，可回查）
 *   F12 禁止残留 ocrSmiles / ocr / sourceImage 字段（本流程已不采用图片 OCR 结构）
 */
'use strict'
const fs = require('fs')
const path = require('path')

const argv = process.argv.slice(2)
const dataPath = argv[0]
if (!dataPath) {
  console.error('用法: node check-formulas.js <data.json> [--require-verified] [--json]')
  process.exit(1)
}
const requireVerified = argv.includes('--require-verified')
const asJson = argv.includes('--json')

let data
try {
  data = JSON.parse(fs.readFileSync(path.resolve(dataPath), 'utf8').replace(/^\uFEFF/, ''))
} catch (e) {
  console.error('读取/解析 data.json 失败: ' + e.message)
  process.exit(1)
}

const fails = []
const warns = []
const ids = new Map()
let chemTotal = 0, chemVerified = 0, chemPlaceholder = 0, chemPending = 0, mathTotal = 0, circuitTotal = 0, circuitRendered = 0
const all = []

const INCHIKEY_RE = /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/
const STYLES = new Set(['default', 'blue', 'mono'])
const WHITE_FILL_RE = /fill\s*[:=]\s*"?(?:white|bg|#fff(?:fff)?|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i

;(data.categories || []).forEach(cat => {
  (cat.concepts || []).forEach(k => {
    const f = k.formulas
    if (f == null) return
    const tag = k.id + '「' + (k.title || '') + '」'
    if (typeof f !== 'object' || Array.isArray(f)) {
      fails.push('F1 ' + tag + ' formulas 不是对象')
      return
    }
    Object.keys(f).forEach(key => {
      if (key !== 'math' && key !== 'chem' && key !== 'circuit') fails.push('F1 ' + tag + ' formulas 含非法键 "' + key + '"（只允许 math / chem / circuit）')
    })

    ;(f.math || []).forEach((m, i) => {
      mathTotal++
      const where = tag + ' math[' + i + ']'
      if (!m || typeof m !== 'object') { fails.push('F3 ' + where + ' 不是对象'); return }
      if (!m.id) fails.push('F2 ' + where + ' 缺 id')
      if (!m.latex || typeof m.latex !== 'string') fails.push('F3 ' + where + ' 缺 latex')
      else if (/^\s*\$\$?|^\s*\\\[/.test(m.latex) || /\$\$?\s*$/.test(m.latex)) {
        fails.push('F3 ' + where + ' latex 自带 $ 定界符（去掉，构建时统一包裹）')
      }
      if (m.id) {
        if (ids.has(m.id)) fails.push('F2 id 重复 "' + m.id + '"（' + ids.get(m.id) + ' 与 ' + where + '）')
        else ids.set(m.id, where)
      }
      all.push({ conceptId: k.id, kind: 'math', id: m.id, note: m.note || '' })
    })

    ;(f.chem || []).forEach((c, i) => {
      chemTotal++
      const where = tag + ' chem[' + i + ']'
      if (!c || typeof c !== 'object') { fails.push('F4 ' + where + ' 不是对象'); return }
      if (!c.id) fails.push('F2 ' + where + ' 缺 id')
      if (!c.name) fails.push('F4 ' + where + ' 缺 name（化合物名，中文或英文必填其一）')
      if (c.style && !STYLES.has(c.style)) fails.push('F8 ' + where + ' style="' + c.style + '" 非法（default|blue|mono）')

      /* F12 不许残留图片 OCR 相关字段 */
      if (c.ocrSmiles != null || c.ocr != null || c.sourceImage != null) {
        fails.push('F12 ' + where + ' 残留 ocrSmiles/ocr/sourceImage 字段（已改为只用权威库结构，请删掉这些字段重跑）')
      }

      if (c.placeholder === true) {
        chemPlaceholder++
        if (!c.note) fails.push('F6 ' + where + ' 占位缺 note（写明原文何处提到、待补什么化合物）')
        if (requireVerified) fails.push('F7 ' + where + ' 仍为占位，交付前必须完成检索与校验')
      } else if (!requireVerified && !c.smiles && !c.svg && c.verified !== true) {
        /* 建模刚结束、尚未运行 build-formulas.py 查库的合规待检态（smiles 按护栏留空） */
        chemPending++
      } else {
        if (!c.smiles) fails.push('F5 ' + where + ' 非占位但缺 smiles')
        if (c.verified !== true) fails.push('F5 ' + where + ' verified 未置 true（必须经 PubChem 定案 + ChEBI 复核的四级校验）')
        if (!c.inchikey) fails.push('F5 ' + where + ' 缺 inchikey')
        else if (!INCHIKEY_RE.test(c.inchikey)) fails.push('F5 ' + where + ' inchikey 格式非法: ' + c.inchikey)
        if (!c.inchi) fails.push('F9 ' + where + ' 缺 inchi（L4 指纹判据，InChIKey 有碰撞风险）')
        if (!c.source) fails.push('F11 ' + where + ' 缺 source（应记录权威库标识，如 PubChem CID 2244）')
        if (c.verified === true) chemVerified++
      }
      if (c.svg && c.verified !== true) {
        fails.push('F10 ' + where + ' 已有 svg 但 verified 不为 true（未经权威校验的图禁止入库）')
      }
      if (c.id) {
        if (ids.has(c.id)) fails.push('F2 id 重复 "' + c.id + '"（' + ids.get(c.id) + ' 与 ' + where + '）')
        else ids.set(c.id, where)
      }
      all.push({ conceptId: k.id, kind: 'chem', id: c.id, name: c.name, placeholder: !!c.placeholder, verified: !!c.verified, where })
    })

    ;(f.circuit || []).forEach((cir, i) => {
      circuitTotal++
      const where = tag + ' circuit[' + i + ']'
      if (!cir || typeof cir !== 'object') { fails.push('F13 ' + where + ' 不是对象'); return }
      if (!cir.id) fails.push('F2 ' + where + ' 缺 id')
      if (!cir.name) fails.push('F13 ' + where + ' 缺 name（电路图名称）')
      /* 建模阶段允许仅填 id + name + (sourceImage/note) 待内容结构化（2.5.6）提取透明图或重绘；--require-verified 强制要求已产出 svg 或 imageDataUri */
      if (!cir.code && !cir.svg && !cir.imageDataUri && !cir.sourceImage && !cir.note) {
        fails.push('F13 ' + where + ' 缺 sourceImage/code/svg/imageDataUri 且未填拓扑 note')
      }
      if (cir.svg) {
        circuitRendered++
        if (!String(cir.svg).trim().startsWith('<svg')) fails.push('F14 ' + where + ' svg 不是合法 <svg> 元素')
        if (WHITE_FILL_RE.test(String(cir.svg))) fails.push('F14 ' + where + ' svg 含白色填充（必须全透明，请运行 render-circuit.py 净化）')
      } else if (cir.imageDataUri) {
        circuitRendered++
        if (!/^data:image\/(png|svg\+xml|webp);base64,/i.test(String(cir.imageDataUri))) {
          fails.push('F14 ' + where + ' imageDataUri 格式非法（需为去白底透明 PNG/SVG Data URI）')
        }
      } else if (requireVerified) {
        fails.push('F14 ' + where + ' 尚未生成 svg 或 imageDataUri（请在第 4 步运行 render-circuit.py <data.json> --write）')
      }
      if (cir.id) {
        if (ids.has(cir.id)) fails.push('F2 id 重复 "' + cir.id + '"（' + ids.get(cir.id) + ' 与 ' + where + '）')
        else ids.set(cir.id, where)
      }
      all.push({ conceptId: k.id, kind: 'circuit', id: cir.id, name: cir.name || '' })
    })
  })
})

/* 有 chem 声明但从未被 content 引用 → 只是提示，不算失败（题库也可能引用） */
const corpus = JSON.stringify(data)
all.forEach(a => {
  if (a.id && corpus.indexOf('[[' + a.kind + ':' + a.id + ']]') < 0) {
    warns.push('W1 ' + a.kind + ' "' + a.id + '" 已定义但 content 中未出现 [[' + a.kind + ':' + a.id + ']] 引用')
  }
})

const result = {
  chem_total: chemTotal,
  chem_verified: chemVerified,
  chem_pending: chemPending,
  chem_placeholder: chemPlaceholder,
  math_total: mathTotal,
  circuit_total: circuitTotal,
  circuit_rendered: circuitRendered,
  fail: fails.length,
  warn: warns.length,
  fails,
  warns
}

if (asJson) {
  console.log(JSON.stringify(result, null, 2))
} else {
  console.log('=== formulas 结构校验 ===')
  console.log('chem ' + chemTotal + ' 条（verified ' + chemVerified + ' / 待查库 ' + chemPending + ' / 占位 ' + chemPlaceholder + '）| math ' + mathTotal + ' 条 | circuit ' + circuitTotal + ' 条（已渲染 ' + circuitRendered + '）')
  if (fails.length) {
    console.log('\n[FAIL] ' + fails.length + ' 项')
    fails.slice(0, 40).forEach(s => console.log('  ✗ ' + s))
    if (fails.length > 40) console.log('  … 另有 ' + (fails.length - 40) + ' 项')
  }
  if (warns.length) {
    console.log('\n[WARN] ' + warns.length + ' 项')
    warns.slice(0, 15).forEach(s => console.log('  ! ' + s))
  }
  if (!fails.length) console.log('\n[PASS] 结构合法' + (requireVerified ? '，且全部两库校验通过' : ''))
}
process.exit(fails.length ? 1 : 0)
