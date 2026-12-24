#!/usr/bin/env node
/* balance-options.js — 单选题选项分布均衡器（根治「正确答案扎堆 A」通病）
 *
 * 用法:
 *   node balance-options.js <data.json>          # 检查并在失衡时自动打散重排选项、同步 answer 与 explanation，写回 data.json
 *   node balance-options.js <data.json> --force  # 无论当前是否达标都按目标槽位重新均衡打散
 *   node balance-options.js <data.json> --check  # 仅检查分布与连号，不修改文件（失衡返回退出码 1）
 *
 * 设计要点：
 *   1. 自动跳过含位置引用词的题目（如「以上都是」「以上均正确」「A和B」「上述各项」等），避免把固定末项洗到前面。
 *   2. 按可复现确定性伪随机 + 目标槽位轮转，将正确项均匀分配到 A/B/C/D（各槽位差 ≤ 1）并尽量打散 ≥3 连同字母。
 *   3. 同步更新 q.answer，并对 q.explanation 中显式出现的选项字母（如「选A」「B项」「A、B」「A/C」）执行两阶段占位安全重映射，
 *      同时保护专业术语（维生素A/B/C/D、A型血、B超、C反应蛋白、D-二聚体、DNA、ATP 等）不被误改。
 */
'use strict'
const fs = require('fs')
const path = require('path')

const argv = process.argv.slice(2)
if (!argv.length) {
  console.error('用法: node balance-options.js <data.json> [--check] [--force]')
  process.exit(1)
}
const filePath = path.resolve(argv[0])
const checkOnly = argv.includes('--check')
const forceShuffle = argv.includes('--force')

if (!fs.existsSync(filePath)) {
  console.error('找不到文件: ' + filePath)
  process.exit(1)
}

let data
try {
  data = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''))
} catch (e) {
  console.error('解析 data.json 失败: ' + e.message)
  process.exit(1)
}

const LABELS = 'ABCDEFGH'
const questions = Array.isArray(data.questions) ? data.questions : []

function normSingleAnswer(ans, optLen) {
  if (typeof ans === 'number' && ans >= 0 && ans < optLen) return ans
  if (typeof ans === 'string') {
    const t = ans.trim().toUpperCase()
    if (/^[A-H]$/.test(t)) {
      const idx = t.charCodeAt(0) - 65
      if (idx >= 0 && idx < optLen) return idx
    }
    if (/^\d+$/.test(t)) {
      const idx = parseInt(t, 10)
      if (idx >= 0 && idx < optLen) return idx
    }
  }
  return -1
}

/* 含位置依赖词的选项不可打散 */
const POS_LOCK_RE = /以上(都|均|全|各项|说法|叙述)|上述(都|均|全|各项|说法)|均(正确|错误|不是|不对|是|可|无)|都(正确|错误|不对)|前两(项|者)|后两(项|者)|[A-D]\s*[和与及、,，]\s*[A-D]/

function isPositionLocked(q) {
  if (!Array.isArray(q.options) || q.options.length < 3) return true
  return q.options.some(opt => POS_LOCK_RE.test(String(opt || '')))
}

