// ============================================================
// DOM REFS
// ============================================================
const $ = (sel) => document.querySelector(sel);
const dom = {};
function initDom() {
  dom.sidebar = $('#sidebar');
  dom.sidebarTree = $('#sidebarTree');
  dom.sidebarQuestionTabs = $('#sidebarQuestionTabs');
  dom.sidebarCreativeTabs = $('#sidebarCreativeTabs');
  dom.headerActions = $('.header-actions');
  dom.sidebarOverlay = $('#sidebarOverlay');
  dom.detailOverlay = $('#detailOverlay');
  dom.mainContent = $('#mainContent');
  dom.searchWrap = $('#searchWrap');
  dom.searchTrigger = $('#searchTrigger');
  dom.searchInput = $('#searchInput');
  dom.searchClear = $('#searchClear');
  dom.btnFavorites = $('#btnFavorites');
  dom.btnHamburger = $('#btnHamburger');
  dom.btnQuiz = $('#btnQuiz');
  dom.favCount = $('#favCount');
  dom.appDetail = $('#appDetail');
  dom.detailBody = $('#detailBody');
  dom.detailTitle = $('#detailTitle');
  dom.detailBadge = $('#detailBadge');
  dom.detailStar = $('#detailStar');
  dom.detailClose = $('#detailClose');
  dom.detailBack = $('#detailBack');
  dom.quizModalOverlay = $('#quizModalOverlay');
  dom.quizModalBody = $('#quizModalBody');
  dom.quizModalFooter = $('#quizModalFooter');
  dom.quizModalClose = $('#quizModalClose');
  dom.quizModalTitle = $('#quizModalTitle');
  dom.sidebarModeToggle = $('#sidebarModeToggle');
}

// ============================================================
// DATA ACCESS
// ============================================================
function getCategories() {
  return (typeof KNOWLEDGE_CATEGORIES !== 'undefined' && Array.isArray(KNOWLEDGE_CATEGORIES)) ? KNOWLEDGE_CATEGORIES : [];
}
function getCategoryById(id) {
  return getCategories().find(c => c.id === id);
}
function getAllConceptsFlat() {
  const all = [];
  for (const cat of getCategories()) {
    for (const c of (cat.concepts || [])) {
      all.push({ ...c, chapterId: cat.id, chapterName: cat.name });
    }
  }
  return all;
}
function getConceptById(id) {
  for (const cat of getCategories()) {
    const found = (cat.concepts || []).find(c => c.id === id);
    if (found) return { ...found, chapterId: cat.id, chapterName: cat.name };
  }
  return null;
}
function getQuestionBank() {
  return (typeof QUESTION_BANK !== 'undefined') ? QUESTION_BANK : { choice:[], multi:[], truefalse:[], terminology:[], fill:[], essay:[] };
}

/** 判定题目是否带「真题」标签（兼容 isReal / source:'real' / star / tags:['真题'] / REAL_EXAM_BANK） */
function isRealExamQuestion(q) {
  if (!q) return false;
  if (q._isReal === true || q.isReal === true || q.source === 'real' || q.star === true) return true;
  if (Array.isArray(q.tags)) {
    for (let i = 0; i < q.tags.length; i++) {
      if (String(q.tags[i] || '').indexOf('真题') >= 0) return true;
    }
  }
  return false;
}
function getQuestionTags(q) {
  const out = [];
  const seen = new Set();
  const add = function (t) {
    const s = String(t || '').trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    out.push(s);
  };
  if (isRealExamQuestion(q)) add('真题');
  if (q && Array.isArray(q.tags)) q.tags.forEach(add);
  return out;
}

/** 化学结构式等内联 SVG 选项辅助函数（兼容药物化学等带结构式选项的题库） */
function optionHasSvg(q, j) {
  return /<svg[\s>]/i.test(String(((q && q.options) || [])[j] || ''));
}
function questionHasSvgOptions(q) {
  return ((q && q.options) || []).some(function (_, j) { return optionHasSvg(q, j); });
}
function renderOptionContent(q, j, labels) {
  if (optionHasSvg(q, j)) {
    return '<span class="chem-opt-tag">' + labels[j] + '</span><span class="chem-opt-svg">' + q.options[j] + '</span>';
  }
  return labels[j] + '. ' + (((q && q.options) || [])[j] || '');
}
function answerOptionText(q, j, labels) {
  if (optionHasSvg(q, j)) {
    var name = (q.optionNames && q.optionNames[j]) ? q.optionNames[j] : '结构式';
    return labels[j] + '. ' + name;
  }
  return labels[j] + '. ' + (((q && q.options) || [])[j] || '');
}

/** 将任意题目精准归属到知识点章节 ID（与 KNOWLEDGE_CATEGORIES 100% 一一对应） */
function resolveQuestionChapterId(q) {
  if (!q) return '';
  const cats = getCategories();
  if (!cats.length) return String(q.chapter || '').trim();
  const raw = String(q.chapter || q.categoryId || '').trim();
  if (raw) {
    for (let i = 0; i < cats.length; i++) {
      if (String(cats[i].id) === raw) return String(cats[i].id);
    }
    for (let i = 0; i < cats.length; i++) {
      if (String(cats[i].name || '').trim() === raw) return String(cats[i].id);
    }
    const prefix = raw.split(/\s+/)[0];
    for (let i = 0; i < cats.length; i++) {
      const cn = String(cats[i].name || '').trim();
      if (cn.indexOf(raw) >= 0 || raw.indexOf(cn) >= 0 || (prefix && cn.split(/\s+/)[0] === prefix)) {
        return String(cats[i].id);
      }
    }
  }
  if (q.cardId) {
    const c = getConceptById(q.cardId);
    if (c && c.chapterId) return String(c.chapterId);
  }
  return raw;
}
function getQuestionChapterName(qOrId) {
  const cid = (qOrId && typeof qOrId === 'object') ? resolveQuestionChapterId(qOrId) : String(qOrId || '');
  const cat = getCategoryById(cid);
  return cat ? cat.name : (cid || '未分类章节');
}
function getAllQuestionsFlat() {
  const bank = getQuestionBank();
  const out = [];
  const seen = new Set();
  const pushItem = function (q, t, forceReal) {
    if (!q) return;
    const normT = (t === 'tf' || t === 'truefalse') ? 'truefalse' : (t || 'choice');
    const key = q.id ? ('id:' + q.id) : (normT + ':' + out.length);
    if (seen.has(key)) return;
    seen.add(key);
    const isReal = forceReal || isRealExamQuestion(q);
    out.push(Object.assign({}, q, {
      _type: normT,
      _isReal: isReal,
      _chapterId: resolveQuestionChapterId(q)
    }));
  };
  for (const t of QUESTION_TYPE_ORDER) {
    const list = bank[t] || [];
    for (let i = 0; i < list.length; i++) pushItem(list[i], t, false);
  }
  for (const t of Object.keys(bank)) {
    if (QUESTION_TYPE_ORDER.indexOf(t) >= 0) continue;
    const list = bank[t] || [];
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      const k = (q && (q._type || q.kind)) || t;
      pushItem(q, k, t === 'real');
    }
  }
  if (typeof REAL_EXAM_BANK !== 'undefined' && Array.isArray(REAL_EXAM_BANK)) {
    for (let i = 0; i < REAL_EXAM_BANK.length; i++) {
      const q = REAL_EXAM_BANK[i];
      if (!q) continue;
      const k = q._type || q.kind || 'choice';
      pushItem(q, k, true);
    }
  }
  return out;
}
function findQuestionByIdAny(qid) {
  if (!qid) return null;
  const all = getAllQuestionsFlat();
  for (let i = 0; i < all.length; i++) {
    if (all[i] && String(all[i].id) === String(qid)) return all[i];
  }
  return null;
}
function hasAnyRealQuestions() {
  const all = getAllQuestionsFlat();
  for (let i = 0; i < all.length; i++) {
    if (all[i]._isReal) return true;
  }
  return false;
}

