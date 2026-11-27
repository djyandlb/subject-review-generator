#!/usr/bin/env node
/**
 * check-quiz-logic.js — 题型渲染与判分一致性校验
 *
 * 拦截以下事故（均在实际交付中发生过）：
 *   A. 判断题 answer 是 '对'/'错' 字符串，判分却拿布尔值严格比较 → 选什么都判错
 *   B. 多选题 reveal 只输出答案、不输出解析
 *   C. 刷题弹窗缺 multi / fill / essay 分支 → 抽到这几类只有题干
 *   D. 名词解释渲染层硬编码「答案：」前缀，数据里又带一个 → 双前缀
 *   E. 填空 / 简答按钮带 quiz-opt 类却掉进判分分支
 *
 * 用法：
 *   node check-quiz-logic.js <index.html 或 模板.html>
 * 退出码：0 全通过 / 2 存在违规
 */
'use strict';
const fs = require('fs');
const path = require('path');

const file = process.argv[2];
if (!file) {
  console.error('用法: node check-quiz-logic.js <html文件>');
  process.exit(1);
}
const src = fs.readFileSync(path.resolve(file), 'utf8');

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail: detail || '' });
}

/* ── 1. 判断题判分必须走归一化，禁止布尔与字符串混比 ── */
const rawTfCmp = /if\s*\(\s*val\s*===\s*q\.answer\s*\)/.test(src);
check('判断题判分无布尔/字符串混比', !rawTfCmp,
  rawTfCmp ? '发现 val === q.answer（q.answer 可能是 "对"/"错" 字符串）' : '');

