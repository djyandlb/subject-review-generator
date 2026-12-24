#!/usr/bin/env node
/* check-enhance-coverage.js — 增强标记按需恰当性与防堆砌审计（不再强制覆盖率）
 *
 * 用法:
 *   node check-enhance-coverage.js <data.json>                # 默认：仅统计分布并检测过度堆砌（需要就加，0 块亦通过）
 *   node check-enhance-coverage.js <data.json> --require-key  # 可选严格模式：要求 isKey 核心卡至少含 1 块
 *   node check-enhance-coverage.js <data.json> --min 0.3      # 可选严格模式：设置整体覆盖率下限（0~1）
 *
 * 退出码: 0=通过（含仅告警）  1=未满足显式指定的严格阈值
 */
'use strict'
const fs = require('fs')
const path = require('path')

const argv = process.argv.slice(2)
if (!argv.length) {
  console.error('用法: node check-enhance-coverage.js <data.json> [--require-key] [--min 0.3]')
  process.exit(1)
}
const file = path.resolve(argv[0])
const requireKey = argv.includes('--require-key')
const requireAll = argv.includes('--require-all')
const minIdx = argv.indexOf('--min')
const minRatio = minIdx >= 0 ? parseFloat(argv[minIdx + 1]) : (requireAll ? 1 : 0)

let d
try { d = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) }
catch (e) { console.error('读取/解析 data.json 失败: ' + e.message); process.exit(1) }

const TAGS = ['【对比表', '【表格', '【树', '【流程', '【速记']
const BLOCK_RE = /【(?:对比表|表格|树|流程|速记)[^】]*】/g
const dist = { 对比表: 0, 表格: 0, 树: 0, 流程: 0, 速记: 0 }
const bare = []
const bareKey = []
const bloated = []
let total = 0
let keyTotal = 0
let totalBlocks = 0

;(d.categories || []).forEach(cat => (cat.concepts || []).forEach(k => {
  total++
  if (k.isKey) keyTotal++
  const s = String(k.content || '')
  const hit = TAGS.filter(t => s.indexOf(t) >= 0)
  const blocks = (s.match(BLOCK_RE) || []).length
  totalBlocks += blocks
  if (!hit.length) {
    bare.push(k.id + ' ' + (k.title || ''))
    if (k.isKey) bareKey.push(k.id + ' ' + (k.title || ''))
  }
  if (blocks >= 3) bloated.push(k.id + '「' + (k.title || '') + '」(' + blocks + ' 块)')
  hit.forEach(t => { dist[t.replace('【', '')]++ })
}))

if (!total) { console.error('❌ 概念总数为 0，无法评估'); process.exit(1) }

const tagged = total - bare.length
const ratio = tagged / total
const avgBlocks = (totalBlocks / total).toFixed(2)
console.log('增强标记恰当性统计: ' + file)
console.log('  概念总数: ' + total + '（isKey 核心卡 ' + keyTotal + '） | 含增强块: ' + tagged + ' | 纯正文微结构: ' + bare.length + ' | 均块数: ' + avgBlocks)
console.log('  分布: 对比表 ' + dist.对比表 + ' / 表格 ' + dist.表格 + ' / 树 ' + dist.树 + ' / 流程 ' + dist.流程 + ' / 速记 ' + dist.速记)

if (bloated.length > 0 && (bloated.length / total > 0.3 || bloated.length >= 5)) {
  console.log('\n⚠ [WARN] 发现 ' + bloated.length + ' 张卡单卡堆了 ≥3 块增强标记：' + bloated.slice(0, 6).join('、'))
  console.log('   → 原则是「需要就加、顺序恰当、不重复包装」，微结构化正文已清晰的卡片无须硬凑。')
}

if (requireKey && bareKey.length) {
  console.error('\n❌ FAIL（--require-key）：以下 ' + bareKey.length + ' 张 isKey 卡未含增强标记:')
  bareKey.forEach(x => console.error('  - ' + x))
  process.exit(1)
}
if (requireAll && bare.length) {
  console.error('\n❌ FAIL（--require-all）：仍有 ' + bare.length + ' 张卡无标记')
  process.exit(1)
}
if (minRatio > 0 && ratio < minRatio) {
  console.error('\n❌ FAIL：覆盖率 ' + (ratio * 100).toFixed(1) + '% 低于显式下限 ' + (minRatio * 100).toFixed(0) + '%')
  process.exit(1)
}

console.log('\n✅ PASS（按需穿插模式：仅在确能提升清晰度时穿插增强块，不强制硬凑）')
process.exit(0)