/** 判断题答案归一化
 *  数据层历史写法有 '对'/'错'、'正确'/'错误'、'√'/'×'、'T'/'F'、true/false、1/0 多种，
 *  渲染与判分必须统一走这里，禁止直接拿 '对' 与布尔值比较。 */
function tfAnswerIsTrue(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1;
  var t = String(v == null ? '' : v).trim();
  return /^(对|正确|是|真|√|✓|T|TRUE|YES|Y|1)$/i.test(t);
}
function tfAnswerLabel(v) { return tfAnswerIsTrue(v) ? '✓ 正确' : '✗ 错误'; }

/** 名词解释排版
 *  约定格式：答案：/ 换行正文 / 空行 / 答题要点：/ 分条列出
 *  数据里 fullAnswer 常带「答案：」前缀且要点与正文挤在一行，这里统一重排：
 *  1) 剥离重复的「答案：」前缀，渲染层不再另加前缀（否则出现两个「答案：」）
 *  2) 按「答题要点：」切段
 *  3) 要点按 ①~⑩ 或 (1)(2) 拆成有序列表
 */
function formatTermAnswer(raw) {
  if (!raw) return '<p class="term-empty">暂无答案</p>';
  var t = String(raw).replace(/\r/g, '').trim();
  var guard = 0;
  while (guard++ < 4 && /^\s*答案\s*[：:]\s*/.test(t)) { t = t.replace(/^\s*答案\s*[：:]\s*/, ''); }
  var main = t, points = '';
  var pi = t.indexOf('答题要点');
  if (pi >= 0) {
    main = t.slice(0, pi).trim();
    points = t.slice(pi).replace(/^答题要点\s*[：:]\s*/, '').trim();
  }
  var out = '<div class="term-block"><div class="term-label">答案：</div><div class="term-text">' + main + '</div></div>';
  if (points) {
    var parts = points.split(/\s*(?=[①②③④⑤⑥⑦⑧⑨⑩])/).filter(function (x) { return x.trim(); });
    if (parts.length <= 1) {
      parts = points.split(/\s*(?=[（(]\d+[）).、])/).filter(function (x) { return x.trim(); });
    }
    var listHtml;
    if (parts.length > 1) {
      listHtml = '<ol class="term-points">' + parts.map(function (p) {
        return '<li>' + p.replace(/^[①②③④⑤⑥⑦⑧⑨⑩]\s*/, '').replace(/^[（(]\d+[）).、]\s*/, '').trim() + '</li>';
      }).join('') + '</ol>';
    } else {
      listHtml = '<div class="term-text">' + points + '</div>';
    }
    out += '<div class="term-block term-block-points"><div class="term-label">答题要点：</div>' + listHtml + '</div>';
  }
  return out;
}

/** 结构化题目解析排版（六类题型通用，兼容旧版纯文本与内联公式/SVG）
 *  将【结论依据】【逐项排错】【记忆锚点】【入选理由】【排除陷阱】【正误定位】【易错提醒】
 *  【填空依据】【易混辨析】【拆解理解】【对比辨析】【答题思路】【采分关键词】等渲染为
 *  分色胶囊小标题 + 清晰分行，彻底消除解析糊成一坨字的问题。 */
function formatExplanation(raw) {
  if (!raw) return '';
  var s = String(raw).replace(/\r\n?/g, '\n').trim();
  if (!s) return '';
  /* 保护内联 HTML/MathML/SVG 标签，防止拆行或加粗正则误伤 */
  var prot = [];
  s = s.replace(/<math\b[\s\S]*?<\/math>|<svg\b[\s\S]*?<\/svg>|<[^>]+>/gi, function (m) {
    var k = '\uE000H' + prot.length + '\uE001';
    prot.push(m);
    return k;
  });
  var tagRe = /【(结论依据|逐项排错|记忆锚点|入选理由|排除陷阱|正误定位|易错提醒|填空依据|易混辨析|拆解理解|对比辨析|答题思路|采分关键词|核心依据|排错|辨析|要点)】\s*/g;
  /* 多个标签写在同一行时自动折行 */
  s = s.replace(/([^\n])(【(?:结论依据|逐项排错|记忆锚点|入选理由|排除陷阱|正误定位|易错提醒|填空依据|易混辨析|拆解理解|对比辨析|答题思路|采分关键词|核心依据|排错|辨析|要点)】)/g, '$1\n$2');
  var lines = s.split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
  var restore = function (t) {
    t = t.replace(/\*\*([^*\n]{1,60})\*\*/g, '<strong>$1</strong>');
    return t.replace(/\uE000H(\d+)\uE001/g, function (_, i) { return prot[parseInt(i, 10)] || ''; });
  };
  var badgeKind = function (label) {
    if (/排错|陷阱|易错|辨析/.test(label)) return 'exp-badge-warn';
    if (/锚点|思路|关键词|要点/.test(label)) return 'exp-badge-tip';
    return 'exp-badge-core';
  };
  var out = '<div class="exp-block">';
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    tagRe.lastIndex = 0;
    var m = line.match(/^【(结论依据|逐项排错|记忆锚点|入选理由|排除陷阱|正误定位|易错提醒|填空依据|易混辨析|拆解理解|对比辨析|答题思路|采分关键词|核心依据|排错|辨析|要点)】\s*([\s\S]*)$/);
    if (m) {
      out += '<div class="exp-line"><span class="exp-badge ' + badgeKind(m[1]) + '">' + m[1] + '</span><span class="exp-text">' + restore(m[2]) + '</span></div>';
    } else {
      out += '<div class="exp-line exp-line-plain">' + restore(line) + '</div>';
    }
  }
  out += '</div>';
  return out;
}

