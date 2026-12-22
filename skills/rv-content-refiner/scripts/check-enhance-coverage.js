#!/usr/bin/env node
/* check-enhance-coverage.js — 增强标记覆盖率关卡（防「速览空白」）
 *
 * 背景：主编排第 4 步只做三段结构（概念名 + 概述 + 分点）时，check-enhance.js 会通过
 *       （它只校验已存在标记的格式，0 标记 = 0 处违规 = 退出码 0），
 *       而页面「速览」聚合视图 renderMainEnhance 只认 content 里字面出现的四类标记，
 *       0 标记 → tagged.length = 0 → 整页显示「暂无增强内容」。历史事故即由此产生。
 *
 * 用法:
 *   node check-enhance-coverage.js <data.json>               # 门槛：至少要有标记，且打印覆盖率
 *   node check-enhance-coverage.js <data.json> --require-all # 严格：每张卡都必须含标记
 *   node check-enhance-coverage.js <data.json> --min 0.6     # 覆盖率下限（0~1）
 *
 * 退出码: 0=通过  1=不达标  2=零标记（速览必空白）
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
const minIdx = argv.indexOf('--min')
const minRatio = minIdx >= 0 ? parseFloat(argv[minIdx + 1]) : (requireAll ? 1 : 0.3)

let d
try { d = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) }
catch (e) { console.error('读取/解析 data.json 失败: ' + e.message); process.exit(1) }

const TAGS = ['【对比表', '【表格', '【树', '【流程', '【速记']
const dist = { 对比表: 0, 表格: 0, 树: 0, 流程: 0, 速记: 0 }
const bare = []
let total = 0

;(d.categories || []).forEach(cat => (cat.concepts || []).forEach(k => {
  total++
  const s = String(k.content || '')
  const hit = TAGS.filter(t => s.indexOf(t) >= 0)
  if (!hit.length) bare.push(k.id + ' ' + (k.title || ''))
  hit.forEach(t => { dist[t.replace('【', '')]++ })
}))

if (!total) { console.error('❌ 概念总数为 0，无法评估'); process.exit(1) }

const tagged = total - bare.length
const ratio = tagged / total
console.log('增强标记覆盖率检查: ' + file)
console.log('  概念总数: ' + total + '  含标记: ' + tagged + '  无标记: ' + bare.length)
console.log('  覆盖率: ' + (ratio * 100).toFixed(1) + '%  （五类分布 对比表 ' + dist.对比表 + ' / 表格 ' + dist.表格 + ' / 树 ' + dist.树 + ' / 流程 ' + dist.流程 + ' / 速记 ' + dist.速记 + '）')

if (tagged === 0) {
  console.error('\n❌ 零标记：页面「速览」聚合视图会整页显示「暂无增强内容」。')
  console.error('   → 回到 rv-content-refiner 第 2 步，逐卡判断对比表/树/流程/速记并追加到 content 末尾。')
  process.exit(2)
}

if (bare.length) {
  console.log('\n无标记卡片:')
  bare.forEach(x => console.log('  - ' + x))
}

if (requireAll && bare.length) {
  console.error('\n❌ --require-all：仍有 ' + bare.length + ' 张卡无标记')
  process.exit(1)
}
if (ratio < minRatio) {
  console.error('\n❌ 覆盖率 ' + (ratio * 100).toFixed(1) + '% 低于下限 ' + (minRatio * 100).toFixed(0) + '%')
  process.exit(1)
}

console.log('\n✅ 覆盖率达标（下限 ' + (minRatio * 100).toFixed(0) + '%）')
process.exit(0)
