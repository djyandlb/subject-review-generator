#!/usr/bin/env node
/* check-enhance-coverage.js — 增强标记覆盖率关卡（守住 isKey 底线 + 防速览空白 + 防过度堆砌）
 *
 * 用法:
 *   node check-enhance-coverage.js <data.json>               # 默认：要求 isKey:true 核心卡 100% ≥1 块，普通卡按需不强凑
 *   node check-enhance-coverage.js <data.json> --require-all # 严格：全部卡都必须含标记（仅特殊需求）
 *   node check-enhance-coverage.js <data.json> --min 0.3     # 整体覆盖率下限（0~1）
 *
 * 退出码: 0=通过  1=不达标（如 isKey 核心卡漏标）  2=零标记（速览必空白）
 */
'use strict'
const fs = require('fs')
const path = require('path')

const argv = process.argv.slice(2)
if (!argv.length) {
  console.error('用法: node check-enhance-coverage.js <data.json> [--require-all] [--min 0.6]')
  process.exit(1)
}
const file = path.resolve(argv[0])
const requireAll = argv.includes('--require-all')
const noRequireKey = argv.includes('--no-require-key')
const minIdx = argv.indexOf('--min')
const minRatio = minIdx >= 0 ? parseFloat(argv[minIdx + 1]) : (requireAll ? 1 : 0.3)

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
console.log('增强标记覆盖率检查: ' + file)
console.log('  概念总数: ' + total + '（isKey 核心卡 ' + keyTotal + '） | 含标记: ' + tagged + ' | 无标记: ' + bare.length + ' | 均块数: ' + avgBlocks)
console.log('  覆盖率: ' + (ratio * 100).toFixed(1) + '%  （五类分布 对比表 ' + dist.对比表 + ' / 表格 ' + dist.表格 + ' / 树 ' + dist.树 + ' / 流程 ' + dist.流程 + ' / 速记 ' + dist.速记 + '）')

if (tagged === 0) {
  console.error('\n❌ 零标记：页面「速览」聚合视图会整页显示「暂无增强内容」。')
  console.error('   → 回到 rv-content-refiner 第 2 步，至少为每张 isKey 核心卡选配 1 个最贴切的增强结构。')
  process.exit(2)
}

if (bloated.length > 0 && (bloated.length / total > 0.3 || bloated.length >= 5)) {
  console.log('\n⚠ [WARN] 发现 ' + bloated.length + ' 张卡单卡堆了 ≥3 块增强标记：' + bloated.slice(0, 6).join('、'))
  console.log('   → 原则是「按需克制、寻求最优解」，严禁每张卡都上满或把同一信息重复包装成多种块。')
}

if (!noRequireKey && bareKey.length) {
  console.error('\n❌ FAIL：以下 ' + bareKey.length + ' 张 isKey 必背核心卡缺少增强结构（每张 isKey 卡至少需 1 个最贴切的增强块）:')
  bareKey.forEach(x => console.error('  - ' + x))
  process.exit(1)
}

if (bare.length) {
  console.log('\n无标记普通卡（按需留白正常）: ' + bare.length + ' 张')
}

if (requireAll && bare.length) {
  console.error('\n❌ --require-all：仍有 ' + bare.length + ' 张卡无标记')
  process.exit(1)
}
if (ratio < minRatio) {
  console.error('\n❌ 覆盖率 ' + (ratio * 100).toFixed(1) + '% 低于下限 ' + (minRatio * 100).toFixed(0) + '%')
  process.exit(1)
}

console.log('\n✅ 覆盖率达标（isKey 核心卡 100% 覆盖，整体下限 ' + (minRatio * 100).toFixed(0) + '%）')
process.exit(0)