function formatMultilineAnswer(raw) {
  if (!raw) return '';
  return String(raw).replace(/\r\n?/g, '\n').trim().replace(/\n/g, '<br>');
}

// ============================================================
// LOCAL STORAGE
// ============================================================
function loadFavorites() {
  try { const raw = localStorage.getItem(STORAGE_FAV); state.favorites = raw ? JSON.parse(raw) : []; } catch (e) { state.favorites = []; }
}
function _rvTouchKeyTs(k, ts) {
  if (!k) return;
  try {
    var map = JSON.parse(localStorage.getItem('rv_key_ts') || '{}') || {};
    map[k] = ts || Date.now();
    localStorage.setItem('rv_key_ts', JSON.stringify(map));
  } catch (e) {}
}
function saveFavorites() {
  try { localStorage.setItem(STORAGE_FAV, JSON.stringify(state.favorites)); } catch (e) {}
  _rvTouchKeyTs(STORAGE_FAV);
  scheduleCloudSyncPush(true);
}
function isFavorite(id) { return state.favorites.includes(id); }
function toggleFavorite(id) {
  const idx = state.favorites.indexOf(id);
  const added = idx < 0;
  if (idx >= 0) { state.favorites.splice(idx, 1); } else { state.favorites.push(id); }
  saveFavorites(); updateFavCount();
  return added;
}
/** Highlight the mid-column card matching detail selection (no full re-render). */
function syncSelectedCard() {
  const id = (state.selectedDetail && state.selectedDetail.type === 'concept')
    ? String(state.selectedDetail.id) : null;
  document.querySelectorAll('.concept-card[data-concept-id]').forEach(function (card) {
    const on = id !== null && String(card.dataset.conceptId) === id;
    const wasOn = card.classList.contains('is-selected');
    if (on && !wasOn) {
      // retrigger top-bar animation by toggling class cleanly
      card.classList.remove('is-selected');
      void card.offsetWidth;
    }
    card.classList.toggle('is-selected', on);
    if (on) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
  });
}
function updateFavCount() { if (dom.favCount) dom.favCount.textContent = state.favorites.length; }

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (p.sidebarMode === 'knowledge' || p.sidebarMode === 'question' || p.sidebarMode === 'creative') state.sidebarMode = p.sidebarMode;
    if (typeof p.activeCreativeTab === 'string') state.activeCreativeTab = p.activeCreativeTab;
    if (typeof p.questionTab === 'string') state.questionTab = p.questionTab;
    if (typeof p.questionSourceFilter === 'string') state.questionSourceFilter = p.questionSourceFilter;
    if (p.activeCategoryId !== undefined) state.activeCategoryId = p.activeCategoryId;
    if (p.activeSubcategoryId !== undefined) state.activeSubcategoryId = p.activeSubcategoryId;
    if (p.activeQuestionChapterId !== undefined) state.activeQuestionChapterId = p.activeQuestionChapterId;
    if (p.masteryFilter !== undefined) state.masteryFilter = p.masteryFilter;
    if (typeof p.showFavoritesOnly === 'boolean') state.showFavoritesOnly = p.showFavoritesOnly;
    state.selectedDetail = p.selectedDetail && typeof p.selectedDetail === 'object' ? p.selectedDetail : null;
    if (Array.isArray(p.expandedCategories)) {
      state.expandedCategories = new Set(p.expandedCategories.filter(Boolean));
    }
    if (Array.isArray(p.expandedQuestionCategories)) {
      state.expandedQuestionCategories = new Set(p.expandedQuestionCategories.filter(Boolean));
    }
    // Do not force-open chapters: collapsed/expanded is exactly what user left
  } catch (e) {}
}
function saveProgress() {
  if (rvApplying) return;
  try {
    localStorage.setItem(STORAGE_PROGRESS, JSON.stringify({
      sidebarMode: state.sidebarMode,
      activeCreativeTab: state.activeCreativeTab,
      questionTab: state.questionTab,
      questionSourceFilter: state.questionSourceFilter,
      activeCategoryId: state.activeCategoryId,
      activeSubcategoryId: state.activeSubcategoryId,
      activeQuestionChapterId: state.activeQuestionChapterId,
      masteryFilter: state.masteryFilter,
      showFavoritesOnly: !!state.showFavoritesOnly,
      selectedDetail: state.selectedDetail,
      expandedCategories: Array.from(state.expandedCategories),
      expandedQuestionCategories: Array.from(state.expandedQuestionCategories),
      updatedAt: Date.now()
    }));
  } catch (e) {}
  _rvTouchKeyTs(STORAGE_PROGRESS);
  scheduleCloudSyncPush(false);
}

/* ================= 习题与知识卡独立阅读位置记忆引擎（按视图键 + 按卡片 ID 隔离持久化） ================= */
var _rvScrollGuardUntil = 0;
var _rvDetailGuardUntil = 0;
if (typeof window !== 'undefined') window.__rvNativePosMem = true;

function _rvPosPathKey() {
  try {
    if (typeof location !== 'undefined' && location.pathname) return location.pathname;
  } catch (e) {}
  return getDoneStorageKey();
}
function _rvMainScrollStoreKey() { return 'rvpos:' + _rvPosPathKey(); }
function _rvDetailScrollStoreKey() { return 'rvposd:' + _rvPosPathKey(); }

