// ============================================================
// SEARCH
// ============================================================
function syncSearchCollapsedWidth() {
  if (!dom.searchWrap || !dom.searchTrigger) return;
  const w = Math.max(70, Math.ceil(dom.searchTrigger.getBoundingClientRect().width));
  dom.searchWrap.style.setProperty('--search-collapsed', w + 'px');
  if (window.innerWidth <= 767) {
    const slotW = Math.floor(dom.searchWrap.getBoundingClientRect().width);
    if (slotW > w) {
      dom.searchWrap.style.setProperty('--search-expanded', slotW + 'px');
    } else {
      dom.searchWrap.style.removeProperty('--search-expanded');
    }
  } else {
    const header = dom.searchWrap.closest('.app-header');
    const actions = header ? header.querySelector('.header-actions') : null;
    if (actions) {
      const wrapRect = dom.searchWrap.getBoundingClientRect();
      const actRect = actions.getBoundingClientRect();
      const avail = Math.max(160, Math.min(264, Math.floor(actRect.left - wrapRect.left - 14)));
      dom.searchWrap.style.setProperty('--search-expanded', avail + 'px');
    } else {
      dom.searchWrap.style.setProperty('--search-expanded', '256px');
    }
  }
}

function expandSearch() {
  if (!dom.searchWrap || dom.searchWrap.classList.contains('expanded')) return;
  syncSearchCollapsedWidth();
  void dom.searchWrap.offsetWidth;
  dom.searchWrap.classList.add('expanded');
  if (dom.searchInput) {
    try { dom.searchInput.focus({ preventScroll: true }); } catch (e) { dom.searchInput.focus(); }
  }
}

function collapseSearch() {
  if (!dom.searchWrap) return;
  if (!state.searchQuery && !(dom.searchInput && dom.searchInput.value.trim())) {
    syncSearchCollapsedWidth();
    void dom.searchWrap.offsetWidth;
    dom.searchWrap.classList.remove('expanded');
  }
}

// ============================================================
// FUZZY SEARCH
// ============================================================
function fuzzyMatch(text, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++;
  }
  return qi === q.length;
}
function conceptMatchesSearch(concept, query) {
  if (!query) return true;
  const contentText = (concept.content || '').replace(/<[^>]*>/g, '');
  return fuzzyMatch(concept.title || '', query) ||
    fuzzyMatch(concept.summary || '', query) ||
    fuzzyMatch(contentText, query) ||
    (concept.tags || []).some(t => fuzzyMatch(t, query));
}
function questionMatchesSearch(q, query) {
  if (!query) return true;
  return fuzzyMatch(q.stem || q.term || '', query) ||
    fuzzyMatch((q.options || []).join(' '), query) ||
    fuzzyMatch(q.explanation || q.fullAnswer || '', query);
}

// ============================================================
// FILTERING
// ============================================================
function getFilteredConcepts() {
  const categories = getCategories();
  let concepts = [];
  if (state.showFavoritesOnly || state.searchQuery) {
    for (const cat of categories) {
      for (const c of (cat.concepts || [])) { concepts.push({ ...c, chapterId: cat.id, chapterName: cat.name }); }
    }
  } else if (state.activeCategoryId) {
    const category = getCategoryById(state.activeCategoryId);
    if (category) {
      for (const c of (category.concepts || [])) { concepts.push({ ...c, chapterId: category.id, chapterName: category.name }); }
    }
  } else {
    for (const cat of categories) {
      for (const c of (cat.concepts || [])) { concepts.push({ ...c, chapterId: cat.id, chapterName: cat.name }); }
    }
  }
  if (state.searchQuery) { concepts = concepts.filter(c => conceptMatchesSearch(c, state.searchQuery)); }
  if (state.activeSubcategoryId && !state.showFavoritesOnly && !state.searchQuery) {
    /* 按「章节id/子分类id」唯一 key 过滤，防「跨章节同名/同 id 子分类」全选中；旧产物无 subcategoryKey 时按 subcategory=id 兜底 */
    const activeKey = state.activeCategoryId + '/' + state.activeSubcategoryId;
    concepts = concepts.filter(c => (c.subcategoryKey || '') === activeKey || (c.subcategory || '') === state.activeSubcategoryId);
  }
  if (state.showFavoritesOnly) { concepts = concepts.filter(c => isFavorite('concept_' + c.id)); }
  if (state.masteryFilter) { concepts = concepts.filter(c => c.mastery === state.masteryFilter); }
  return concepts;
}
function getFilteredQuestions(type, chapterId, sourceFilter) {
  const targetType = type || 'all';
  const targetChap = (chapterId !== undefined) ? chapterId : state.activeQuestionChapterId;
  const targetSrc = (sourceFilter !== undefined) ? sourceFilter : (state.questionSourceFilter || 'all');
  let questions = getAllQuestionsFlat();
  if (targetType === 'real') {
    questions = questions.filter(function (q) { return !!q._isReal; });
  } else if (targetType !== 'all') {
    questions = questions.filter(function (q) { return q._type === targetType; });
  }
  if (targetChap) {
    questions = questions.filter(function (q) { return String(q._chapterId || resolveQuestionChapterId(q)) === String(targetChap); });
  }
  if (targetSrc === 'real') {
    questions = questions.filter(function (q) { return !!q._isReal; });
  } else if (targetSrc === 'practice') {
    questions = questions.filter(function (q) { return !q._isReal; });
  }
  if (state.searchQuery) { questions = questions.filter(q => questionMatchesSearch(q, state.searchQuery)); }
  if (state.showFavoritesOnly) { questions = questions.filter(q => isFavorite('q_' + q.id)); }
  /* 真题在每个章节、每个题型分类中稳定置顶排序（同组保持原序） */
  questions = questions
    .map(function (q, idx) { return { q: q, idx: idx }; })
    .sort(function (a, b) {
      const ra = a.q && a.q._isReal ? 1 : 0;
      const rb = b.q && b.q._isReal ? 1 : 0;
      return ra !== rb ? (rb - ra) : (a.idx - b.idx);
    })
    .map(function (x) { return x.q; });
  return questions;
}
