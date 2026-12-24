#!/usr/bin/env node
/* check-explanation.js — 题目质量与选项分布机器关卡
 * 用法: node check-explanation.js <data.json>
 * 职责: 出题后逐题校验题目数据质量：
 *   A. 解析质量与清晰度（六类题型）：
 *      1. 空解析 / 纯答案字母 / 纯对错词 / 通用套话推诿
 *      2. 过短不足以说清道理（客观题 single/multi/tf < 12 字；填空/名解/简答 < 10 字）
 *      3. 单选/多选敷衍排错（如全篇仅写「其余选项均错误/B、C、D不符合」而无实质排错内容）
 *      4. 判断题判「错」时只说错误未指出具体错因或正确说法
 *   B. options 纯文本（禁「A. xxx」序号前缀，模板再拼变「A. A.」双序号）
 *   C. 填空空占位统一「____」（4 个半角下划线，多空答案有分隔符）
 *   D. 名词解释 answer = 完整实质定义（≥10 字且非复读题干）
 *   E. 简答 answer 结构化分点（禁一大段无结构）
 *   F. 单选答案选项分布均衡（防止正确答案扎堆 A：≥8 题时单选项 >40% 或 ≥4 连同字母即 FAIL）
 * 退出码: 0=通过  1=FAIL（打回补写或重排选项）
 */
'use strict'
const fs = require('fs')
const path = require('path')

if (process.argv.length < 3) {
  console.error('用法: node check-explanation.js <data.json>')
  process.exit(1)
}
const d = JSON.parse(fs.readFileSync(path.resolve(process.argv[2]), 'utf8').replace(/^\uFEFF/, ''))
const qs = d.questions || []
const fails = []

const norm = s => String(s || '').replace(/[\s　]/g, '')
const ANS_RE = /^(答案[：:]?)?[A-E]([、,，/ ]?[A-E])*$/i
const TF_RE = /^(答案[：:]?)?(正确|错误|对|错|√|×)$/
/* 通用套话：所有题雷同无针对性（含「见资料参考答案」类推诿——让用户自己找答案 = 不合格） */
const GENERIC_RE = /本题考查|本题考察|本题主要|本题重点|掌握其核心|掌握核心|具有重要意义|核心要点|基础概念|相关知识|理解.{0,6}机制|本题目|本题目考查|此题考查|见资料参考答案|答案依据见资料|参考答案见|定义见资料|详见资料|详见教材|见课本/
/* 敷衍排错套话：整段短解析里只靠一句「其余均错/B、C、D非其…」糊弄 */
const LAZY_ELIM_RE = /(?:其余|其他)(?:各?项|选项)?均?(?:错误|不对|不正确|不符合|无关|非)|[A-D](?:[/、,，][A-D]){1,2}(?:项|选项)?(?:均|都)?(?:错误|不对|不正确|不符合|非其|无关)/
/* 机械逐项拆解检测：同一题解析把 A/B/C/D 四个选项一板一眼逐个点名拆解，读着累 */
const OVER_SPLIT_RE = /(?:A\s*[项选项.:：][\s\S]*B\s*[项选项.:：][\s\S]*C\s*[项选项.:：][\s\S]*D\s*[项选项.:：])|(?:【[^】]{2,8}】[\s\S]*【[^】]{2,8}】[\s\S]*【[^】]{2,8}】)/

function normSingleIdx(a, len) {
  if (typeof a === 'number' && a >= 0 && a < len) return a
  if (typeof a === 'string') {
    const t = a.trim().toUpperCase()
    if (/^[A-H]$/.test(t)) return t.charCodeAt(0) - 65
    if (/^\d+$/.test(t)) return parseInt(t, 10)
  }
  return -1
}
function isTfFalse(a) {
  if (a === false || a === 0) return true
  return /^(错|错误|否|假|×|✗|F|FALSE|NO|N|0)$/i.test(String(a == null ? '' : a).trim())
}

let overSplitCount = 0
const singleCounts = [0, 0, 0, 0]
let singleTotal = 0
let maxRun = 0, curRun = 0, prevSingle = -1

