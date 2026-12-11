#!/usr/bin/env node
/* check-extraction.js — 提取完整性机器关卡（防「PDF 解析失败却静默通过」）
 * 用法: node check-extraction.js <源文档目录> <clean目录>
 * 职责:
 *   1. 对源文档目录中每个真实源文档（自动跳过 data/、script/ 及输出子目录，不把清洗产物/报告当源文档）
 *      确认存在对应清洗文件 <去扩展名>_clean.txt
 *   2. 统计 clean 文件有效字符量：二进制文档（pdf/doc/docx/pptx/ppt）< 500 字符判 FAIL；
 *      纯文本/Markdown 为空（0 字符）或缺失清洗文件也判 FAIL
 * 退出码: 0=全部通过  1=有 FAIL
 */
'use strict'
const fs = require('fs')
const path = require('path')

if (process.argv.length < 4) {
  console.error('用法: node check-extraction.js <源文档目录> <clean目录>')
  process.exit(1)
}
const SRC = path.resolve(process.argv[2])
const CLEAN = path.resolve(process.argv[3])
if (!fs.existsSync(SRC)) { console.error('源文档目录不存在: ' + SRC); process.exit(1) }
if (!fs.existsSync(CLEAN)) { console.error('clean 目录不存在: ' + CLEAN); process.exit(1) }

const THRESHOLD = 500
const BINARY_EXT = /\.(pdf|doc|docx|pptx|ppt)$/i
const SKIP_DIRS = new Set(['data', 'script', 'scripts', 'node_modules', '.git', '__pycache__'])
const GENERATED_FILES = new Set([
  'parse-report.md', 'answer-audit.md', 'polish-report.md',
  'check-report.md', 'verify-report.md'
])

const sources = []
;(function walk(dir, depth) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name.toLowerCase())) return
      if (path.resolve(p) === CLEAN) return
      /* 跳过已生成的学科输出子目录（含 index.html 或 answer-audit.md） */
      if (depth >= 0 && (fs.existsSync(path.join(p, 'index.html')) || fs.existsSync(path.join(p, 'answer-audit.md')))) return
      walk(p, depth + 1)
    } else if (/\.(pdf|doc|docx|pptx|ppt|txt|md)$/i.test(e.name)) {
      const lower = e.name.toLowerCase()
      if (lower.endsWith('_clean.txt') || GENERATED_FILES.has(lower)) return
      sources.push(p)
    }
  })
})(SRC, 0)

if (!sources.length) { console.log('⚠ 源文档目录无受支持文件（pdf/doc/docx/pptx/txt/md）'); process.exit(1) }

const fails = []
let nOk = 0, nFail = 0, nMiss = 0
console.log('提取完整性校验（源 ' + sources.length + ' 个文档 → clean 对照）')
console.log('── 逐文件报告 ──')
sources.forEach(function (src) {
  const base = path.basename(src).replace(/\.[^.]+$/, '')
  const cleanPath = path.join(CLEAN, base + '_clean.txt')
  const isBinary = BINARY_EXT.test(src)
  if (!fs.existsSync(cleanPath)) {
    nMiss++
    nFail++
    console.log('  ❌ ' + path.basename(src) + ' → 无清洗文件 ' + base + '_clean.txt（未提取或未清洗）')
    fails.push(path.basename(src) + ' 无清洗文件 ' + base + '_clean.txt')
    return
  }
  const raw = fs.readFileSync(cleanPath, 'utf8')
  const lines = raw.split(/\r?\n/).filter(l => l.trim()).length
  const chars = raw.replace(/\s/g, '').length
  let verdict = '✅'
  if (chars === 0) {
    verdict = '❌ FAIL'
    fails.push(path.basename(src) + ' 清洗后为空文件（0 有效字符）')
    nFail++
  } else if (isBinary && chars < THRESHOLD) {
    verdict = '❌ FAIL'
    fails.push(path.basename(src) + ' 有效字符仅 ' + chars + '（<' + THRESHOLD + '）疑似解析失败/扫描版，补跑备选方案')
    nFail++
  } else {
    nOk++
  }
  console.log('  ' + verdict + ' ' + path.basename(src) + ' → ' + lines + ' 行 / ' + chars + ' 有效字符')
})
console.log('── 汇总 ──')
console.log('通过 ' + nOk + ' | FAIL ' + nFail + ' | 未找到清洗文件 ' + nMiss)
if (fails.length) {
  console.log('❌ 提取不完整，打回补跑备选方案:')
  fails.forEach(f => console.log('  · ' + f))
  console.log('  备选：extract-pdf-pdftotext.sh（PDF）/ LibreOffice（.ppt）等，见 rv-doc-extractor 步骤 2')
  process.exit(1)
}
console.log('✅ 全部源文档提取完整（无缺失清洗文件，二进制文档有效字符 ≥ ' + THRESHOLD + '）')
