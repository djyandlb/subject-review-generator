#!/usr/bin/env node
/**
 * check-quiz-logic.js — 题型判分、占位符与扩展组件 CSS 挂载统一校验（全量无豁免）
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

const isV3Template = src.includes('RV-TEMPLATE') || src.includes('function showQuizQuestion()');
check('基于统一 v3 Soft UI 模板骨架', isV3Template,
  isV3Template ? '' : '未检测到 RV-TEMPLATE / v3 模板结构，严禁脱离统一模板另起炉灶');

/* ── 通用硬规则（全部必查） ── */
const rawTfCmp = /if\s*\(\s*val\s*===\s*q\.answer\s*\)/.test(src);
check('判断题判分无 val === q.answer 布尔/字符串混比', !rawTfCmp,
  rawTfCmp ? '发现 val === q.answer（q.answer 可能是 "对"/"错" 字符串，须先归一化）' : '');

const isBlankTemplate = /const KNOWLEDGE_CATEGORIES = \[\s*\/\/\s*===/.test(src);
const rawPlaceholders = isBlankTemplate
  ? (src.match(/\[\[(?:math|chem|circuit):[A-Za-z0-9_\-]+\]\]/g) || [])
  : (src.match(/\[\[(?:math|chem|circuit):[A-Za-z0-9_\-]+\]\]|\{\{(?:学科名|副标题|学科图标)\}\}/g) || []);
check('页面无未展开占位符残留', rawPlaceholders.length === 0,
  rawPlaceholders.length ? '发现残留: ' + [...new Set(rawPlaceholders)].slice(0, 6).join(', ') : '');

const hasMathAnnotationHide = !/<math\b/i.test(src) || /annotation[\s\S]{0,60}display\s*:\s*none/i.test(src);
check('含 MathML 时已隐藏 <annotation> 原始 LaTeX', hasMathAnnotationHide,
  hasMathAnnotationHide ? '' : '须添加 math annotation, math annotation * { display: none !important }');

if (isV3Template) {
  /* ── 路线 A · v3 模板全套回归源码校验 ── */
  const hasNormalizer = /function\s+tfAnswerIsTrue\s*\(/.test(src);
  check('存在 tfAnswerIsTrue 归一化函数', hasNormalizer);

  const tfUsesNorm = /const\s+answerTrue\s*=\s*tfAnswerIsTrue\(q\.answer\)/.test(src)
    && /valTrue\s*===\s*answerTrue/.test(src);
  check('判断题判分使用归一化结果比较', tfUsesNorm);

  const multiReveal = src.match(/data-qtype="multi"[\s\S]{0,1600}?question-answer-reveal[^;]*;/);
  check('多选题 reveal 输出解析', !!(multiReveal && /formatExplanation|📖/.test(multiReveal[0])),
    multiReveal && !/formatExplanation|📖/.test(multiReveal[0]) ? 'reveal 只有答案，没有 explanation' : '');

  for (const t of ['choice', 'truefalse', 'terminology', 'fill', 'essay', 'multi']) {
    const re = new RegExp("qtype\\s*===\\s*'" + t + "'");
    check('主区域渲染含 ' + t + ' 分支', re.test(src));
  }

  for (const t of ['choice', 'truefalse', 'multi', 'fill', 'terminology', 'essay']) {
    const re = new RegExp("q\\._type\\s*===\\s*'" + t + "'");
    check('刷题弹窗含 ' + t + ' 分支', re.test(src));
  }
  const fillEssaySelfAssess = /q\._type\s*===\s*'terminology'\s*\|\|\s*q\._type\s*===\s*'fill'\s*\|\|\s*q\._type\s*===\s*'essay'/.test(src);
  check('填空/简答走自评分支而非判分', fillEssaySelfAssess,
    fillEssaySelfAssess ? '' : '它们是展示型题型，掉进判分会把「显示答案」当选项判错');

  const termBranch = src.match(/qtype\s*===\s*'terminology'[\s\S]{0,700}?<\/div>';/);
  const hardPrefix = !!(termBranch && /<strong>答案：<\/strong>/.test(termBranch[0]));
  check('名词解释渲染无硬编码「答案：」前缀', !hardPrefix,
    hardPrefix ? '数据 fullAnswer 已带前缀，渲染再加会重复' : '');

  const hasFormatter = /function\s+formatTermAnswer\s*\(/.test(src);
  check('存在 formatTermAnswer 排版函数', hasFormatter);
  check('名词解释渲染走 formatTermAnswer', /formatTermAnswer\(q\.fullAnswer/.test(src));

  check('多选题有结果提示节点', /multi-result-tip/.test(src));
  const multiWrongBook = /multi-opt input:checked[\s\S]{0,2200}?addToWrongBook\(q\.id\)/.test(src);
  check('多选题答错写入错题本', multiWrongBook,
    multiWrongBook ? '' : '答错不进错题本会导致错题本漏收多选');

  const wbBranch = src.match(/if\s*\(\s*state\.questionTab\s*===\s*'wrongbook'\s*\)\s*\{[\s\S]{0,900}?\n\s*\}\s*else/);
  const wbHardcoded3 = !!(wbBranch && /\['choice'\s*,\s*'truefalse'\s*,\s*'terminology'\]/.test(wbBranch[0]));
  check('错题本遍历不再硬编码三种题型', !wbHardcoded3,
    wbHardcoded3 ? '多选/填空/简答的错题永远查不到，徽章有数字而列表为空' : '');

  check('存在 getWrongBookQuestions 统一收集函数', /function\s+getWrongBookQuestions\s*\(/.test(src));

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
    /function\s+addToWrongBook[\s\S]{0,500}?(?:renderSidebar\(\)|updateWrongBookBadgeInPlace\(\))/.test(src));

  const mainChoiceWb = /chosen\s*!==\s*correct\s*\)\s*addToWrongBook\(q\.id\)/.test(src);
  check('主区选择题答错写入错题本', mainChoiceWb,
    mainChoiceWb ? '' : '只有弹窗刷题写错题本，主区点选会被漏收');

  const mainTfWb = /chosenTrue\s*!==\s*answerTrue\s*\)\s*addToWrongBook\(q\.id\)/.test(src);
  check('主区判断题答错写入错题本', mainTfWb);

  check('错题本卡片标注来源题型', /wrongbook-src/.test(src),
    '混合题型清单不标来源，分不清是多选还是单选');

  const quizFn = (function () {
    const a = src.indexOf('function showQuizQuestion()');
    if (a < 0) return '';
    const b = src.indexOf('function showQuizResult()', a);
    return src.slice(a, b < 0 ? a + 9000 : b);
  })();
  const labelsNested = /if\s*\(\s*q\._type\s*===\s*'choice'\s*\)\s*\{\s*\n\s*const\s+labels\s*=/.test(quizFn);
  check('弹窗 labels 定义在多选题分支之前', quizFn.length > 0 && !labelsNested,
    labelsNested ? 'const labels 被锁在 choice 分支内，multi 分支引用即抛 ReferenceError' : '');

  /* ── 交互与视觉回归防线（护栏 #56 / #57 / #58） ── */
  const hasSummaryFadeBox = /\.concept-card-summary::after\s*\{[^}]*linear-gradient/i.test(src);
  check('知识卡摘要无 ::after 渐隐色差方块', !hasSummaryFadeBox,
    hasSummaryFadeBox ? '存在 .concept-card-summary::after 渐隐伪元素，会导致右下角色差方块（改用 -webkit-line-clamp）' : '');

  const hasCancelTransition = /function\s+cancelKnowledgeTransition\s*\(/.test(src)
    && /token\s*!==\s*knowledgeAnimToken\s*\|\|\s*state\.sidebarMode\s*!==\s*'knowledge'/.test(src);
  check('知识卡切换动画具备防串页取消守卫', hasCancelTransition,
    hasCancelTransition ? '' : '缺少 cancelKnowledgeTransition 或 sidebarMode 守卫，快速切题目页会把知识卡 append 进题目列表');

  const subClickBlock = (src.match(/const\s+sub\s*=\s*target\.closest\('\.sidebar-subcategory'\)[\s\S]{0,600}?return;/) || [''])[0];
  const subResetsMode = /state\.sidebarMode\s*=\s*'knowledge'/.test(subClickBlock)
    && /state\.activeCreativeTab\s*=\s*null/.test(subClickBlock);
  check('点击侧栏小节可从扩展组件切回知识卡', subResetsMode,
    subResetsMode ? '' : '.sidebar-subcategory 点击分支未重置 sidebarMode="knowledge" 与 activeCreativeTab=null');

  const formulaEqNoYScroll = /\.formula-eq\s*\{[^}]*overflow-x\s*:\s*auto[^}]*overflow-y\s*:\s*hidden/.test(src);
  check('公式容器 .formula-eq 已禁止幽灵竖向滚动条', formulaEqNoYScroll,
    formulaEqNoYScroll ? '' : '.formula-eq 裸写 overflow-x:auto 会隐式触发 overflow-y:auto，导致 MathML 分式旁出现竖向滚动条');

  const circuitSvgs = [...src.matchAll(/<figure class=\\?"formula-figure formula-circuit\\?">[\s\S]*?<svg[\s\S]*?<\/svg>/gi)].map(m => m[0]);
  if (circuitSvgs.length > 0) {
    const dirty = circuitSvgs.filter(s => /fill\s*[:=]\s*\\?"?(?:white|bg|#fff(?:fff)?|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(s));
    check('内联电路图 SVG 全透明无白色填充块（' + circuitSvgs.length + ' 张）', dirty.length === 0,
      dirty.length ? dirty.length + ' 张电路图残留白色填充，请用 render-circuit.py 净化' : '');
  }

  /* ── 成品数据裸手打数学公式残留检测（护栏 #63：防漏网公式进成品） ── */
  const catMatch = src.match(/const KNOWLEDGE_CATEGORIES = (\[[\s\S]*?\]);\r?\n/);
  if (catMatch && !isBlankTemplate) {
    let cats = null;
    try { cats = JSON.parse(catMatch[1]); } catch (e) { cats = null; }
    if (Array.isArray(cats)) {
      const leakList = [];
      const eqRe = /(?<![A-Za-z0-9\u0391-\u03c9\/:])([A-Za-z\u0391-\u03c9][A-Za-z0-9\u0391-\u03c9_^()\/·×+\-−\s]{0,28})=\s*([A-Za-z0-9\u0391-\u03c9_^()\/·×+\-−√∑∫.\s]{2,72})/g;
      for (const cat of cats) {
        for (const k of (cat.concepts || [])) {
          let txt = String(k.content || '')
            .replace(/<math\b[\s\S]*?<\/math>/gi, ' ')
            .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
            .replace(/<code\b[\s\S]*?<\/code>/gi, ' ')
            .replace(/https?:\/\/\S+/gi, ' ')
            .replace(/<sub[^>]*>([^<]{1,12})<\/sub>/gi, '_$1')
            .replace(/<sup[^>]*>([^<]{1,12})<\/sup>/gi, '^$1')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&minus;/gi, '−').replace(/&middot;/gi, '·').replace(/&times;/gi, '×')
            .replace(/\s+/g, ' ');
          let m;
          eqRe.lastIndex = 0;
          while ((m = eqRe.exec(txt))) {
            const lhs = m[1].trim();
            const rhs = m[2].trim().replace(/[，。；！？、）)]+$/, '');
            const hasOp = /[\/+−·×^√∑∫]|\([^()]{2,}\)|[A-Za-z0-9_]\s*-\s*[A-Za-z0-9_]/.test(lhs + ' ' + rhs);
            const isAsciiIdOnly = /^[A-Za-z_][A-Za-z0-9_]*$/.test(lhs) && /^[A-Za-z0-9_.+-]+$/.test(rhs) && !/[\/·×^()]/.test(rhs);
            if (hasOp && !isAsciiIdOnly && (lhs.length + rhs.length) >= 5) {
              leakList.push(k.id + ': ' + (lhs + ' = ' + rhs).slice(0, 48));
              break;
            }
          }
        }
      }
      check('知识卡正文无漏网裸手打数学公式', leakList.length === 0,
        leakList.length ? '发现 ' + leakList.length + ' 张卡残留裸公式: ' + leakList.slice(0, 4).join(' ｜ ') : '');
    }
  }
}

/* ── 主题 RGB 同步与扩展组件 CSS 挂载统一校验（护栏 #54 / #55） ── */
const styleBlocks = [];
{
  const stRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let sm;
  while ((sm = stRe.exec(src))) styleBlocks.push(sm[1]);
}
const allCss = styleBlocks.join('\n');
const rootMatch = allCss.match(/:root\s*\{([\s\S]*?)\}/);
if (rootMatch) {
  const rootBody = rootMatch[1];
  const accM = rootBody.match(/--color-accent\s*:\s*#([0-9a-f]{6})\b/i);
  const accRgbM = rootBody.match(/--accent-rgb\s*:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (accM && accRgbM) {
    const h = accM[1];
    const exp = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)].join(',');
    const got = [accRgbM[1], accRgbM[2], accRgbM[3]].map(Number).join(',');
    check('--accent-rgb 与 --color-accent 一致', exp === got,
      exp === got ? '' : '--color-accent=#' + h + '（应为 ' + exp + '），但 --accent-rgb=' + got + '，会导致页面半边残留旧色阴影');
  }
}

const usesCreativeKit = /RV_KIT\.register(?:Tab|DetailWidget)\s*\(/.test(src);
if (usesCreativeKit || allCss.includes('RV-KIT-STYLES')) {
  check('扩展组件统一样式块 RV-KIT-STYLES 已挂载', allCss.includes('RV-KIT-STYLES'),
    '缺少 06-creative-slots.css 挂载标记，扩展组件 CSS 可能未挂载');
  check('侧栏扩展区具备与章节树对齐的内边距', /\.sidebar-creative-section\s*\{[^}]*padding\s*:\s*0\s+var\(--space-4\)/.test(allCss),
    '.sidebar-creative-section 缺少 padding: 0 var(--space-4) ...，会导致侧栏按钮贴边错位');
  check('扩展组件滑块已挂载自定义 Soft UI 样式', /-webkit-slider-thumb/.test(allCss),
    '缺少自定义滑块轨道/拇指样式，浏览器会渲染丑陋的原生粗黑条');
  check('扩展组件统一表格 .rv-table 与首列防折行已挂载', /\.rv-table\s+td:first-child\s*\{[^}]*white-space\s*:\s*nowrap/.test(allCss),
    '缺少 .rv-table 首列 nowrap 样式，表格首列按钮会被压成多行竖条');
}
/* ── 顶栏右上角仅保留「收藏」「刷题」两个按钮，禁止扩展组件向顶栏塞入口（护栏 #72） ── */
if (isV3Template) {
  const headerActionsM = src.match(/<div\s+class="header-actions"[^>]*>([\s\S]*?)<\/div>/i);
  if (headerActionsM) {
    const btnIds = [...headerActionsM[1].matchAll(/<button\b[^>]*\bid="([^"]+)"/gi)].map(m => m[1]);
    const totalBtns = (headerActionsM[1].match(/<button\b/gi) || []).length;
    const okHeaderBtns = totalBtns === 2 && btnIds.length === 2 && btnIds.includes('btnFavorites') && btnIds.includes('btnQuiz');
    check('顶栏右上角仅保留「收藏」与「刷题」两个按钮', okHeaderBtns,
      okHeaderBtns ? '' : '检测到右上角 .header-actions 含 ' + totalBtns + ' 个按钮（ids=' + btnIds.join(',') + '），实验室等入口一律放左侧栏');
  }
  const hasHeaderActionCall = /RV_KIT\.registerHeaderAction\s*\(/.test(src);
  check('扩展组件未调用 registerHeaderAction 污染右上角顶栏', !hasHeaderActionCall,
    hasHeaderActionCall ? '禁止调用 RV_KIT.registerHeaderAction，实验室/互动台入口必须统一使用 RV_KIT.registerTab 从左侧栏进入' : '');
}
const creativeCssBlock = allCss.match(/\/\*\s*── Creative Styles ──\s*\*\/([\s\S]*)$/);
if (creativeCssBlock) {
  const rawHex = (creativeCssBlock[1].replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-f]{3,8}\b/gi) || []);
  check('扩展组件附加 CSS 无硬编码 #hex 颜色', rawHex.length === 0,
    rawHex.length ? '发现硬编码色值: ' + [...new Set(rawHex)].slice(0, 6).join(', ') + '（请统一改用 01-tokens.css 变量）' : '');
}

/* ── 内嵌 QUESTION_BANK 数据完整性检查（路线 A 及复用 QUESTION_BANK 的路线 B 生效） ── */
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

    /* ── 单选题选项分布均衡校验（护栏 #66：防止正确答案扎堆 A） ── */
    const choices = (bank.choice || []).filter(q => Array.isArray(q.options) && q.options.length >= 3);
    if (choices.length >= 8) {
      const cnt = [0, 0, 0, 0];
      let maxRun = 0, run = 0, prev = -1;
      for (const q of choices) {
        const idx = typeof q.answer === 'number' ? q.answer : -1;
        if (idx >= 0 && idx < 4) cnt[idx]++;
        if (idx === prev) run++; else { prev = idx; run = 1; }
        if (run > maxRun) maxRun = run;
      }
      const maxPct = Math.max(...cnt) / choices.length;
      const distText = ['A', 'B', 'C', 'D'].map((L, i) => L + ':' + Math.round(cnt[i] * 100 / choices.length) + '%').join(' ');
      check('单选题答案选项分布均衡（无扎堆 A）', maxPct <= 0.45 && maxRun < 5,
        '当前分布 ' + distText + '，最长连续同项=' + maxRun + '（请运行 balance-options.js 均衡选项）');
    }
  }
}

if (isV3Template) {
  check('存在 formatExplanation 结构化解析排版函数', /function\s+formatExplanation\s*\(/.test(src),
    '缺少 formatExplanation 函数，结构化分段解析将无法渲染胶囊标题与换行');
}

/* ── 输出 ── */
console.log('\n题型判分与扩展组件样式一致性校验 [v3 统一模板' + (usesCreativeKit ? ' + 扩展组件' : '') + ']: ' + path.basename(file) + '\n');
let fail = 0;
for (const r of results) {
  if (!r.ok) fail++;
  console.log((r.ok ? '  ✅ ' : '  💥 ') + r.name + (r.ok ? '' : '　' + r.detail));
}
console.log('\n检查项 ' + results.length + '，失败 ' + fail);
if (fail === 0) {
  console.log('✅ PASS：校验通过');
  process.exit(0);
} else {
  console.log('💥 FAIL：先修上述问题再交付');
  process.exit(2);
}