qs.forEach(function (q) {
  const type = q.type
  const stem = String(q.stem || '')
  const ans = String(q.answer || '')
  const expRaw = String(q.explanation || '')
  const s = norm(expRaw)
  if (OVER_SPLIT_RE.test(expRaw)) overSplitCount++

  /* A. 解析质量与清晰度（所有题型） */
  const minLen = (type === 'single' || type === 'multi' || type === 'tf') ? 12 : 10
  let why = null
  if (!s) why = '解析为空'
  else if (ANS_RE.test(s)) why = '纯答案字母（「' + expRaw + '」）——只写答案不解释'
  else if (TF_RE.test(s)) why = '纯对错词（「' + expRaw + '」）——只说对错不说明依据'
  else if (GENERIC_RE.test(s)) why = '通用套话/推诿（「' + expRaw.slice(0, 30) + '…」）——须贴本题实际依据，禁止「见资料参考答案」式让用户自己找'
  else if (s.length < minLen) why = '解析过短（仅 ' + s.length + ' 字，该题型至少需 ' + minLen + ' 字说清依据）'
  else if ((type === 'single' || type === 'multi') && LAZY_ELIM_RE.test(s) && s.length < 36) {
    why = '敷衍排错（「' + expRaw.slice(0, 36) + '…」）——须点明具体干扰项错在哪/对应什么概念，禁止「其余均错」一笔带过'
  } else if (type === 'tf' && isTfFalse(q.answer) && /^(该说法|本题|题干|表述)?(错误|不正确|不对)[。！!]?$/.test(s)) {
    why = '判断错题未指出错因——须写明「错在哪个词/数值 → 正确表述应为什么」'
  }
  if (why) fails.push({ id: q.id, type: type, stem: stem.slice(0, 24), why: why })

  /* B. options 纯文本（检查全部选项，避免误杀 E. coli / S. aureus 等拉丁学名） */
  if (Array.isArray(q.options) && q.options.length) {
    const prefHits = q.options.filter((opt, idx) => {
      const t = String(opt || '').trim()
      const expectedLetter = String.fromCharCode(65 + idx)
      return new RegExp('^' + expectedLetter + '[.、．)）](?!\\s*[a-z]{3,}\\b)', 'i').test(t)
    })
    if (prefHits.length >= 2 || (q.options.length >= 2 && /^[A-F][.、．)）]\s*[\u4e00-\u9fa5]/.test(String(q.options[0] || '').trim()))) {
      fails.push({ id: q.id, type: type, stem: stem.slice(0, 24), why: 'options 带序号前缀（「' + String(q.options[0] || '').slice(0, 20) + '…」）——前端会自动拼序号，须存纯文本选项' })
    }
  }

  /* C. 填空空占位统一「____」（只查下划线占位，不误杀正文普通空格；仅多空时校验答案分隔符） */
  if (type === 'fill') {
    const blanks = stem.match(/[_＿]{2,}/g) || []
    blanks.forEach(function (b) {
      if (b !== '____') {
        fails.push({ id: q.id, type: 'fill', stem: stem.slice(0, 24), why: '填空空占位不统一（「' + b.slice(0, 10) + '」）——建议统一为「____」（4 个半角下划线）' })
      }
    })
    const hasSep = /[;；、,，\/]/.test(ans)
    if (blanks.length >= 2 && !hasSep) {
      fails.push({ id: q.id, type: 'fill', stem: stem.slice(0, 24), why: '题干有 ' + blanks.length + ' 个空位，但答案无分隔符（「' + ans.slice(0, 20) + '…」）——多空答案须用分号「；」或顿号「、」间隔' })
    }
  }

  /* D. 名词解释 answer 须为完整实质定义（≥10 字且非纯复读题干） */
  if (type === 'terminology') {
    const t = norm(ans)
    if (t.length < 10 || t === norm(stem)) {
      fails.push({ id: q.id, type: 'terminology', stem: stem.slice(0, 24), why: '名解答案过短或仅复读术语（' + t.length + ' 字）——须给出完整定义解释与核心要点' })
    }
  }

  /* E. 简答答案结构化分点（禁一大段无结构） */
  if (type === 'essay') {
    const len = norm(ans).length
    const hasPoints = /①|②|③|（1）|\(1\)|（2）|1[.、]|2[.、]|；/.test(ans)
    if (len > 120 && !hasPoints) {
      fails.push({ id: q.id, type: 'essay', stem: stem.slice(0, 24), why: '简答答案 ' + len + ' 字但无分点结构——须分点（①…②… / （1）…（2）… / 1.…2.…）' })
    }
  }

  /* F. 统计单选题答案分布 */
  if (type === 'single' && Array.isArray(q.options) && q.options.length >= 3) {
    const idx = normSingleIdx(q.answer, q.options.length)
    if (idx >= 0) {
      singleTotal++
      if (idx < 4) singleCounts[idx]++
      if (idx === prevSingle) curRun++
      else { prevSingle = idx; curRun = 1 }
      if (curRun > maxRun) maxRun = curRun
    }
  }
})

