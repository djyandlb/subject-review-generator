#!/usr/bin/env node
/* check-prose-structure.js — 知识卡正文微结构化与防文字墙校验（护栏 #67）
 *
 * 用法:
 *   node check-prose-structure.js <data.json>
 *
 * 职责（检验正文自身是否拆成严谨、清晰、有层级的微结构，而非一大坨文字墙）：
 *   1. 拦截巨型实心段落（单个 <p> 或无子列表 <li> 纯文本 > 240 字 → FAIL；> 160 字记入长段统计，占比 > 25% → FAIL）
 *   2. 拦截无意义的字面空行占位（<p>（空行）</p> 或连续空 <p></p>）
 *   3. 拦截裸下划线数学变量（如 a_j、v_j、x_1、R_f、u_o 混在中文正文中未走 [[math:id]] / <sub>）
 *   4. 检查首段「概述：」（必须保留作为简洁准确的记忆点；缺失时提示补齐，> 110 字输出 WARN 提示精简为 1～2 句）
 *   5. 检查较长卡片（正文 > 180 字）是否具备结构化分层（<h4> / <ul> / <ol> / <table>）
 *
 * 退出码: 0=通过  1=存在文字墙或结构缺陷（退回 rv-content-refiner 拆分重构）
 */
'use strict'
const fs = require('fs')
const path = require('path')

if (process.argv.length < 3) {
  console.error('用法: node check-prose-structure.js <data.json>')
  process.exit(1)
}
const file = path.resolve(process.argv[2])
let d
try {
  d = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
} catch (e) {
  console.error('读取/解析 data.json 失败: ' + e.message)
  process.exit(1)
}

/* 剥除正文中穿插或末尾的增强标记块（【对比表/表格/树/流程/速记】），只审查正文主体 */
function stripEnhanceBlocks(raw) {
  let s = String(raw || '').replace(/\r\n?/g, '\n')
  s = s.replace(/\n*【(?:对比表|表格|树|流程|速记|结构卡|分期)[^】]*】[\s\S]*?(?=\n{2,}|<(?:h[1-6]|p|ul|ol|div|blockquote|table)\b|$)/gi, '\n')
  return s.trim()
}

