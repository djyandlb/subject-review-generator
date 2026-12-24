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
function saveFavorites() {
  try { localStorage.setItem(STORAGE_FAV, JSON.stringify(state.favorites)); } catch (e) {}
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
    if (p.activeCategoryId !== undefined) state.activeCategoryId = p.activeCategoryId;
    if (p.activeSubcategoryId !== undefined) state.activeSubcategoryId = p.activeSubcategoryId;
    if (p.masteryFilter !== undefined) state.masteryFilter = p.masteryFilter;
    if (p.selectedDetail && typeof p.selectedDetail === 'object') state.selectedDetail = p.selectedDetail;
    if (Array.isArray(p.expandedCategories)) {
      state.expandedCategories = new Set(p.expandedCategories.filter(Boolean));
    }
    // Do not force-open chapters: collapsed/expanded is exactly what user left
  } catch (e) {}
}
function saveProgress() {
  try {
    localStorage.setItem(STORAGE_PROGRESS, JSON.stringify({
      sidebarMode: state.sidebarMode,
      activeCreativeTab: state.activeCreativeTab,
      questionTab: state.questionTab,
      activeCategoryId: state.activeCategoryId,
      activeSubcategoryId: state.activeSubcategoryId,
      masteryFilter: state.masteryFilter,
      selectedDetail: state.selectedDetail,
      expandedCategories: Array.from(state.expandedCategories),
      updatedAt: Date.now()
    }));
  } catch (e) {}
}
function syncModeToggleUI() {
  document.querySelectorAll('.sidebar-mode-btn').forEach(function (b) {
    b.classList.toggle('active', b.dataset.mode === state.sidebarMode);
  });
}
function resumeStudyFocus() {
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

/** 题库里全部题目 id 集合（用于清洗失效错题） */
function getQuestionIdSet() {
  const bank = getQuestionBank();
  const set = new Set();
  for (const t of QUESTION_TYPE_ORDER) {
    for (const q of (bank[t] || [])) { if (q && q.id) set.add(q.id); }
  }
  for (const t of Object.keys(bank)) {
    if (QUESTION_TYPE_ORDER.indexOf(t) >= 0) continue;
    for (const q of (bank[t] || [])) { if (q && q.id) set.add(q.id); }
  }
  return set;
}

/** 错题本 -> 题目对象数组（覆盖全部题型，按 QUESTION_TYPE_ORDER 排序） */
function getWrongBookQuestions() {
  const bank = getQuestionBank();
  const wb = Array.isArray(state.wrongBook) ? state.wrongBook : [];
  const seen = new Set();
  const out = [];
  const collect = function (t) {
    for (const q of (bank[t] || [])) {
      if (!q || !q.id) continue;
      if (wb.indexOf(q.id) < 0 || seen.has(q.id)) continue;
      seen.add(q.id);
      out.push(Object.assign({}, q, { _type: t }));
    }
  };
  for (const t of QUESTION_TYPE_ORDER) collect(t);
  for (const t of Object.keys(bank)) { if (QUESTION_TYPE_ORDER.indexOf(t) < 0) collect(t); }
  return out;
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
}
function addToWrongBook(qid) {
  if (!qid) return;
  if (!state.wrongBook.includes(qid)) {
    state.wrongBook.push(qid);
    saveWrongBook();
    /* 立刻刷新侧栏徽章，避免答题后数字不动 */
    if (typeof renderSidebar === 'function') { try { renderSidebar(); } catch (e) {} }
  }
}
function removeFromWrongBook(qid) {
  state.wrongBook = state.wrongBook.filter(id => id !== qid);
  saveWrongBook();
}
function clearWrongBook() {
  state.wrongBook = [];
  saveWrongBook();
  renderAll();
}