/* 单选答案分布硬校验（防扎堆 A） */
const distFails = []
if (singleTotal >= 8) {
  const letters = ['A', 'B', 'C', 'D']
  singleCounts.forEach((cnt, i) => {
    const pct = cnt / singleTotal
    if (pct > 0.40) {
      distFails.push('选项 ' + letters[i] + ' 占比 ' + Math.round(pct * 100) + '%（' + cnt + '/' + singleTotal + '，超过 40% 上限）——请运行 balance-options.js 均衡选项')
    }
  })
  if (maxRun >= 4) {
    distFails.push('存在连续 ' + maxRun + ' 道单选题答案相同——请运行 balance-options.js 打散连号')
  }
} else if (singleTotal >= 4) {
  const maxCnt = Math.max(...singleCounts)
  if (maxCnt / singleTotal >= 0.75) {
    distFails.push('单选仅 ' + singleTotal + ' 题但单一选项占 ' + Math.round(maxCnt * 100 / singleTotal) + '%（≥75%）——请运行 balance-options.js 均衡选项')
  }
}

console.log('题目质量校验: ' + qs.length + ' 题')
if (singleTotal > 0) {
  const distStr = ['A', 'B', 'C', 'D'].map((L, i) => L + ' ' + singleCounts[i] + '(' + Math.round(singleCounts[i] * 100 / singleTotal) + '%)').join(' / ')
  console.log('  单选答案分布(' + singleTotal + '题): ' + distStr + ' | 最长连续同项=' + maxRun)
}
if (qs.length >= 6 && overSplitCount / qs.length > 0.35) {
  console.log('  ⚠ [可读性提醒] 检测到 ' + overSplitCount + '/' + qs.length + ' 题存在机械逐项拆分（逐个点名 A/B/C/D 或每题套 3 个以上【标签】），建议改为 1～2 句整体连贯、重点加粗的自然解析，避免阅读疲劳。')
}

if (fails.length || distFails.length) {
  if (fails.length) {
    console.log('❌ FAIL ' + fails.length + ' 处题目/解析不规范，打回补写:')
    fails.forEach(f => console.log('  · ' + f.id + ' [' + f.type + '] 「' + f.stem + '」→ ' + f.why))
  }
  if (distFails.length) {
    console.log('❌ FAIL 单选答案选项分布失衡:')
    distFails.forEach(m => console.log('  · ' + m))
  }
  console.log('  单选正例：「大叶性肺炎的典型致病菌为**肺炎链球菌**，病变呈纤维素性炎；与之易混的**支原体**主要引起肺间质性肺炎。」')
  console.log('  判断正例：「表述错误，错在「异源细胞」：化生仅发生于**同源性细胞**之间（如柱状上皮化生为鳞状上皮）。」')
  process.exit(1)
}
console.log('✅ 全部题目数据规范（清晰解析 / 选项均衡 / 纯文本 options / 统一填空 / 名解完整句 / 简答结构化）')