function plainText(html) {
  return String(html || '')
    .replace(/<math\b[\s\S]*?<\/math>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/\[\[(?:math|chem|circuit):[^\]]+\]\]/g, ' X ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const fails = []
const warns = []
let totalCards = 0
let longBlockCards = 0

;(d.categories || []).forEach(cat => (cat.concepts || []).forEach(k => {
  totalCards++
  const body = stripEnhanceBlocks(k.content)
  if (!body) return
  const label = k.id + '「' + (k.title || '') + '」'

  /* 1. 字面空行占位 */
  if (/<p>\s*[（(]空行[）)]\s*<\/p>/i.test(body)) {
    fails.push(label + ' 包含无意义的 <p>（空行）</p> 字面占位，请删除')
  }

  /* 1.5 块级图示占位符 [[chem:id]] / [[circuit:id]] 不得插在句子中间导致图下孤立逗号 */
  if (/\[\[(?:chem|circuit):[^\]]+\]\]\s*(?:<\/(?:p|span|strong|b)>\s*)*[，,、；;。]/i.test(body)) {
    fails.push(label + ' 将块级图示占位符 [[chem/circuit:...]] 插在句中逗号/句号前，渲染后会把句子劈断、图下出现孤立标点——请把完整句子写完再另起一行放占位符')
  }

  /* 2. 抽取各 <p> 与末级 <li> 段落检查文字墙 */
  const bodyNoTable = body.replace(/<table\b[\s\S]*?<\/table>/gi, '')
  const blockTexts = []
  const pMatches = bodyNoTable.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []
  pMatches.forEach((m, idx) => {
    const t = plainText(m)
    if (t) blockTexts.push({ kind: idx === 0 ? 'first-p' : 'p', text: t })
  })
  /* 仅检查不含子列表 <ul>/<ol> 的叶子 <li> */
  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi
  let lm
  while ((lm = liRe.exec(bodyNoTable))) {
    if (/<(?:ul|ol)\b/i.test(lm[1])) continue
    const t = plainText(lm[1])
    if (t) blockTexts.push({ kind: 'li', text: t })
  }
  /* 若完全无 HTML 块标签，按空行切分纯文本段 */
  if (!blockTexts.length) {
    bodyNoTable.split(/\n{2,}/).forEach((seg, idx) => {
      const t = plainText(seg)
      if (t) blockTexts.push({ kind: idx === 0 ? 'first-p' : 'p', text: t })
    })
  }

  const hasLeadOverview = blockTexts.length > 0 && /^\s*(?:概述|核心界定)\s*[：:]/.test(blockTexts[0].text)
  const overviewAtSecond = !hasLeadOverview && blockTexts.length > 1 && /^\s*(?:概述|核心界定)\s*[：:]/.test(blockTexts[1].text)
  if (overviewAtSecond) {
    fails.push(label + ' 在「概述：」上方单独成排保留了标题行（「' + blockTexts[0].text.slice(0, 32) + '」）——应去掉单独标题行，并将其中的别名/英文名/缩写辨清归属后融合重构进首段「概述：」')
  } else if (!hasLeadOverview) {
    warns.push(label + ' 缺少首段「概述：」——每张卡应以 1～2 句精炼准确的「概述：」作为便捷记忆点')
  }
  /* 2.5 首段概述机械硬拼与中文语病拦截（护栏 #74） */
  if (hasLeadOverview) {
    const leadRest = blockTexts[0].text.replace(/^\s*(?:概述|核心界定)\s*[：:]\s*/, '')
    /* (a) 双重冒号套娃：如「概述：组胺（又称Histamine）：组胺…」或「概述：渗透性利尿药——甘露醇（…）：甘露醇…」 */
    const leadHead = leadRest.slice(0, 64)
    if (/^[^。！？；\n]{2,50}[）)]\s*[：:]/.test(leadHead) || /^[^。！？；\n（(]{2,24}[：:]\s*[^0-9]/.test(leadHead)) {
      fails.push(label + ' 首段概述存在机械拼接的双重冒号结构（「概述：' + leadHead.slice(0, 34) + '…」）——须用自然通顺的中文陈述句重写，严禁字符串硬拼')
    }
    /* (b) 中文别名引导词后直接跟纯英文名：如「（又称Histamine）」 */
    if (/[（(]\s*(?:又称|又名|亦称|别名|俗称|俗名)\s*[：:]?\s*[A-Za-z][A-Za-z0-9\s\-.,]{2,}\s*[）)]/.test(leadRest)) {
      fails.push(label + ' 首段概述将纯英文名写成了「又称 + 英文」（如「又称Histamine」）——英文名直接置括号内如「组胺（Histamine）」，仅中文别称使用「又称/又名」')
    }
    /* (c) 开头主语或英文名连续复读两遍：如「组胺（…）：组胺（…）」 */
    const dupZh = leadHead.match(/^([\u4e00-\u9fa5]{2,8})[（(][^）)]{1,40}[）)]\s*[：:]?\s*\1/)
    const dupEn = leadHead.match(/\b([A-Za-z]{4,})\b[\s\S]{0,24}\b\1\b/i)
    if (dupZh || dupEn) {
      fails.push(label + ' 首段概述开头重复复读同一主语/英文名（「' + (dupZh ? dupZh[1] : dupEn[1]) + '」）——请语义重组为简洁通顺的中文句子')
    }
  }
  let cardHasLong = false
  for (const b of blockTexts) {
    if (b.text.length > 240) {
      fails.push(label + ' 存在 ' + b.text.length + ' 字巨型实心段落（「' + b.text.slice(0, 26) + '…」）——须按定义/机制/算例/易错点拆分为短项列表')
      cardHasLong = true
      break
    }
    if (b.text.length > 160) cardHasLong = true
    if (b.kind === 'first-p' && /^(?:概述|核心界定)[：:]/.test(b.text) && b.text.length > 110) {
      warns.push(label + ' 首段概述长达 ' + b.text.length + ' 字——建议压缩为 1～2 句简洁准确的记忆点（≤80字），将过程细节拆进正文小节')
    }
  }
  if (cardHasLong) longBlockCards++

  /* 3. 正文较长（> 180 字）但完全没有 <h4>/<ul>/<ol>/<table> 结构化分层 */
  const allPlain = plainText(bodyNoTable)
  if (allPlain.length > 180 && !/<(?:h4|ul|ol|table|blockquote)\b/i.test(body)) {
    fails.push(label + ' 正文 ' + allPlain.length + ' 字却无 <h4>/<ul>/<ol> 分层结构（整块纯文字墙）')
  }

  /* 4. 裸下划线数学变量（如 a_j、v_j、x_1、R_f、u_o），排除 <code>/URL/占位符/HTML 属性 */
  const cleanForSub = body
    .replace(/<math\b[\s\S]*?<\/math>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<code\b[\s\S]*?<\/code>/gi, ' ')
    .replace(/\[\[(?:math|chem|circuit):[^\]]+\]\]/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  const rawSubMatches = cleanForSub.match(/(?<![A-Za-z0-9_])[A-Za-z]_[A-Za-z0-9]{1,3}(?![A-Za-z0-9_])/g) || []
  if (rawSubMatches.length >= 2) {
    warns.push(label + ' 正文含裸下划线变量（' + [...new Set(rawSubMatches)].slice(0, 5).join(', ') + '）——请转为行内 [[math:id]] 或 <sub> 规范下标')
  }
}))

if (totalCards >= 4 && longBlockCards / totalCards > 0.25) {
  fails.push('全库 ' + longBlockCards + '/' + totalCards + ' 张卡（' + Math.round(longBlockCards * 100 / totalCards) + '%）存在 >160 字实心长段（上限 25%），须进一步拆分短项')
}

console.log('正文微结构化与防文字墙检查: ' + path.basename(file))
console.log('  概念总数: ' + totalCards + ' | 含超长实心段(>160字): ' + longBlockCards + ' 张 | 告警: ' + warns.length + ' 条')
if (warns.length) {
  console.log('\n⚠ [建议优化]（前 8 条）:')
  warns.slice(0, 8).forEach(w => console.log('  - ' + w))
}
if (fails.length) {
  console.error('\n❌ FAIL 发现 ' + fails.length + ' 处正文文字墙/结构缺陷:')
  fails.slice(0, 12).forEach(f => console.error('  - ' + f))
  process.exit(1)
}
console.log('\n✅ PASS：正文层级清晰，无大段文字墙')
process.exit(0)
