#!/usr/bin/env node
/* build-from-kit.js — 基于 template-kit/ 模块化结构件的统一单文件组装器
 *
 * 用法：
 *   1) 重建干净空壳 v3 模板（替换原单文件模板）：
 *      node build-from-kit.js --out-template [目标模板路径]
 *
 *   2) 一步构建单文件复习网页（路线 A 兜底 / 路线 B 原模板创意扩展统一入口）：
 *      node build-from-kit.js --data <data.json> --out <index.html> [--theme <theme.css>] [--creative <dir-or-file> ...]
 *
 * 特点：
 *   - 永远沿用 template-kit/styles/ 的统一 Soft UI 视觉基因、知识卡与掌握度体系
 *   - --theme 智能逐条 upsert :root 变量（先剥注释防吞变量）并追加选择器覆写
 *   - --creative 支持传单个 .js/.css 文件或整个目录（按文件名排序内联进创意槽位）
 *   - 内置共享 formula-renderer.js 自动展开全部 KaTeX MathML 与化学内联 SVG
 */
'use strict'
const fs = require('fs')
const path = require('path')
const { expandData } = require('./lib/formula-renderer')

const SKILL_ROOT = path.join(__dirname, '..')
const KIT_DIR = path.join(SKILL_ROOT, 'template-kit')
const DEFAULT_TPL_OUT = path.join(SKILL_ROOT, 'samples', '基础模板-复习页-v3.html')

function parseArgs(argv) {
  const opts = { outTemplate: false, templateOut: DEFAULT_TPL_OUT, data: null, out: null, theme: null, creatives: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--out-template') {
      opts.outTemplate = true
      if (argv[i + 1] && !argv[i + 1].startsWith('--')) opts.templateOut = path.resolve(argv[++i])
    } else if (a === '--data') {
      opts.data = argv[++i]
    } else if (a === '--out') {
      opts.out = argv[++i]
    } else if (a === '--theme') {
      opts.theme = argv[++i]
    } else if (a === '--creative') {
      opts.creatives.push(argv[++i])
    }
  }
  return opts
}

function readSortedDir(dir, ext) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter(f => f.endsWith(ext))
    .sort()
    .map(f => ({ name: f, text: fs.readFileSync(path.join(dir, f), 'utf8') }))
}

