#!/usr/bin/env node
/* export-content.js — rv-content-refiner 辅助脚本
 * 用法:
 *   导出待重构清单: node export-content.js <data.json> [--out <输出文件>]
 *   导入重构结果:   node export-content.js <data.json> --import <重构结果.json>
 *
 * 职责:
 *   1. 导出前强制检查第 3 步头脑风暴已确认（config.brainstormConfirmed & config.theme）
 *   2. 导入写回前自动执行「考点与别名无损防丢校验」（护栏 #73）：
 *      - 拦截删丢首行/标题括号内的别名、俗名、商品名、英文名、英文缩写（如 扑热息痛 / Paracetamol）
 *      - 拦截删丢原文中的英文专有名词（≥4 字母）
 *      - 拦截有效正文大幅缩水（跌破原文 72%）的偷工减料式压缩
 *      发现丢失直接退出码 2 拒绝写回，迫使返工补全。
 */
'use strict'
const fs = require('fs')
const path = require('path')

if (process.argv.length < 3) {
  console.error('用法: node export-content.js <data.json> [--out f] [--import f]')
  process.exit(1)
}
const P = path.resolve(process.argv[2])
let data
try {
  data = JSON.parse(fs.readFileSync(P, 'utf8').replace(/^\uFEFF/, ''))
} catch (e) {
  console.error('读取/解析 data.json 失败（请确认 UTF-8 JSON）: ' + e.message)
  process.exit(1)
}

const modeImport = process.argv.indexOf('--import')
const modeExport = process.argv.indexOf('--out')
const skipBrainstorm = process.argv.includes('--skip-brainstorm-check')
const forceImport = process.argv.includes('--force-import')