function hashStr(str) {
  let h = 2166136261 >>> 0
  const s = String(str || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

function makeRng(seed) {
  let x = (seed || 123456789) >>> 0
  return function () {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}

function statsOf(list) {
  const counts = [0, 0, 0, 0]
  let total = 0
  let maxRun = 0
  let curRun = 0
  let prev = -1
  for (const q of list) {
    if (!q || q.type !== 'single' || !Array.isArray(q.options) || q.options.length < 3) continue
    const idx = normSingleAnswer(q.answer, q.options.length)
    if (idx < 0) continue
    total++
    if (idx < 4) counts[idx]++
    if (idx === prev) {
      curRun++
    } else {
      prev = idx
      curRun = 1
    }
    if (curRun > maxRun) maxRun = curRun
  }
  const maxPct = total ? Math.max(...counts) / total : 0
  return { total, counts, maxPct, maxRun }
}

function formatStats(st) {
  if (!st.total) return '无单选题'
  const parts = ['A', 'B', 'C', 'D'].map((L, i) => L + ' ' + st.counts[i] + '(' + Math.round(st.counts[i] * 100 / st.total) + '%)')
  return parts.join(' / ') + ' | 最长连续同项=' + st.maxRun
}

/* 安全重映射解析中的显式选项字母（旧索引 -> 新索引），保护专业术语不被误改 */
function remapExplanationLetters(text, oldToNew, optLen) {
  if (!text || typeof text !== 'string') return text
  const validLetters = LABELS.slice(0, optLen)
  const L = '[' + validLetters + ']'
  const prot = []
  let s = text

  /* 保护专业术语中的 A/B/C/D：如 维生素A、A型、B族、B超、C反应蛋白、D-二聚体、A链、B细胞、T/B淋巴、CD4 等 */
  const protectPatterns = [
    /(?:维生素|维他命|型|类|组|级|期|带|链|区|域|环|键|点|峰|波|相|群|系|株|亚型|抗原|抗体|细胞|蛋白|受体|酶|因子|血型|型血|超|段|通道|基因|位点|序列)\s*[A-D](?![项选])/g,
    /[A-D]\s*(?:型|族|超|群|链|区|环|波|相|细胞|蛋白|受体|反应蛋白|二聚体|-二聚体|型血|血型|淋巴细胞|维生素|亚型|阶段|期|级|类|股|苷|酸|醇|酮|胺)/g,
    /[A-Za-z]{2,}/g,
    /\b[A-D]\d+\b/g,
    /<[^>]+>/g
  ]
  for (const re of protectPatterns) {
    s = s.replace(re, m => {
      const key = '\uE000P' + prot.length + '\uE001'
      prot.push(m)
      return key
    })
  }

  /* 第一阶段：把明确的选项字母引用替换为内部占位符 */
  const toTok = ch => {
    const oldIdx = LABELS.indexOf(ch)
    if (oldIdx < 0 || oldIdx >= optLen) return ch
    return '\uE002O' + oldIdx + '\uE003'
  }

  /* 1) 句首「A。」「A：」「A.」「选A」「答案A」「正确答案为A」 */
  s = s.replace(new RegExp('(^|[\\n。；;，,（(【\\s])(选|答案为|答案是|答案[：:]?|选[择项]?为?|正确[答选]?项?[是为：:]?)\\s*(' + L + ')(?![A-Za-z0-9])', 'g'),
    (_, p1, p2, ch) => p1 + p2 + toTok(ch))
  s = s.replace(new RegExp('(^|[\\n。；;])(' + L + ')(?=[。：:.、])', 'g'),
    (_, p1, ch) => p1 + toTok(ch))
  /* 2) 「A项」「B选项」「C不对」「D错」「B/C/D」「B、C、D」 */
  s = s.replace(new RegExp('(?<![A-Za-z0-9])(' + L + ')(?=(?:选项|项|正确|错误|不对|错在|为|是|指|属|均|不符|排除))', 'g'),
    (_, ch) => toTok(ch))
  s = s.replace(new RegExp('(?<![A-Za-z0-9])(' + L + '(?:[/、,，]' + L + ')+)(?![A-Za-z0-9])', 'g'),
    seq => seq.replace(new RegExp(L, 'g'), ch => toTok(ch)))

  /* 第二阶段：将占位符替换为新字母 */
  s = s.replace(/\uE002O(\d+)\uE003/g, (_, idxStr) => {
    const oldIdx = parseInt(idxStr, 10)
    const newIdx = oldToNew[oldIdx]
    return newIdx != null ? LABELS[newIdx] : LABELS[oldIdx]
  })

  /* 还原受保护的专业术语与 HTML/MathML */
  s = s.replace(/\uE000P(\d+)\uE001/g, (_, i) => prot[parseInt(i, 10)])
  return s
}

const before = statsOf(questions)
console.log('单选选项分布检查: ' + path.basename(filePath) + '（共 ' + before.total + ' 道单选题）')
console.log('  当前分布: ' + formatStats(before))

const imbalanced = before.total >= 8
  ? (before.maxPct > 0.40 || before.maxRun >= 4)
  : (before.total >= 4 && before.maxPct >= 0.75)

if (checkOnly) {
  if (imbalanced) {
    console.error('❌ FAIL: 单选题答案分布失衡（最高占比 ' + Math.round(before.maxPct * 100) + '%，最长连续同项 ' + before.maxRun + '）。请运行 node balance-options.js <data.json> 均衡选项！')
    process.exit(1)
  }
  console.log('✅ PASS: 单选题答案分布均衡')
  process.exit(0)
}

if (!imbalanced && !forceShuffle) {
  console.log('✅ 当前分布已均衡，无需重排（如需强制重排请加 --force）')
  process.exit(0)
}

/* 收集可重排的单选题 */
const movable = []
let lockedCount = 0
for (let i = 0; i < questions.length; i++) {
  const q = questions[i]
  if (!q || q.type !== 'single' || !Array.isArray(q.options) || q.options.length < 3) continue
  const ansIdx = normSingleAnswer(q.answer, q.options.length)
  if (ansIdx < 0) continue
  if (isPositionLocked(q)) {
    lockedCount++
    continue
  }
  movable.push({ q, ansIdx, order: i })
}

if (!movable.length) {
  console.log('⚠ 无可重排的单选题（可能全部含位置锁词或题数不足）')
  process.exit(0)
}

/* 为可重排题目分配均衡且防连号的目标槽位 */
const rng = makeRng(hashStr(data.subject || filePath) ^ movable.length)
const slotCounts = [0, 0, 0, 0]
let prevSlot = -1
let runLen = 0
let changed = 0

for (const item of movable) {
  const q = item.q
  const optLen = q.options.length
  const maxSlot = Math.min(optLen, 4)
  /* 找当前计数最少的一组候选槽位，尽量避开与上一题相同槽位 */
  let minCnt = Infinity
  for (let s = 0; s < maxSlot; s++) if (slotCounts[s] < minCnt) minCnt = slotCounts[s]
  let candidates = []
  for (let s = 0; s < maxSlot; s++) {
    if (slotCounts[s] <= minCnt + 1 && !(s === prevSlot && runLen >= 2)) candidates.push(s)
  }
  if (!candidates.length) {
    for (let s = 0; s < maxSlot; s++) if (s !== prevSlot) candidates.push(s)
  }
  /* 优先最小计数的槽位，同计数随机挑一个 */
  const bestMin = Math.min(...candidates.map(s => slotCounts[s]))
  const topCands = candidates.filter(s => slotCounts[s] === bestMin)
  const targetSlot = topCands[Math.floor(rng() * topCands.length)]

  /* 构造旧索引 -> 新索引排列：正确项放入 targetSlot，其余干扰项随机洗牌放入剩余槽位 */
  const distractors = []
  for (let j = 0; j < optLen; j++) if (j !== item.ansIdx) distractors.push(j)
  for (let j = distractors.length - 1; j > 0; j--) {
    const k = Math.floor(rng() * (j + 1))
    const tmp = distractors[j]; distractors[j] = distractors[k]; distractors[k] = tmp
  }
  const newOrder = new Array(optLen) // newIdx -> oldIdx
  newOrder[targetSlot] = item.ansIdx
  let dp = 0
  for (let j = 0; j < optLen; j++) {
    if (j === targetSlot) continue
    newOrder[j] = distractors[dp++]
  }
  const oldToNew = {}
  for (let newIdx = 0; newIdx < optLen; newIdx++) oldToNew[newOrder[newIdx]] = newIdx

  const wasSame = newOrder.every((oldIdx, newIdx) => oldIdx === newIdx)
  if (!wasSame) {
    q.options = newOrder.map(oldIdx => q.options[oldIdx])
    q.answer = (typeof q.answer === 'string' && /^[A-H]$/i.test(q.answer.trim()))
      ? LABELS[targetSlot]
      : targetSlot
    if (q.explanation) {
      q.explanation = remapExplanationLetters(q.explanation, oldToNew, optLen)
    }
    changed++
  }

  slotCounts[targetSlot]++
  if (targetSlot === prevSlot) runLen++
  else { prevSlot = targetSlot; runLen = 1 }
}

const after = statsOf(questions)
fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8')
console.log('  已重排: ' + changed + ' 题（跳过位置锁定题 ' + lockedCount + ' 题）')
console.log('  重排后分布: ' + formatStats(after))
console.log('✅ 已写回 ' + filePath)