const hasNormalizer = /function\s+tfAnswerIsTrue\s*\(/.test(src);
check('存在 tfAnswerIsTrue 归一化函数', hasNormalizer);

const tfUsesNorm = /const\s+answerTrue\s*=\s*tfAnswerIsTrue\(q\.answer\)/.test(src)
  && /valTrue\s*===\s*answerTrue/.test(src);
check('判断题判分使用归一化结果比较', tfUsesNorm);

/* ── 2. 多选题 reveal 必须含解析 ── */
const multiReveal = src.match(/data-qtype="multi"[\s\S]{0,1600}?question-answer-reveal[^;]*;/);
check('多选题 reveal 输出解析', !!(multiReveal && /📖/.test(multiReveal[0])),
  multiReveal && !/📖/.test(multiReveal[0]) ? 'reveal 只有答案，没有 explanation' : '');

/* ── 3. 主区域渲染：六题型分支齐全 ── */
for (const t of ['choice', 'truefalse', 'terminology', 'fill', 'essay', 'multi']) {
  const re = new RegExp("qtype\\s*===\\s*'" + t + "'");
  check('主区域渲染含 ' + t + ' 分支', re.test(src));
}

/* ── 4. 刷题弹窗：六题型分支齐全 ── */
for (const t of ['choice', 'truefalse', 'multi', 'fill', 'terminology', 'essay']) {
  const re = new RegExp("q\\._type\\s*===\\s*'" + t + "'");
  check('刷题弹窗含 ' + t + ' 分支', re.test(src));
}
const fillEssaySelfAssess = /q\._type\s*===\s*'terminology'\s*\|\|\s*q\._type\s*===\s*'fill'\s*\|\|\s*q\._type\s*===\s*'essay'/.test(src);
check('填空/简答走自评分支而非判分', fillEssaySelfAssess,
  fillEssaySelfAssess ? '' : '它们是展示型题型，掉进判分会把「显示答案」当选项判错');

/* ── 5. 名词解释不得双前缀（只看 terminology 分支，fill 的「答案：」是正常前缀） ── */
const termBranch = src.match(/qtype\s*===\s*'terminology'[\s\S]{0,700}?<\/div>';/);
const hardPrefix = !!(termBranch && /<strong>答案：<\/strong>/.test(termBranch[0]));
check('名词解释渲染无硬编码「答案：」前缀', !hardPrefix,
  hardPrefix ? '数据 fullAnswer 已带前缀，渲染再加会重复' : '');

const hasFormatter = /function\s+formatTermAnswer\s*\(/.test(src);
check('存在 formatTermAnswer 排版函数', hasFormatter);
check('名词解释渲染走 formatTermAnswer',
  /formatTermAnswer\(q\.fullAnswer/.test(src));

/* ── 6. 多选题结果提示与错题本 ── */
check('多选题有结果提示节点', /multi-result-tip/.test(src));
const multiWrongBook = /multi-opt input:checked[\s\S]{0,2200}?addToWrongBook\(q\.id\)/.test(src);
check('多选题答错写入错题本', multiWrongBook,
  multiWrongBook ? '' : '答错不进错题本会导致错题本漏收多选');

/* ── 7. 错题本完整性（漏题型 = 徽章有数字但列表空白） ── */
const wbBranch = src.match(/if\s*\(\s*state\.questionTab\s*===\s*'wrongbook'\s*\)\s*\{[\s\S]{0,900}?\n\s*\}\s*else/);
const wbHardcoded3 = !!(wbBranch && /\['choice'\s*,\s*'truefalse'\s*,\s*'terminology'\]/.test(wbBranch[0]));
check('错题本遍历不再硬编码三种题型', !wbHardcoded3,
  wbHardcoded3 ? '多选/填空/简答的错题永远查不到，徽章有数字而列表为空' : '');

check('存在 getWrongBookQuestions 统一收集函数',
  /function\s+getWrongBookQuestions\s*\(/.test(src));

const orderMatch = src.match(/const\s+QUESTION_TYPE_ORDER\s*=\s*\[([^\]]*)\]/);
let orderTypes = [];
if (orderMatch) {
  orderTypes = orderMatch[1].split(',').map(s => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
}
const missingOrder = ['choice', 'multi', 'truefalse', 'terminology', 'fill', 'essay']
  .filter(t => orderTypes.indexOf(t) < 0);
check('QUESTION_TYPE_ORDER 覆盖六种题型', orderTypes.length > 0 && missingOrder.length === 0,
  orderTypes.length === 0 ? '未定义 QUESTION_TYPE_ORDER' : '缺少 ' + missingOrder.join(','));

check('错题本加载时清洗失效 id',
  /function\s+loadWrongBook[\s\S]{0,700}?getQuestionIdSet\(\)/.test(src),
  '题库重建后旧 id 残留会让徽章数字虚高');

check('答错后即时刷新侧栏徽章',
  /function\s+addToWrongBook[\s\S]{0,500}?renderSidebar\(\)/.test(src));

const mainChoiceWb = /chosen\s*!==\s*correct\s*\)\s*addToWrongBook\(q\.id\)/.test(src);
check('主区选择题答错写入错题本', mainChoiceWb,
  mainChoiceWb ? '' : '只有弹窗刷题写错题本，主区点选会被漏收');

const mainTfWb = /chosenTrue\s*!==\s*answerTrue\s*\)\s*addToWrongBook\(q\.id\)/.test(src);
check('主区判断题答错写入错题本', mainTfWb);

check('错题本卡片标注来源题型', /wrongbook-src/.test(src),
  '混合题型清单不标来源，分不清是多选还是单选');

/* 弹窗 labels 必须提到函数顶层：锁在 choice 分支内会让多选题渲染抛 ReferenceError */
const quizFn = (function () {
  const a = src.indexOf('function showQuizQuestion()');
  if (a < 0) return '';
  const b = src.indexOf('function showQuizResult()', a);
  return src.slice(a, b < 0 ? a + 9000 : b);
})();
const labelsNested = /if\s*\(\s*q\._type\s*===\s*'choice'\s*\)\s*\{\s*\n\s*const\s+labels\s*=/.test(quizFn);
check('弹窗 labels 定义在多选题分支之前', quizFn.length > 0 && !labelsNested,
  labelsNested ? 'const labels 被锁在 choice 分支内，multi 分支引用即抛 ReferenceError' : '');

/* ── 8. 答案字段映射不互相覆盖（针对 fill-template 产物） ── */
const bankMatch = src.match(/const QUESTION_BANK = (\{[\s\S]*?\});\r?\n/);
if (bankMatch) {
  let bank = null;
  try { bank = JSON.parse(bankMatch[1]); } catch (e) { bank = null; }
  if (bank) {
    const terms = bank.terminology || [];
    const same = terms.filter(q => q.fullAnswer && q.explanation && q.fullAnswer === q.explanation);
    check('名词解释答案与解析未互相覆盖', same.length === 0,
      same.length ? same.length + ' 条 fullAnswer 与 explanation 完全相同（字段映射被覆盖）' : '');

    const tfs = bank.truefalse || [];
    const bad = [];
    for (const q of tfs) {
      const v = q.answer;
      const okType = typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string';
      if (!okType) bad.push(q.id);
        }
    check('判断题答案类型可归一化', bad.length === 0, bad.join(','));

    const multiNoExp = (bank.multi || []).filter(q => !q.explanation || q.explanation.trim().length < 5);
    check('多选题全部带解析', multiNoExp.length === 0,
      multiNoExp.length ? multiNoExp.map(q => q.id).join(',') + ' 缺解析' : '');

    const multiNoAns = (bank.multi || []).filter(q => !Array.isArray(q.answer) || !q.answer.length);
    check('多选题全部带答案', multiNoAns.length === 0,
      multiNoAns.length ? multiNoAns.map(q => q.id).join(',') + ' 缺答案' : '');
  }
}

/* ── 输出 ── */
console.log('\n题型渲染与判分一致性校验: ' + path.basename(file) + '\n');
let fail = 0;
for (const r of results) {
  if (!r.ok) fail++;
  console.log((r.ok ? '  ✅ ' : '  💥 ') + r.name + (r.ok ? '' : '　' + r.detail));
}
console.log('\n检查项 ' + results.length + '，失败 ' + fail);
if (fail === 0) {
  console.log('✅ PASS：题型分支、判分口径、答案排版一致');
  process.exit(0);
} else {
  console.log('💥 FAIL：先修上述问题再交付');
  process.exit(2);
}