/* 剥除增强标记块与 HTML 标签，保留纯正文用于保真比对 */
function stripEnhance(raw) {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n*【(?:对比表|表格|树|流程|速记|结构卡|分期)[^】]*】[\s\S]*?(?=\n{2,}|<(?:h[1-6]|p|ul|ol|div|blockquote|table)\b|$)/gi, '\n')
}
function toPlain(html) {
  return stripEnhance(html)
    .replace(/<math\b[\s\S]*?<\/math>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/\[\[(?:math|chem|circuit):[^\]]+\]\]/g, ' ')
    .replace(/<p>\s*[（(]空行[）)]\s*<\/p>/gi, ' ')
    /* 行内修饰标签去掉后不插空格，防止 PGE<sub>2</sub> 被拆成 PGE 2 误报 */
    .replace(/<\/?(?:sub|sup|strong|b|em|i|span|code|u|s)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, ch => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(ch)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, ch => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(ch)))
    .replace(/\s+/g, ' ')
    .trim()
}
function normCompact(s) {
  return String(s || '').toLowerCase().replace(/[\s·\-_.,，、；;:：()（）\[\]'"`]+/g, '')
}
/* 从原文首段/首行提取括号内的别名、俗名、英文名、缩写、化学名等关键标识 */
function extractHeadAliases(oldHtml) {
  const cleaned = stripEnhance(oldHtml).trim()
  if (!cleaned) return []
  const firstChunk = (cleaned.match(/^<(?:p|h[1-6]|div)\b[^>]*>([\s\S]*?)<\/(?:p|h[1-6]|div)>/i) || [null, cleaned.split('\n')[0]])[1] || ''
  const headText = toPlain(firstChunk).slice(0, 140)
  const noiseRe = /^(?:空行|掌握|熟悉|了解|重点|必背|常考|略|见图|如图|注|又称|别名|俗称|简称|即|或)$/i
  const out = []
  const seen = new Set()
  const parenRe = /[（(]([^（）()]{2,120})[）)]/g
  let m
  while ((m = parenRe.exec(headText))) {
    const inner = m[1].trim()
    /* 按常见分隔符拆分多别名，例如（扑热息痛，Paracetamol）或（Clonidine Hydrochloride） */
    const parts = inner.split(/[，,、；;\/｜|]+/)
    for (let rawPart of parts) {
      let item = rawPart.trim().replace(/^(?:又称|又名|亦称|别名|俗称|俗名|商品名|简称|英文名|英文|即|或)\s*[：:]?\s*/i, '').trim()
      if (!item || item.length < 2) continue
      const isEnPhrase = /^[A-Za-z0-9\s\-.,'αβγμ]+$/.test(item)
      if (!isEnPhrase && item.length > 26) continue
      if (isEnPhrase && item.length > 64) continue
      if (noiseRe.test(item) || /^\d+(?:\.\d+)?%?$/.test(item)) continue
      /* 跳过带明显谓语结构的长中文说明句，聚焦别名/英文名/缩写/化学名/人名年代 */
      if (!isEnPhrase && /[\u4e00-\u9fa5]{10,}/.test(item) && /[的是为有在将把可会能被与及和]/.test(item)) continue
      const key = normCompact(item)
      if (key.length >= 2 && !seen.has(key)) {
        seen.add(key)
        out.push(item)
      }
    }
  }
  return out
}
/* 从原文提取专有英文词（≥4 字母），防丢药名/术语/英文原名 */
function extractEnglishTerms(oldHtml) {
  const txt = toPlain(oldHtml).replace(/https?:\/\/\S+/gi, ' ')
  const stop = new Set([
    'http', 'https', 'html', 'true', 'false', 'null', 'none', 'note', 'table',
    'class', 'style', 'span', 'strong', 'detail', 'lead', 'warn', 'item', 'list',
    'math', 'chem', 'circuit', 'inline', 'block', 'figure', 'with', 'from', 'that', 'this'
  ])
  const out = []
  const seen = new Set()
  const re = /\b[A-Za-z][A-Za-z0-9-]{3,}\b/g
  let m
  while ((m = re.exec(txt))) {
    const w = m[0]
    const low = w.toLowerCase()
    if (stop.has(low) || seen.has(low)) continue
    seen.add(low)
    out.push(w)
  }
  return out
}

if (modeImport >= 0) {
  /* ---- 导入重构结果（含考点与别名无损防丢硬门禁） ---- */
  const importArg = process.argv[modeImport + 1]
  if (!importArg) {
    console.error('用法: node export-content.js <data.json> --import <重构结果.json>')
    process.exit(1)
  }
  let refined
  try {
    refined = JSON.parse(fs.readFileSync(path.resolve(importArg), 'utf8').replace(/^\uFEFF/, ''))
  } catch (e) {
    console.error('读取/解析 --import 文件失败: ' + e.message)
    process.exit(1)
  }
  const map = refined.refined || refined
  const fails = []
  const warns = []
  let count = 0

  ;(data.categories || []).forEach(c => (c.concepts || []).forEach(k => {
    if (!map[k.id]) return
    const oldHtml = String(k.content || '')
    const newHtml = String(map[k.id] || '')
    const label = k.id + '「' + (k.title || '') + '」'

    /* 拼接可检索的目标全集：仅用 title + 新正文纯文本 + math[].latex（chem.nameEn 不渲染进正文，绝不充当豁免） */
    const mathLatexPool = []
    if (k.formulas && typeof k.formulas === 'object' && Array.isArray(k.formulas.math)) {
      k.formulas.math.forEach(f => { mathLatexPool.push(f.latex || '') })
    }
    const targetVisible = (k.title || '') + ' ' + toPlain(newHtml)
    const targetFull = targetVisible + ' ' + mathLatexPool.join(' ')
    const targetCompact = normCompact(targetVisible)
    const targetLower = targetFull.toLowerCase()

    /* 1. 首行括号别名 / 英文名 / 缩写无损校验（护栏 #73） */
    const aliases = extractHeadAliases(oldHtml)
    const lostAliases = aliases.filter(a => !targetCompact.includes(normCompact(a)))
    if (lostAliases.length) {
      fails.push(label + ' 删丢了原文首行括号中的别名/英文名/缩写: ' + lostAliases.join('、') + '（禁止一刀切删标题时连带丢弃别名，必须迁入首段「概述：」中完整保留）')
    }

    /* 2. 专有英文词（≥4 字母）防丢校验 */
    const enTerms = extractEnglishTerms(oldHtml)
    const lostEn = enTerms.filter(w => !targetLower.includes(w.toLowerCase()))
    if (lostEn.length) {
      fails.push(label + ' 删丢了原文英文术语/名称: ' + lostEn.slice(0, 6).join(', ') + '（重构时不得丢失英文原名或专有术语）')
    }

    /* 3. 正文有效长度保真度校验（防过度压缩丢考点） */
    const titleCompact = normCompact(k.title || '')
    let oldPlain = toPlain(oldHtml)
    if (titleCompact && normCompact(oldPlain.slice(0, (k.title || '').length + 4)).startsWith(titleCompact)) {
      oldPlain = oldPlain.slice((k.title || '').length).replace(/^[\s：:]+/, '')
    }
    const newPlain = toPlain(newHtml)
    const oldLen = oldPlain.replace(/\s+/g, '').length
    const newLen = newPlain.replace(/\s+/g, '').length
    if (oldLen >= 80 && newLen < Math.round(oldLen * 0.72)) {
      fails.push(label + ' 重构后有效字数大幅缩水（原 ' + oldLen + ' 字 → 新 ' + newLen + ' 字，仅剩 ' + Math.round(newLen * 100 / oldLen) + '%），疑似删减考点或细节')
    } else if (oldLen >= 80 && newLen < Math.round(oldLen * 0.85)) {
      warns.push(label + ' 重构后字数偏少（原 ' + oldLen + ' 字 → 新 ' + newLen + ' 字），请确认未遗漏数值/例证/不良反应等细节')
    }

    /* 4. 首段概述机械硬拼与中文语病拦截（护栏 #74） */
    const firstNewP = (stripEnhance(newHtml).trim().match(/^<(?:p|div)\b[^>]*>([\s\S]*?)<\/(?:p|div)>/i) || [null, ''])[1]
    const firstNewText = toPlain(firstNewP)
    if (/^\s*(?:概述|核心界定)\s*[：:]/.test(firstNewText)) {
      const leadRest = firstNewText.replace(/^\s*(?:概述|核心界定)\s*[：:]\s*/, '')
      const leadHead = leadRest.slice(0, 64)
      if (/^[^。！？；\n]{2,50}[）)]\s*[：:]/.test(leadHead) || /^[^。！？；\n（(]{2,24}[：:]\s*[^0-9]/.test(leadHead)) {
        fails.push(label + ' 首段概述存在机械拼接的双重冒号结构（「概述：' + leadHead.slice(0, 34) + '…」），禁止用脚本拼接，请按语义自然重写')
      }
      if (/[（(]\s*(?:又称|又名|亦称|别名|俗称|俗名)\s*[：:]?\s*[A-Za-z][A-Za-z0-9\s\-.,]{2,}\s*[）)]/.test(leadRest)) {
        fails.push(label + ' 首段概述将纯英文名写成「又称 + 英文」，请直接写为「中文名（EnglishName）」')
      }
      const dupZh = leadHead.match(/^([\u4e00-\u9fa5]{2,8})[（(][^）)]{1,40}[）)]\s*[：:]?\s*\1/)
      const dupEn = leadHead.match(/\b([A-Za-z]{4,})\b[\s\S]{0,24}\b\1\b/i)
      if (dupZh || dupEn) {
        fails.push(label + ' 首段概述开头重复复读「' + (dupZh ? dupZh[1] : dupEn[1]) + '」，请辨清语义归属后写通顺句子')
      }
    }

    count++
  }))

  if (warns.length) {
    console.log('\n⚠ [保真提醒]（前 8 条）:')
    warns.slice(0, 8).forEach(w => console.log('  - ' + w))
  }
  if (fails.length && !forceImport) {
    console.error('\n❌ [BLOCKED] 考点与别名无损校验未通过（共 ' + fails.length + ' 处），已拒绝写回 data.json：')
    fails.slice(0, 15).forEach(f => console.error('  - ' + f))
    console.error('\n请补全上述丢失的别名/英文名/考点细节后重新 --import；切勿省略原资料信息。')
    process.exit(2)
  }

  ;(data.categories || []).forEach(c => (c.concepts || []).forEach(k => {
    if (map[k.id]) k.content = map[k.id]
  }))
  fs.writeFileSync(P, JSON.stringify(data, null, 2), 'utf8')
  console.log('✅ 已通过无损防丢校验并写回重构内容:', count, '个概念 →', P)
  process.exit(0)
}

/* ---- 导出待重构清单（前置闸门：强制校验第 3 步头脑风暴已获用户确认） ---- */
if (!skipBrainstorm) {
  const cfg = (data && typeof data.config === 'object' && data.config) ? data.config : {}
  const confirmed = cfg.brainstormConfirmed === true
  const hasTheme = typeof cfg.theme === 'string' ? cfg.theme.trim().length > 0 : !!(cfg.theme && Object.keys(cfg.theme).length)
  if (!confirmed || !hasTheme) {
    console.error('[BLOCKED] 尚未完成主编排第 3 步「头脑风暴」并获得用户确认！')
    console.error('  缺失字段: ' + [!confirmed ? 'config.brainstormConfirmed=true' : '', !hasTheme ? 'config.theme' : ''].filter(Boolean).join('、'))
    console.error('  要求动作: 请立刻停止继续推进第 4 步，回到第 3 步基于已读资料向用户展示组件与配色提案，停下来等用户回复确认并写回 data.json 的 config 后再运行本脚本。')
    console.error('  （仅独立单调测试时可传 --skip-brainstorm-check；主编排流程严禁使用该参数）')
    process.exit(2)
  }
}
const outArg = modeExport >= 0 ? process.argv[modeExport + 1] : null
if (modeExport >= 0 && !outArg) {
  console.error('用法: node export-content.js <data.json> --out <输出文件>')
  process.exit(1)
}
const outFile = outArg ? path.resolve(outArg) : path.join(path.dirname(P), 'content-to-refine.json')
const out = {
  _说明: '每个概念 content 待 rv-content-refiner AI 重构。铁律：考点/别名/英文名/缩写/数值/细节 100% 无损保留，删重复主标题时必须将括号内别名/英文名迁入首段「概述：」。重构后保持 {"refined": {"概念id": "新content HTML"}} 交给 --import（内置无损防丢校验）。',
  titles: {},
  refined: {}
}
const list = []
;(data.categories || []).forEach(c => (c.concepts || []).forEach(k => {
  out.titles[k.id] = k.title || ''
  out.refined[k.id] = k.content
  list.push({ id: k.id, title: k.title, cat: c.name, len: (k.content || '').length })
}))
fs.writeFileSync(outFile, JSON.stringify(out, null, 2), 'utf8')
console.log('已导出', list.length, '个概念 content →', outFile)
console.log('平均长度:', list.length ? Math.round(list.reduce((s, x) => s + x.len, 0) / list.length) : 0, '字符')
console.log('\n用法: 用 rv-content-refiner skill 逐概念重构 content → node export-content.js <data.json> --import <重构结果.json>')