function _rvReadPosDict(storageKey, field) {
  var out = { v: 2, t: 0 };
  out[field] = {};
  try {
    var raw = localStorage.getItem(storageKey);
    if (!raw) return out;
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return out;
    if (parsed[field] && typeof parsed[field] === 'object') {
      out.t = Number(parsed.t || 0) || 0;
      out[field] = Object.assign({}, parsed[field]);
      return out;
    }
    /* 兼容迁移 v1 单槽位旧格式 */
    if (field === 'views' && parsed.vk && (Number(parsed.m || 0) > 0 || Number(parsed.w || 0) > 0)) {
      out.t = Number(parsed.t || Date.now());
      out.views[String(parsed.vk)] = {
        m: Math.max(0, Math.round(Number(parsed.m || 0))),
        w: Math.max(0, Math.round(Number(parsed.w || 0))),
        t: out.t
      };
    } else if (field === 'cards' && parsed.id && Number(parsed.top || 0) > 0) {
      out.t = Number(parsed.t || Date.now());
      out.cards[String(parsed.id)] = {
        top: Math.max(0, Math.round(Number(parsed.top || 0))),
        t: out.t
      };
    }
  } catch (e) {}
  return out;
}
function _rvWritePosDict(storageKey, field, dict, maxItems) {
  try {
    var map = dict[field] || {};
    var keys = Object.keys(map);
    if (keys.length > maxItems) {
      keys.sort(function (a, b) { return ((map[b] && map[b].t) || 0) - ((map[a] && map[a].t) || 0); });
      var trimmed = {};
      for (var i = 0; i < maxItems; i++) trimmed[keys[i]] = map[keys[i]];
      dict[field] = trimmed;
    }
    dict.v = 2;
    dict.t = Date.now();
    localStorage.setItem(storageKey, JSON.stringify(dict));
    _rvTouchKeyTs(storageKey, dict.t);
  } catch (e) {}
}
function getSavedMainScroll(viewKey) {
  if (!viewKey) return null;
  var dict = _rvReadPosDict(_rvMainScrollStoreKey(), 'views');
  var item = dict.views[String(viewKey)];
  if (!item || typeof item !== 'object') return null;
  return {
    m: Math.max(0, Math.round(Number(item.m || 0))),
    w: Math.max(0, Math.round(Number(item.w || 0))),
    anchor: item.anchor,
    n: Math.max(0, Math.round(Number(item.n || 0))),
    t: Number(item.t || 0) || 0
  };
}
function saveMainScrollForView(viewKey, opts) {
  opts = opts || {};
  if (rvApplying || rvPending) return;
  if (!opts.force && Date.now() < _rvScrollGuardUntil) return;
  if (!viewKey) return;
  var mainEl = dom.mainContent || (typeof document !== 'undefined' ? document.querySelector('.app-main') : null);
  var m = mainEl ? Math.max(0, Math.round(mainEl.scrollTop || 0)) : 0;
  var w = (typeof window !== 'undefined') ? Math.max(0, Math.round(window.pageYOffset || (document.documentElement && document.documentElement.scrollTop) || 0)) : 0;
  var n = 0;
  if (String(viewKey).indexOf('q:') === 0 && typeof _qLazyState !== 'undefined' && _qLazyState && _qLazyState.rendered) {
    n = _qLazyState.rendered;
  }
  var dict = _rvReadPosDict(_rvMainScrollStoreKey(), 'views');
  var prev = dict.views[String(viewKey)];
  if (!opts.anchorCard && prev && prev.m === m && prev.w === w && (!n || prev.n === n)) return;
  var entry = { m: m, w: w, t: Date.now() };
  entry.anchor=rvAnchor(mainEl,opts.anchorCard);
  if (n > 0) entry.n = n;
  dict.views[String(viewKey)] = entry;
  _rvWritePosDict(_rvMainScrollStoreKey(), 'views', dict, 80);
  if (!opts.silentSync) scheduleCloudSyncPush(false);
}
function getSavedDetailScroll(detailKey) {
  if (!detailKey) return 0;
  var dict = _rvReadPosDict(_rvDetailScrollStoreKey(), 'cards');
  var item = dict.cards[String(detailKey)];
  if(item && Number.isFinite(item.ratio) && dom.detailBody)
    return Math.round(item.ratio*Math.max(0,dom.detailBody.scrollHeight-dom.detailBody.clientHeight));
  return item ? Number(item.top)||0 : 0;
}
function saveDetailScrollForKey(detailKey, opts) {
  opts = opts || {};
  if (rvApplying) return;
  if (!opts.force && Date.now() < _rvDetailGuardUntil) return;
  if (!detailKey) return;
  var bodyEl = dom.detailBody || (typeof document !== 'undefined' ? document.getElementById('detailBody') : null);
  if (!bodyEl) return;
  var top = Math.max(0, Math.round(bodyEl.scrollTop || 0));
  var dict = _rvReadPosDict(_rvDetailScrollStoreKey(), 'cards');
  var prev = dict.cards[String(detailKey)];
  if (prev && prev.top === top) return;
  const extent=bodyEl.scrollHeight-bodyEl.clientHeight;
  dict.cards[String(detailKey)] = { top: top, ratio:extent>0?top/extent:0, t: Date.now() };
  _rvWritePosDict(_rvDetailScrollStoreKey(), 'cards', dict, 120);
  if (!opts.silentSync) scheduleCloudSyncPush(false);
}
function markMainScrollProgrammatic(ms) {
  _rvScrollGuardUntil = Math.max(_rvScrollGuardUntil, Date.now() + (ms || 180));
}
function markDetailScrollProgrammatic(ms) {
  _rvDetailGuardUntil = Math.max(_rvDetailGuardUntil, Date.now() + (ms || 180));
}
function bindNativeScrollMemory() {
  if (typeof document === 'undefined' || bindNativeScrollMemory._bound) return;
  bindNativeScrollMemory._bound = true;
  var mainTimer = null, detailTimer = null;
  document.addEventListener('scroll', function (e) {
    var tgt = e.target;
    if (tgt && tgt.id === 'detailBody') {
      if (Date.now() < _rvDetailGuardUntil) return;
      clearTimeout(detailTimer);
      detailTimer = setTimeout(function () {
        detailTimer=null;
        if (state.selectedDetail && state.selectedDetail.id) {
          var dk = String(state.selectedDetail.type || 'concept') + ':' + String(state.selectedDetail.id);
          saveDetailScrollForKey(dk);
        }
      }, 180);
    } else if (tgt === dom.mainContent || tgt === document || tgt === document.documentElement || tgt === document.body || (tgt && tgt.classList && tgt.classList.contains('app-main'))) {
      if (Date.now() < _rvScrollGuardUntil) return;
      clearTimeout(mainTimer);
      mainTimer = setTimeout(function () {
        mainTimer=null;
        if (typeof getCurrentMainViewKey === 'function') {
          saveMainScrollForView(getCurrentMainViewKey());
        }
      }, 180);
    }
  }, { capture: true, passive: true });
  var flushAllPos = function () {
    const pendingMain = !!mainTimer, pendingDetail = !!detailTimer;
    if (!pendingMain && !pendingDetail) return;
    clearTimeout(mainTimer);
    clearTimeout(detailTimer);
    mainTimer = detailTimer = null;
    if (pendingMain && typeof getCurrentMainViewKey === 'function') {
      saveMainScrollForView(getCurrentMainViewKey(), { force: true, silentSync: true });
    }
    if (pendingDetail && state.selectedDetail && state.selectedDetail.id) {
      var dk = String(state.selectedDetail.type || 'concept') + ':' + String(state.selectedDetail.id);
      saveDetailScrollForKey(dk, { force: true, silentSync: true });
    }
  };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushAllPos();
  });
  window.addEventListener('pagehide', flushAllPos);
  window.addEventListener('beforeunload', flushAllPos);
}