function colorToRgbTriplet(val) {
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

// 逐条 upsert 全部 :root 块（先剥 CSS 块注释防第一条声明被吞），自动同步派生 --accent-rgb / --header-rgb
function applyThemeCss(baseCss, themeCss) {
  if (!themeCss || !themeCss.trim()) return baseCss
  const rootRe = /:root\s*\{([\s\S]*?)\}/
  const rootReAll = /:root\s*\{([\s\S]*?)\}/g
  const themeRootMatches = [...themeCss.matchAll(rootReAll)]
  let outCss = baseCss
  if (themeRootMatches.length && rootRe.test(outCss)) {
    const themeVars = new Map()
    for (const rm of themeRootMatches) {
      const cleanBlock = rm[1].replace(/\/\*[\s\S]*?\*\//g, '')
      for (const stmt of cleanBlock.split(';')) {
        const m = stmt.match(/^\s*(--[a-zA-Z0-9_-]+)\s*:\s*([\s\S]+?)\s*$/)
        if (m) themeVars.set(m[1], m[2].trim())
      }
    }
    if (themeVars.has('--color-accent') && !themeVars.has('--accent-rgb')) {
      const rgb = colorToRgbTriplet(themeVars.get('--color-accent'))
      if (rgb) themeVars.set('--accent-rgb', rgb)
    }
    if (themeVars.has('--color-header') && !themeVars.has('--header-rgb')) {
      const rgb = colorToRgbTriplet(themeVars.get('--color-header'))
      if (rgb) themeVars.set('--header-rgb', rgb)
    }
    outCss = outCss.replace(rootRe, (_full, body) => {
      const seen = new Set()
      let updated = body.replace(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g, (m, k) => {
        if (themeVars.has(k)) {
          seen.add(k)
          return k + ': ' + themeVars.get(k) + ';'
        }
        return m
      })
      const extras = []
      for (const [k, v] of themeVars) {
        if (!seen.has(k)) extras.push('  ' + k + ': ' + v + ';')
      }
      if (extras.length) updated = updated.trimEnd() + '\n' + extras.join('\n') + '\n'
      return ':root {' + updated + '}'
    })
  }
  const rest = themeCss.replace(rootReAll, '').trim()
  if (rest) outCss += '\n\n/* ── Theme Overrides ── */\n' + rest
  return outCss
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
    if (!raw) continue
    const abs = path.resolve(raw)
    if (!fs.existsSync(abs)) {
      console.warn('警告: 创意路径不存在，已跳过 — ' + raw)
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

function assembleBaseShell(themeCss, creative, keepSlots) {
  const shell = fs.readFileSync(path.join(KIT_DIR, 'partials', 'shell.html'), 'utf8')
  const styles = readSortedDir(path.join(KIT_DIR, 'styles'), '.css')
  const scripts = readSortedDir(path.join(KIT_DIR, 'scripts'), '.js')

  let mergedCss = styles.map(s => s.text).join('\n\n')
  if (themeCss) mergedCss = applyThemeCss(mergedCss, themeCss)
  const mergedJs = scripts.map(s => s.text).join('\n\n')

  let html = shell
  html = html.replace('/*__KIT_STYLES__*/', () => mergedCss)
  html = html.replace('/*__CREATIVE_CSS__*/', () => {
    if (creative.css) return '/* ── Creative Styles ── */\n' + creative.css
    return keepSlots ? '/*__CREATIVE_CSS__*/' : ''
  })
  html = html.replace('/*__KIT_SCRIPTS__*/', () => mergedJs)
  html = html.replace('/*__CREATIVE_JS__*/', () => {
    if (creative.js) return '// ── Creative Plugins ──\n' + creative.js
    return keepSlots ? '/*__CREATIVE_JS__*/' : ''
  })
  return html
}

/* 将 data.json 注入拼装好的 HTML（复用共享 formula-renderer 与六类题型规范化） */
function injectDataIntoHtml(tpl, rawData) {
  const expanded = expandData(rawData)
  const data = expanded.data

  const allQuestions = Array.isArray(data.questions) ? data.questions : []
  const allCategories = Array.isArray(data.categories) ? data.categories : []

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
  const normChoice = (a, opts) => {
    const n = opts ? opts.length : 0
    if (typeof a === 'number') return (a >= 0 && a < n) ? a : 0
    if (typeof a === 'string') {
      const t = a.trim().toUpperCase()
      if (/^[A-Z]$/.test(t)) return Math.min(t.charCodeAt(0) - 65, Math.max(n - 1, 0))
      if (/^\d+$/.test(t)) { const d = parseInt(t, 10); return (d >= 0 && d < n) ? d : 0 }
    }
    return 0
  }
  const normTf = (a) => {
    if (a === '对' || a === '正确' || a === '√' || a === true || a === 'true' || a === 1 || a === '1' || a === 'T' || a === 't') return '对'
    if (a === '错' || a === '错误' || a === '×' || a === false || a === 'false' || a === 0 || a === '0' || a === 'F' || a === 'f') return '错'
    return a
  }
  const normMulti = (a, opts) => {
    const n = opts ? opts.length : 0
    const arr = Array.isArray(a)
      ? a
      : (typeof a === 'number'
        ? [a]
        : (typeof a === 'string'
          ? (/^[A-Z]{2,}$/i.test(a.trim()) ? a.trim().split('') : a.split(/[,，、;\s]+/).map(s => s.trim()).filter(Boolean))
          : []))
    return arr.map(x => {
      if (typeof x === 'number') return (x >= 0 && x < n) ? x : 0
      if (typeof x === 'string') {
        const t = x.trim().toUpperCase()
        if (/^[A-Z]$/.test(t)) return Math.min(t.charCodeAt(0) - 65, Math.max(n - 1, 0))
        if (/^\d+$/.test(t)) { const d = parseInt(t, 10); return (d >= 0 && d < n) ? d : 0 }
      }
      return 0
    }).filter((v, i, s) => s.indexOf(v) === i)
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

  const questionBank = {
    choice: allQuestions.filter(q => q && q.type === 'single').map(q => ({
      id: q.id, stem: q.stem, options: q.options || [], answer: normChoice(q.answer, q.options),
      chapter: q.chapter || '', explanation: q.explanation || '',
      cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
      ...normQMeta(q)
    })),
    multi: allQuestions.filter(q => q && q.type === 'multi').map(q => ({
      id: q.id, stem: q.stem, options: q.options || [], answer: normMulti(q.answer, q.options),
      chapter: q.chapter || '', explanation: q.explanation || '',
      cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
      ...normQMeta(q)
    })),
    truefalse: allQuestions.filter(q => q && q.type === 'tf').map(q => ({
      id: q.id, stem: q.stem, options: [], answer: normTf(q.answer),
      chapter: q.chapter || '', explanation: q.explanation || '',
      cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
      ...normQMeta(q)
    })),
    fill: allQuestions.filter(q => q && q.type === 'fill').map(q => ({
      id: q.id, stem: q.stem, options: [], answer: q.answer || '',
      chapter: q.chapter || '', explanation: q.explanation || '',
      cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
      ...normQMeta(q)
    })),
    terminology: allQuestions.filter(q => q && q.type === 'terminology').map(q => ({
      id: q.id, term: q.stem, chapter: q.chapter || '',
      explanation: q.explanation || '',
      fullAnswer: q.answer || q.explanation || '',
      answer: q.answer || '',
      cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
      ...normQMeta(q)
    })),
    essay: allQuestions.filter(q => q && q.type === 'essay').map(q => ({
      id: q.id, stem: q.stem, options: [], answer: q.answer || '',
      chapter: q.chapter || '', explanation: q.explanation || '',
      cardId: q.cardId || matchCardId(allCategories, q.stem, q.answer),
      ...normQMeta(q)
    }))
  }

  const categories = allCategories.map(c => ({
    ...c,
    concepts: (c.concepts || []).map(k => {
      const sub = (c.subcategories || []).find(s => s.id === k.subcategory) || (c.subcategories || []).find(s => s.name === k.subcategory)
      if (sub) return { ...k, subcategory: sub.id, subcategoryKey: c.id + '/' + sub.id, subcategoryName: sub.name }
      return k
    })
  }))

  const jsonSafe = obj => JSON.stringify(obj).replace(/<\/script/gi, '<\\/script')
  let html = tpl
  let hits = 0
  html = html.replace(/const KNOWLEDGE_CATEGORIES = \[[\s\S]*?\r?\n\];/, () => { hits++; return 'const KNOWLEDGE_CATEGORIES = ' + jsonSafe(categories) + ';' })
  html = html.replace(/const QUESTION_BANK = \{[\s\S]*?\r?\n\};/, () => { hits++; return 'const QUESTION_BANK = ' + jsonSafe(questionBank) + ';' })
  if (hits < 2) throw new Error('模板数据占位未完整命中（' + hits + '/2）')

  html = html.replace(/\{\{学科名\}\}/g, () => data.subject || '学科')
  html = html.replace(/\{\{副标题\}\}/g, () => data.subtitle || '期末复习')
  html = html.replace(/\{\{学科图标\}\}/g, () => data.icon || '📚')

  let slug = (data.subject || 'subject').replace(/[^\w\u4e00-\u9fa5]/g, '')
  if (!slug) slug = 'subject'
  html = html.replace(/const STORAGE_FAV = '[^']*'/, () => "const STORAGE_FAV = '" + slug + "_favorites'")
  html = html.replace(/const STORAGE_WRONG = '[^']*'/, () => "const STORAGE_WRONG = '" + slug + "_wrongbook'")
  html = html.replace(/const STORAGE_PROGRESS = '[^']*'/, () => "const STORAGE_PROGRESS = '" + slug + "_progress'")
  html = html.replace(/const STORAGE_DONE = '[^']*'/, () => "const STORAGE_DONE = '" + slug + "_done'")

  return {
    html,
    stats: {
      categories: categories.length,
      concepts: categories.reduce((a, c) => a + (c.concepts || []).length, 0),
      questionBank,
      slug,
      katexLoaded: expanded.katexLoaded,
      mathCount: expanded.mathCount,
      chemCount: expanded.chemCount,
      circuitCount: expanded.circuitCount,
      unresolvedRefs: expanded.unresolvedRefs
    }
  }
}

/* ── Main ── */
const opts = parseArgs(process.argv.slice(2))
if (!opts.outTemplate && (!opts.data || !opts.out)) {
  console.error('用法:\n  node build-from-kit.js --out-template [目标模板.html]\n  node build-from-kit.js --data <data.json> --out <index.html> [--theme <theme.css>] [--creative <dir-or-file>]')
  process.exit(1)
}

const themeCss = opts.theme && fs.existsSync(path.resolve(opts.theme))
  ? fs.readFileSync(path.resolve(opts.theme), 'utf8')
  : ''
const creative = collectCreatives(opts.creatives)
const baseHtml = assembleBaseShell(themeCss, creative, opts.outTemplate)

if (opts.outTemplate) {
  fs.mkdirSync(path.dirname(opts.templateOut), { recursive: true })
  fs.writeFileSync(opts.templateOut, baseHtml, 'utf8')
  console.log('✅ 已从 template-kit 重建空壳模板: ' + opts.templateOut + ' (' + (fs.statSync(opts.templateOut).size / 1024).toFixed(1) + ' KB)')
  process.exit(0)
}

const rawData = JSON.parse(fs.readFileSync(path.resolve(opts.data), 'utf8').replace(/^\uFEFF/, ''))
const { html, stats } = injectDataIntoHtml(baseHtml, rawData)
const outPath = path.resolve(opts.out)
fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, html, 'utf8')

const qb = stats.questionBank
console.log([
  '--- Template Kit 构建报告 ---',
  '结构: v3 Soft UI 统一模板' + (creative.jsCount || creative.cssCount ? ' + ' + creative.jsCount + ' 个扩展组件' : ''),
  '输出: ' + outPath + ' (' + (fs.statSync(outPath).size / 1024).toFixed(1) + ' KB)',
  '章节/概念: ' + stats.categories + ' 章 / ' + stats.concepts + ' 卡',
  '题库: choice=' + qb.choice.length + ' multi=' + qb.multi.length + ' tf=' + qb.truefalse.length + ' fill=' + qb.fill.length + ' term=' + qb.terminology.length + ' essay=' + qb.essay.length,
  '创意插件: JS ' + creative.jsCount + ' 个 | CSS ' + creative.cssCount + ' 个',
  '公式: math ' + stats.mathCount + '（KaTeX ' + (stats.katexLoaded ? 'MathML' : '未载入') + '）| chem ' + stats.chemCount + '（SVG）| circuit ' + (stats.circuitCount || 0) + '（透明 SVG）',
  stats.unresolvedRefs.length ? '⚠ 未解析占位符: ' + stats.unresolvedRefs.join(', ') : '未解析占位符: 无'
].join('\n'))
