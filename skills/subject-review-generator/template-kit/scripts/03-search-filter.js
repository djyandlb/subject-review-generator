// ============================================================
// SEARCH
// ============================================================
function syncSearchCollapsedWidth() {
  if (!dom.searchWrap || !dom.searchTrigger) return;
  const w = Math.max(72, Math.ceil(dom.searchTrigger.getBoundingClientRect().width));
  dom.searchWrap.style.setProperty('--search-collapsed', w + 'px');
}

function expandSearch() {
  if (!dom.searchWrap || dom.searchWrap.classList.contains('expanded')) return;
  syncSearchCollapsedWidth();
  // Force style flush so width transition starts from measured collapsed px (Codrops pattern)
  void dom.searchWrap.offsetWidth;
  dom.searchWrap.classList.add('expanded');
  const ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280;
  setTimeout(() => { dom.searchInput && dom.searchInput.focus(); }, ms);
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
function getFilteredQuestions(type) {
  const bank = getQuestionBank();
  let questions = (bank[type] || []).slice();
  if (state.activeCategoryId) { questions = questions.filter(q => (q.chapter || '') === state.activeCategoryId); }
  if (state.searchQuery) { questions = questions.filter(q => questionMatchesSearch(q, state.searchQuery)); }
  if (state.showFavoritesOnly) { questions = questions.filter(q => isFavorite('q_' + q.id)); }
  return questions;
}