function syncModeToggleUI() {
  document.querySelectorAll('.sidebar-mode-btn').forEach(function (b) {
    b.classList.toggle('active', b.dataset.mode === state.sidebarMode);
  });
}
function resumeStudyFocus() {
  if (typeof getCurrentMainViewKey === 'function') {
    var saved = getSavedMainScroll(getCurrentMainViewKey());
    if (saved && (saved.m > 0 || saved.w > 0)) return;
  }
  requestAnimationFrame(function () {
    const card = document.querySelector('.concept-card.is-selected');
    if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

/** Sync all stars for a concept (mid + detail) without full re-render; play pop animation. */
function syncFavoriteStars(conceptId, animate) {
  const on = isFavorite('concept_' + conceptId);
  const nodes = document.querySelectorAll('[data-star-concept="' + conceptId + '"]');
  nodes.forEach(function (btn) {
    btn.classList.toggle('favorited', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? '取消收藏' : '收藏';
    if (!animate) return;
    btn.classList.remove('star-pop', 'star-unpop');
    void btn.offsetWidth;
    btn.classList.add(on ? 'star-pop' : 'star-unpop');
  });
}
/** Unified favorite toggle for mid-column cards and detail panel. */
function handleFavoriteConcept(conceptId) {
  if (!conceptId) return;
  const favId = 'concept_' + conceptId;
  const wasFav = isFavorite(favId);
  toggleFavorite(favId);
  const nowFav = isFavorite(favId);
  // Only re-render main when favorites filter needs the card removed; avoid flash otherwise.
  if (state.showFavoritesOnly && wasFav && !nowFav) {
    renderMain();
  }
  syncFavoriteStars(conceptId, true);
}

// Wrong book
/* 题型渲染/收集的权威顺序：侧栏、错题本、刷题队列共用同一顺序，
   任何新题型只需在这里追加一项，错题本不会再漏题型。 */
const QUESTION_TYPE_ORDER = ['choice', 'multi', 'truefalse', 'terminology', 'fill', 'essay'];
const QUESTION_TYPE_LABEL = { choice: '选择题', multi: '多选题', truefalse: '判断题', terminology: '名词解释', fill: '填空题', essay: '简答题' };

/** 题库里全部题目 id 集合（含真题，用于清洗失效错题） */
function getQuestionIdSet() {
  const set = new Set();
  for (const q of getAllQuestionsFlat()) {
    if (q && q.id) set.add(q.id);
  }
  return set;
}

/** 错题本 -> 题目对象数组（覆盖全部题型与真题） */
function getWrongBookQuestions() {
  const wb = Array.isArray(state.wrongBook) ? state.wrongBook : [];
  if (!wb.length) return [];
  const wbSet = new Set(wb);
  return getAllQuestionsFlat().filter(function (q) { return q && q.id && wbSet.has(q.id); });
}

function loadWrongBook() {
  try { const raw = localStorage.getItem(STORAGE_WRONG); state.wrongBook = raw ? JSON.parse(raw) : []; } catch (e) { state.wrongBook = []; }
  if (!Array.isArray(state.wrongBook)) state.wrongBook = [];
  /* 题库重建后旧 id 会失效，徽章数字会虚高：加载时按题库清洗一次 */
  const valid = getQuestionIdSet();
  if (valid.size) {
    const pruned = state.wrongBook.filter(function (id) { return valid.has(id); });
    if (pruned.length !== state.wrongBook.length) {
      state.wrongPrunedCount = state.wrongBook.length - pruned.length;
      state.wrongBook = pruned;
      saveWrongBook();
    }
  }
}
function saveWrongBook() {
  try { localStorage.setItem(STORAGE_WRONG, JSON.stringify(state.wrongBook)); } catch (e) {}
  _rvTouchKeyTs(STORAGE_WRONG);
  scheduleCloudSyncPush(true);
}
function getDoneStorageKey() {
  if (typeof STORAGE_DONE === 'string' && STORAGE_DONE) return STORAGE_DONE;
  return String(STORAGE_PROGRESS || 'review_progress').replace(/_progress$/, '_done');
}
function loadDoneQuestions() {
  try {
    const raw = localStorage.getItem(getDoneStorageKey());
    state.doneQuestions = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(state.doneQuestions)) state.doneQuestions = [];
  } catch (e) { state.doneQuestions = []; }
}
function saveDoneQuestions() {
  var dk = getDoneStorageKey();
  try { localStorage.setItem(dk, JSON.stringify(state.doneQuestions)); } catch (e) {}
  _rvTouchKeyTs(dk);
  scheduleCloudSyncPush(true);
}
function syncQuestionDoneUI(qid) {
  if (typeof document === 'undefined' || !qid) return;
  try {
    var on = isQuestionDone(qid);
    document.querySelectorAll('.question-item[data-qid], .terminology-item[data-qid]').forEach(function (card) {
      if (String(card.getAttribute('data-qid')) === String(qid)) {
        card.classList.toggle('is-done', on);
      }
    });
  } catch (e) {}
}
function markQuestionDone(qid) {
  if (!qid) return;
  if (!Array.isArray(state.doneQuestions)) state.doneQuestions = [];
  if (state.doneQuestions.indexOf(qid) < 0) {
    state.doneQuestions.push(qid);
    saveDoneQuestions();
  }
  syncQuestionDoneUI(qid);
}
function isQuestionDone(qid) {
  return Array.isArray(state.doneQuestions) && state.doneQuestions.indexOf(qid) >= 0;
}
function handleFavoriteQuestion(qid, btnEl) {
  if (!qid) return;
  toggleFavorite('q_' + qid);
  const on = isFavorite('q_' + qid);
  document.querySelectorAll('[data-star-question="' + qid + '"]').forEach(function (btn) {
    btn.classList.toggle('favorited', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? '取消收藏本题' : '收藏本题';
  });
}

/* ================= 学科页全自动即时双向云同步引擎（600ms 防抖 + 3s maxWait + keepalive/beacon 必达 + SSE 毫秒推送） ================= */
var _rvSyncPushTimer = null;
var _rvSyncFirstDirtyAt = 0;
var _rvSyncDirty = false;
var _rvSyncLastHash = '';
var _rvSyncES = null;
var _rvSyncClientId = 'sub_' + Math.random().toString(36).slice(2, 10);

function _rvIsSyncKey(k) {
  if (!k) return false;
  return /_(favorites|wrongbook|progress|done)$/.test(k)
    || k === 'rv_key_ts'
    || k === 'rv-last-page'
    || k === 'rv-last-page-ts'
    || k.indexOf('rvpos:') === 0
    || k.indexOf('rvposd:') === 0;
}
function _rvGetSyncApi() {
  if (typeof window.__RV_SYNC_API__ === 'string') return window.__RV_SYNC_API__;
  return (typeof location === 'undefined' || location.protocol === 'file:') ? '' : '/api/sync';
}
function _rvGetSyncCode() {
  try {
    if (localStorage.getItem('rv_sync_auto') === '0') return '';
    return (localStorage.getItem('rv_sync_code') || '').trim();
  } catch (e) { return ''; }
}
function _rvFnv1a(str) {
  var h = 0x811c9dc5;
  for (var i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}
function _rvCollectSyncBundle() {
  var data = {};
  try {
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (_rvIsSyncKey(k)) keys.push(k);
    }
    keys.sort();
    for (var j = 0; j < keys.length; j++) {
      var key = keys[j];
      var raw = localStorage.getItem(key);
      if (raw == null || raw === '') continue;
      try { data[key] = JSON.parse(raw); } catch (e) { data[key] = raw; }
    }
  } catch (e) {}
  return { v: 1, data: data };
}
function _rvGzipBytes(str) {
  if (typeof CompressionStream === 'function' && typeof TextEncoder === 'function') {
    try {
      var cs = new CompressionStream('gzip');
      var w = cs.writable.getWriter();
      w.write(new TextEncoder().encode(str));
      w.close();
      return new Response(cs.readable).arrayBuffer().then(function (b) { return { body: b, gzip: true }; });
    } catch (e) {}
  }
  return Promise.resolve({ body: str, gzip: false });
}
function _rvFlushCloudSyncNow(useBeacon) {
  var api = _rvGetSyncApi();
  var code = _rvGetSyncCode();
  if (!api || !code) return;
  clearTimeout(_rvSyncPushTimer);
  _rvSyncPushTimer = null;
  _rvSyncFirstDirtyAt = 0;

  var bundle = _rvCollectSyncBundle();
  var dataFingerprint = _rvFnv1a(JSON.stringify(bundle.data));
  if (!_rvSyncDirty && dataFingerprint === _rvSyncLastHash) return;
  _rvSyncDirty = false;
  var jsonStr = JSON.stringify(bundle);

  if (useBeacon) {
    /* 离开/隐藏页面兜底：优先 fetch(keepalive) 其次 sendBeacon，保证最后一步操作不丢失 */
    var url = api + '/push?code=' + encodeURIComponent(code) + '&client=' + encodeURIComponent(_rvSyncClientId);
    try {
      if (typeof fetch === 'function' && jsonStr.length < 60000) {
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sync-Code': code, 'X-Sync-Client': _rvSyncClientId },
          body: jsonStr,
          keepalive: true,
          cache: 'no-store'
        }).catch(function () {});
        _rvSyncLastHash = dataFingerprint;
        return;
      }
    } catch (e) {}
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([jsonStr], { type: 'application/json' }));
        _rvSyncLastHash = dataFingerprint;
      }
    } catch (e) {}
    return;
  }

  if (!window.fetch) return;
  _rvGzipBytes(jsonStr).then(function (enc) {
    var h = { 'Content-Type': 'application/json', 'X-Sync-Code': code, 'X-Sync-Client': _rvSyncClientId };
    if (enc.gzip) h['Content-Encoding'] = 'gzip';
    return fetch(api + '/push', { method: 'POST', headers: h, body: enc.body, cache: 'no-store', keepalive: true });
  }).then(function (r) { return r && r.ok ? r.json() : null; }).then(function (d) {
    if (d && d.etag) {
      _rvSyncLastHash = dataFingerprint;
      if (d.merged) {
        /* 服务端合并了另一台设备的较新数据：先不把本地 ETag 置成合并后的 ETag，立刻拉回权威合并快照 */
        pullCloudSyncSilent(true);
        return;
      }
      try {
        localStorage.setItem('rv_sync_etag', d.etag);
        localStorage.setItem('rv_sync_meta', JSON.stringify({ rev: d.rev, etag: d.etag, updatedAt: d.updatedAt, gzipBytes: d.gzipBytes, rawBytes: d.rawBytes }));
      } catch (e) {}
    }
  }).catch(function () { _rvSyncDirty = true; });
}
function scheduleCloudSyncPush(urgent) {
  var api = _rvGetSyncApi();
  var code = _rvGetSyncCode();
  if (!api || !code) return;
  _rvSyncDirty = true;
  var now = Date.now();
  if (!_rvSyncFirstDirtyAt) _rvSyncFirstDirtyAt = now;
  clearTimeout(_rvSyncPushTimer);
  /* 显式操作（增删错题/收藏/做题）180ms 极速上云；普通进度/滚动 600ms 防抖 + 3000ms 最大等待 */
  var baseDelay = urgent ? 180 : 600;
  var elapsed = now - _rvSyncFirstDirtyAt;
  var delay = elapsed >= 3000 ? 0 : Math.min(baseDelay, 3000 - elapsed);
  _rvSyncPushTimer = setTimeout(function () { _rvFlushCloudSyncNow(false); }, delay);
}
function _rvApplyCloudBundle(bundle, meta) {
  if (!bundle || !bundle.data) return;
  var remote = bundle.data;
  var remoteKeyTs = (remote.rv_key_ts && typeof remote.rv_key_ts === 'object') ? remote.rv_key_ts : {};
  var localKeyTs = {};
  try { localKeyTs = JSON.parse(localStorage.getItem('rv_key_ts') || '{}') || {}; } catch (e) {}
  var mergedKeyTs = Object.assign({}, localKeyTs);
  var bundleTs = (meta && typeof meta.updatedAt === 'number' && meta.updatedAt > 0) ? meta.updatedAt : (bundle.ts || Date.now());
  var remoteLastTs = Number(remote['rv-last-page-ts'] || remoteKeyTs['rv-last-page'] || 0) || bundleTs;
  var localLastTs = Number(localStorage.getItem('rv-last-page-ts') || localKeyTs['rv-last-page'] || 0) || 0;

  Object.keys(remote).forEach(function (k) {
    if (!_rvIsSyncKey(k)) return;
    if (k === 'rv-last-page' || k === 'rv-last-page-ts' || k === 'rv_key_ts') return;
    var rv = remote[k];
    var lraw = null;
    try { lraw = localStorage.getItem(k); } catch (e) {}
    var lv = null;
    if (lraw != null) { try { lv = JSON.parse(lraw); } catch (e) { lv = lraw; } }

    if (/_(favorites|wrongbook|done)$/.test(k) && Array.isArray(rv)) {
      /* 键级 LWW：云端该键更新时间 >= 本地更新时间时精确镜像（支持新增、移除单题、清空错题本与取消收藏！） */
      var rkt = Number(remoteKeyTs[k] || 0) || bundleTs;
      var lkt = Number(localKeyTs[k] || 0) || 0;
      if (lraw == null || rkt >= lkt) {
        try { localStorage.setItem(k, JSON.stringify(rv)); } catch (e) {}
        mergedKeyTs[k] = Math.max(rkt, lkt);
      }
    } else if (/_progress$/.test(k) && rv && typeof rv === 'object') {
      var lt = (lv && typeof lv === 'object' && typeof lv.updatedAt === 'number') ? lv.updatedAt : (Number(localKeyTs[k] || 0) || 0);
      var rt = (typeof rv.updatedAt === 'number') ? rv.updatedAt : (Number(remoteKeyTs[k] || 0) || bundleTs);
      if (rt >= lt) {
        try { localStorage.setItem(k, JSON.stringify(rv)); } catch (e) {}
        mergedKeyTs[k] = Math.max(rt, lt);
      }
    } else if ((k.indexOf('rvpos:') === 0 || k.indexOf('rvposd:') === 0) && rv && typeof rv === 'object') {
      var field = k.indexOf('rvposd:') === 0 ? 'cards' : 'views';
      var maxKeep = field === 'cards' ? 120 : 80;
      var normMap = function (obj, fallbackTs) {
        var m = {};
        if (!obj || typeof obj !== 'object') return m;
        if (obj[field] && typeof obj[field] === 'object') {
          Object.keys(obj[field]).forEach(function (subk) {
            var it = obj[field][subk];
            if (it && typeof it === 'object') m[subk] = it;
          });
        } else if (field === 'views' && obj.vk) {
          m[String(obj.vk)] = { m: Number(obj.m || 0) || 0, w: Number(obj.w || 0) || 0, t: Number(obj.t || fallbackTs) || fallbackTs };
        } else if (field === 'cards' && obj.id) {
          m[String(obj.id)] = { top: Number(obj.top || 0) || 0, t: Number(obj.t || fallbackTs) || fallbackTs };
        }
        return m;
      };
      var lm = normMap(lv, 0);
      var rm = normMap(rv, bundleTs);
      var merged = Object.assign({}, lm);
      Object.keys(rm).forEach(function (subk) {
        var rIt = rm[subk], lIt = merged[subk];
        var rt2 = (rIt && typeof rIt.t === 'number') ? rIt.t : bundleTs;
        var lt2 = (lIt && typeof lIt.t === 'number') ? lIt.t : 0;
        if (!lIt || rt2 >= lt2) merged[subk] = rIt;
      });
      var mkeys = Object.keys(merged);
      if (mkeys.length > maxKeep) {
        mkeys.sort(function (a, b) { return ((merged[b] && merged[b].t) || 0) - ((merged[a] && merged[a].t) || 0); });
        var cut = {};
        for (var mi = 0; mi < maxKeep; mi++) cut[mkeys[mi]] = merged[mkeys[mi]];
        merged = cut;
      }
      var outObj = { v: 2, t: Math.max(Number((lv && lv.t) || 0), Number((rv && rv.t) || 0), bundleTs) };
      outObj[field] = merged;
      try { localStorage.setItem(k, JSON.stringify(outObj)); } catch (e) {}
    }
  });
  if (remote['rv-last-page'] && remoteLastTs >= localLastTs) {
    try {
      localStorage.setItem('rv-last-page', String(remote['rv-last-page']));
      if (remoteLastTs > 0) localStorage.setItem('rv-last-page-ts', String(remoteLastTs));
      mergedKeyTs['rv-last-page'] = remoteLastTs;
    } catch (e) {}
  }
  try {
    localStorage.setItem('rv_key_ts', JSON.stringify(mergedKeyTs));
    if (meta && meta.etag) localStorage.setItem('rv_sync_etag', meta.etag);
    if (meta) localStorage.setItem('rv_sync_meta', JSON.stringify(meta));
  } catch (e) {}
  _rvSyncLastHash = _rvFnv1a(JSON.stringify(_rvCollectSyncBundle().data));
  var prevWrongJson = JSON.stringify(state.wrongBook || []);
  var prevFavJson = JSON.stringify(state.favorites || []);
  var prevDoneJson = JSON.stringify(state.doneQuestions || []);
  loadFavorites();
  loadWrongBook();
  loadDoneQuestions();
  var wrongChanged = JSON.stringify(state.wrongBook || []) !== prevWrongJson;
  var favChanged = JSON.stringify(state.favorites || []) !== prevFavJson;
  var doneChanged = JSON.stringify(state.doneQuestions || []) !== prevDoneJson;
  updateFavCount();
  /* 仅原地更新有变化的最小控件状态，绝不重建侧栏/重播任何动画 */
  if (wrongChanged) updateWrongBookBadgeInPlace();
  if (wrongChanged && state.sidebarMode === 'question' && state.questionTab === 'wrongbook') {
    if (typeof renderMain === 'function') renderMain();
  } else if (favChanged && state.showFavoritesOnly) {
    if (typeof renderMain === 'function') renderMain();
  } else if (favChanged || doneChanged) {
    try {
      if (favChanged) {
        document.querySelectorAll('[data-star-question]').forEach(function (btn) {
          var on = isFavorite('q_' + btn.getAttribute('data-star-question'));
          btn.classList.toggle('favorited', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        document.querySelectorAll('[data-star-concept]').forEach(function (btn) {
          var on = isFavorite('concept_' + btn.getAttribute('data-star-concept'));
          btn.classList.toggle('favorited', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      if (doneChanged) {
        document.querySelectorAll('.question-item[data-qid], .terminology-item[data-qid]').forEach(function (card) {
          var qid = card.getAttribute('data-qid');
          card.classList.toggle('is-done', isQuestionDone(qid));
        });
      }
    } catch (e) {}
  }
  if (state.selectedDetail && state.selectedDetail.type === 'concept' && typeof syncFavoriteStars === 'function') {
    syncFavoriteStars(state.selectedDetail.id, false);
  }
}
function pullCloudSyncSilent(forceFull) {
  const input = rvInput;
  var api = _rvGetSyncApi();
  var code = _rvGetSyncCode();
  if (!api || !code || !window.fetch) return Promise.resolve(false);
  var prevEtag = '';
  if (!forceFull) {
    try { prevEtag = localStorage.getItem('rv_sync_etag') || ''; } catch (e) {}
  }
  var headers = { 'X-Sync-Code': code };
  if (prevEtag) headers['If-None-Match'] = '"' + prevEtag + '"';
  return fetch(api + '/pull', { method: 'GET', headers: headers, cache: 'no-store' }).then(function (r) {
    if (r.status === 304 || !r.ok) return null;
    var etag = (r.headers.get('ETag') || '').replace(/"/g, '');
    var meta = {
      rev: parseInt(r.headers.get('X-Sync-Rev') || '0', 10) || 0,
      etag: etag,
      updatedAt: parseInt(r.headers.get('X-Sync-Updated') || '0', 10) || Date.now(),
      gzipBytes: parseInt(r.headers.get('X-Sync-Gzip-Bytes') || '0', 10) || 0,
      rawBytes: parseInt(r.headers.get('X-Sync-Raw-Bytes') || '0', 10) || 0
    };
    return r.json().then(function (bundle) { return { bundle: bundle, meta: meta }; });
  }).then(function (res) {
    if (!res || !res.bundle) return false;
    const before = rvSnapshot();
    _rvApplyCloudBundle(res.bundle, res.meta);
    rvResumeRemote(before,input);
    return true;
  }).catch(function () { return false; });
}
function _rvDisconnectSyncEvents() {
  if (_rvSyncES) {
    try { _rvSyncES.close(); } catch (e) {}
    _rvSyncES = null;
  }
}
function _rvConnectSyncEvents() {
  _rvDisconnectSyncEvents();
  var api = _rvGetSyncApi();
  var code = _rvGetSyncCode();
  if (!api || !code || typeof EventSource !== 'function' || document.visibilityState === 'hidden') return;
  try {
    var url = api + '/events?code=' + encodeURIComponent(code) + '&client=' + encodeURIComponent(_rvSyncClientId);
    _rvSyncES = new EventSource(url);
    _rvSyncES.addEventListener('ready', function (ev) {
      try {
        var info = JSON.parse(ev.data || '{}');
        var curEtag = '';
        try { curEtag = localStorage.getItem('rv_sync_etag') || ''; } catch (e) {}
        if (info.etag && info.etag !== curEtag) pullCloudSyncSilent();
      } catch (e) {}
    });
    _rvSyncES.addEventListener('update', function (ev) {
      try {
        var info = JSON.parse(ev.data || '{}');
        if (info.clientId && info.clientId === _rvSyncClientId) return;
        var curEtag = '';
        try { curEtag = localStorage.getItem('rv_sync_etag') || ''; } catch (e) {}
        if (info.etag && info.etag === curEtag) return;
        pullCloudSyncSilent();
      } catch (e) {}
    });
  } catch (e) {}
}
function autoCloudSyncPullOnBoot() {
  /* 记录当前学科页为「上次复习」并同步时间戳 */
  try {
    var p = (typeof location !== 'undefined' && location.pathname) ? location.pathname : '';
    if (p && p.indexOf('/data/') >= 0) {
      var nowTs = Date.now();
      localStorage.setItem('rv-last-page', p);
      localStorage.setItem('rv-last-page-ts', String(nowTs));
      _rvTouchKeyTs('rv-last-page', nowTs);
    }
  } catch (e) {}

  if (!autoCloudSyncPullOnBoot._hooksBound) {
    autoCloudSyncPullOnBoot._hooksBound = true;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        _rvFlushCloudSyncNow(true);
        _rvDisconnectSyncEvents();
      } else {
        _rvConnectSyncEvents();
        pullCloudSyncSilent();
      }
    });
    window.addEventListener('pagehide', function () {
      _rvFlushCloudSyncNow(true);
      _rvDisconnectSyncEvents();
    });
    /* 滚动停顿后同步阅读位置到云端（由原生 bindNativeScrollMemory 负责写入，这里仅兜底保活） */
    var _scrollSyncTimer = null;
    document.addEventListener('scroll', function () {
      if (rvPending || Date.now() < _rvScrollGuardUntil || Date.now() < _rvDetailGuardUntil) return;
      clearTimeout(_scrollSyncTimer);
      _scrollSyncTimer = setTimeout(function () {
        scheduleCloudSyncPush(false);
      }, 1500);
    }, { capture: true, passive: true });
  }

  pullCloudSyncSilent().then(function () {
    /* 若本次刚打开了学科页，把最新的 rv-last-page 与合并后的记录自动推给云端 */
    scheduleCloudSyncPush();
    _rvConnectSyncEvents();
  });
}
function updateWrongBookBadgeInPlace() {
  try {
    var cnt = (state.wrongBook || []).length;
    var el = document.querySelector('.sidebar-wrongbook .qtab-count');
    if (el) {
      el.textContent = String(cnt);
      el.classList.toggle('has-wrong', cnt > 0);
    }
  } catch (e) {}
}
function addToWrongBook(qid) {
  if (!qid) return;
  if (!state.wrongBook.includes(qid)) {
    state.wrongBook.push(qid);
    saveWrongBook();
    /* 仅原地更新侧栏错题数字，绝不重建整个侧栏或触发任何重播动画 */
    updateWrongBookBadgeInPlace();
  }
}
function removeFromWrongBook(qid) {
  state.wrongBook = state.wrongBook.filter(id => id !== qid);
  saveWrongBook();
  updateWrongBookBadgeInPlace();
}
function clearWrongBook() {
  state.wrongBook = [];
  saveWrongBook();
  updateWrongBookBadgeInPlace();
  if (typeof renderMain === 'function') renderMain();
}
