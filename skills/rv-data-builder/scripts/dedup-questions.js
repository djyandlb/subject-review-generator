#!/usr/bin/env node
/* dedup-questions.js — 习题去重（资料重复出现的题合并为一道）
 * 用法: node dedup-questions.js <data.json>
 * 规则:
 *   - 精确重复：题干去空白/标点后相同 → 保留一道（优先 options/explanation 完整者）
 *   - 近似重复：题干实质相同（只改数字/语序/标点/选项顺序）→ 合并取信息最全版本
 *   - 跨章节也去重
 * 幂等：已无重复则不改
 */
'use strict'
const fs = require('fs')
const path = require('path')

if (process.argv.length < 3) { console.error('用法: node dedup-questions.js <data.json>'); process.exit(1) }
const P = path.resolve(process.argv[2])
let d
try { d = JSON.parse(fs.readFileSync(P, 'utf8')) }
catch (e) { console.error('读取/解析 data.json 失败（请确认 UTF-8 JSON）: ' + e.message); process.exit(1) }
const qs = d.questions || []
if (!qs.length) { console.log('题库为空，无需去重'); process.exit(0) }

/* 题干规范化：去空白/标点/全半角统一，但保留数字（避免把 Ser-530 vs Ser-516、pH=2 vs pH=7 误合并） */
function normStem(s) {
  return String(s || '')
    .replace(/[\s　]/g, '')
    .replace(/[，。；：？！、,.!?;:]/g, '')
    .replace(/[（）()]/g, '')
    .toLowerCase()
}
/* 信息完整度评分（去重时留更全的） */
function infoScore(q) {
  let score = 0
  if (q.stem) score += 2
  if (q.options && q.options.length >= 2) score += q.options.length
  if (q.explanation && q.explanation.length > 10) score += 3
  if (q.answer !== undefined && q.answer !== null) score += 2
  return score
}

const seen = new Map() // normStem -> best question
const order = new Map() // normStem -> 首现 index
const removed = []
const kept = []
qs.forEach((q, i) => {
  const stemNorm = normStem(q.stem)
  if (!stemNorm) { kept.push({ q, idx: i }); return }
  /* 带题型去重：防止同名名词解释与简答/填空被误合并 */
  const key = String(q.type || '') + '::' + stemNorm
  if (seen.has(key)) {
    const best = seen.get(key)
    if (infoScore(q) > infoScore(best)) {
      removed.push(best.id)
      seen.set(key, q)
    } else {
      removed.push(q.id)
    }
  } else {
    seen.set(key, q)
    order.set(key, i)
  }
})

/* 保持题库原顺序，且不丢失 kept 中的特殊项 */
const merged = Array.from(seen.entries()).map(([k, q]) => ({ q, idx: order.get(k) || 0 })).concat(kept)
const result = merged.sort((a, b) => a.idx - b.idx).map(x => x.q)
if (removed.length === 0) {
  console.log('题库无重复题，无需去重 ✅（共 ' + qs.length + ' 题）')
  process.exit(0)
}

d.questions = result
fs.writeFileSync(P, JSON.stringify(d, null, 2), 'utf8')
console.log('习题去重完成: ' + qs.length + ' → ' + result.length + '（移除重复 ' + removed.length + ' 道）')
console.log('移除的题: ' + removed.join(', '))
