// ============================================================
// EVENT HANDLERS
// ============================================================
let searchTimeout = null;
function handleSearchInput() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    state.searchQuery = dom.searchInput.value.trim();
    if (state.searchQuery) {
      dom.searchClear.classList.remove('hidden');
      if (state.sidebarMode === 'creative' || state.sidebarMode === 'enhance') {
        state.sidebarMode = 'knowledge';
        state.activeCreativeTab = null;
        if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
        syncModeToggleUI();
      }
    } else {
      dom.searchClear.classList.add('hidden');
    }
    renderAll();
  }, 200);
}
function handleSearchClear() {
  dom.searchInput.value = '';
  state.searchQuery = '';
  dom.searchClear.classList.add('hidden');
  renderAll();
  dom.searchInput.focus();
  setTimeout(() => collapseSearch(), 200);
}
function handleFavoritesToggle() {
  state.showFavoritesOnly = !state.showFavoritesOnly;
  if (state.showFavoritesOnly && state.sidebarMode !== 'knowledge') {
    state.sidebarMode = 'knowledge';
    state.activeCreativeTab = null;
    if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
    syncModeToggleUI();
  }
  if (dom.btnFavorites) dom.btnFavorites.classList.toggle('active', state.showFavoritesOnly);
  renderAll();
}
let _arrowSaveTimer = null;
function scheduleAccordionProgressSave() {
  clearTimeout(_arrowSaveTimer);
  _arrowSaveTimer = setTimeout(saveProgress, 260);
}
function handleSidebarClick(e) {
  const target = e.target;
  /* 左侧手风琴箭头：仅负责展开/折叠该章节子项，绝不跳转章节、不刷新主区、不关手机侧栏；
     saveProgress 延后至动画完成后落盘，确保点击第 1 帧主线程零阻塞 */
  const arrow = target.closest('.sidebar-arrow');
  if (arrow) {
    e.stopPropagation();
    const qcatDiv = arrow.closest('.sidebar-qcat');
    if (qcatDiv) {
      const qcid = qcatDiv.dataset.qcatId;
      if (!state.expandedQuestionCategories) state.expandedQuestionCategories = new Set();
      const next = !state.expandedQuestionCategories.has(qcid);
      if (next) state.expandedQuestionCategories.add(qcid);
      else state.expandedQuestionCategories.delete(qcid);
      qcatDiv.classList.toggle('expanded', next);
      scheduleAccordionProgressSave();
      return;
    }
    const catDiv = arrow.closest('.sidebar-category');
    if (catDiv) {
      const catId = catDiv.dataset.catId;
      const next = !state.expandedCategories.has(catId);
      if (next) state.expandedCategories.add(catId);
      else state.expandedCategories.delete(catId);
      catDiv.classList.toggle('expanded', next);
      scheduleAccordionProgressSave();
      return;
    }
  }
  const qcatHeader = target.closest('.sidebar-qcat-header');
  if (qcatHeader) {
    state.sidebarMode = 'question';
    state.activeCreativeTab = null;
    if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
    syncModeToggleUI();
    const qcatDiv = qcatHeader.closest('.sidebar-qcat');
    const qcid = qcatDiv ? qcatDiv.dataset.qcatId : '';
    state.activeQuestionChapterId = qcid;
    state.questionSourceFilter = 'all';
    if (state.questionTab === 'wrongbook') state.questionTab = 'all';
    if (window.innerWidth <= 767) closeMobileSidebar();
    renderAll();
    return;
  }
  const qsub = target.closest('.sidebar-qsub');
  if (qsub) {
    e.stopPropagation();
    if (qsub.classList.contains('is-empty-sub')) return;
    state.sidebarMode = 'question';
    state.activeCreativeTab = null;
    if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
    syncModeToggleUI();
    state.activeQuestionChapterId = qsub.dataset.qcatId || null;
    state.questionTab = qsub.dataset.qsubType || 'all';
    state.questionSourceFilter = qsub.dataset.qsubSrc || 'all';
    if (state.activeQuestionChapterId) {
      if (!state.expandedQuestionCategories) state.expandedQuestionCategories = new Set();
      state.expandedQuestionCategories.add(state.activeQuestionChapterId);
    }
    if (window.innerWidth <= 767) closeMobileSidebar();
    renderAll();
    return;
  }
  const header = target.closest('.sidebar-category-header');
  if (header) {
    state.sidebarMode = 'knowledge';
    state.activeCreativeTab = null;
    if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
    syncModeToggleUI();
    const catDiv = header.closest('.sidebar-category');
    const catId = catDiv.dataset.catId;
    state.activeCategoryId = catId;
    state.activeSubcategoryId = null;
    state.showFavoritesOnly = false;
    if (dom.btnFavorites) dom.btnFavorites.classList.remove('active');
    if (window.innerWidth <= 767) closeMobileSidebar();
    renderAll();
    return;
  }
  const sub = target.closest('.sidebar-subcategory');
  if (sub) {
    e.stopPropagation();
    state.sidebarMode = 'knowledge';
    state.activeCreativeTab = null;
    if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
    syncModeToggleUI();
    state.activeCategoryId = sub.dataset.catId;
    state.activeSubcategoryId = sub.dataset.subId;
    if (state.activeCategoryId) state.expandedCategories.add(state.activeCategoryId);
    state.showFavoritesOnly = false;
    if (dom.btnFavorites) dom.btnFavorites.classList.remove('active');
    if (window.innerWidth <= 767) closeMobileSidebar();
    renderAll();
    return;
  }
  const qtab = target.closest('.sidebar-qtab');
  if (qtab) {
    state.sidebarMode = 'question';
    state.activeCreativeTab = null;
    if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
    syncModeToggleUI();
    const qt = qtab.dataset.qt || 'all';
    if (qt === 'real') {
      state.questionTab = 'all';
      state.questionSourceFilter = 'real';
      state.activeQuestionChapterId = null;
    } else if (qt === 'wrongbook') {
      state.questionTab = 'wrongbook';
      state.questionSourceFilter = 'all';
      state.activeQuestionChapterId = null;
    } else {
      state.questionTab = qt;
      state.questionSourceFilter = 'all';
      state.activeQuestionChapterId = null;
    }
    if (window.innerWidth <= 767) closeMobileSidebar();
    renderAll();
    return;
  }
}
function handleMainClick(e) {
  const starBtn = e.target.closest('[data-star-concept]');
  if (starBtn) { e.stopPropagation(); handleFavoriteConcept(starBtn.dataset.starConcept); return; }
  const qStarBtn = e.target.closest('[data-star-question]');
  if (qStarBtn) { e.stopPropagation(); handleFavoriteQuestion(qStarBtn.dataset.starQuestion, qStarBtn); return; }
  const qSrcBtn = e.target.closest('[data-qsource-filter]');
  if (qSrcBtn) {
    state.questionSourceFilter = qSrcBtn.dataset.qsourceFilter || 'all';
    renderAll();
    return;
  }
  const qFilterBtn = e.target.closest('[data-qfilter-type]');
  if (qFilterBtn) {
    state.questionTab = qFilterBtn.dataset.qfilterType || 'all';
    renderAll();
    return;
  }
  const chapQuizBtn = e.target.closest('[data-quiz-chap]');
  if (chapQuizBtn) { openQuizModal({ chapterId: chapQuizBtn.dataset.quizChap, source: chapQuizBtn.dataset.quizSrc || 'all' }); return; }
  const realQuizBtn = e.target.closest('[data-quiz-real]');
  if (realQuizBtn) { openQuizModal({ source: 'real' }); return; }
  const wrongQuizBtn = e.target.closest('[data-quiz-wrong]');
  if (wrongQuizBtn) { openQuizModal({ source: 'wrong' }); return; }
  const card = e.target.closest('.concept-card, .concept-slot[data-concept-id]');
  if (card) {
    const cid = card.dataset.conceptId;
    let targetCard = card;
    if (card.classList.contains('concept-slot')) {
      const concept = getConceptById(cid);
      if (concept) {
        const tmp = document.createElement('div');
        tmp.innerHTML = buildConceptListHtml([concept]);
        const hydrated = tmp.firstElementChild && tmp.firstElementChild.firstElementChild;
        if (hydrated) { card.replaceWith(hydrated); targetCard = hydrated; }
      }
    }
    state.selectedDetail = { type: 'concept', id: cid };
    state.detailHistory = [];
    saveMainScrollForView(getCurrentMainViewKey(), { force: true, anchorCard: targetCard });
    renderDetailPanel();
    saveProgress();
    scheduleCloudSyncPush(true);
    return;
  }
  const opt = e.target.closest('.question-option');
  if (opt && !opt.classList.contains('quiz-opt')) {
    const qItem = opt.closest('.question-item');
    const qid = qItem.dataset.qid;
    const chosen = parseInt(opt.dataset.opt);
    const q = findQuestionByIdAny(qid);
    if (!q) return;
    const allOpts = qItem.querySelectorAll('.question-option');
    const correct = (typeof q.answer === 'number') ? q.answer : parseInt(q.answer, 10);
    allOpts.forEach(o => {
      const val = parseInt(o.dataset.opt);
      if (val === correct) o.classList.add('selected-correct');
      if (val === chosen && chosen !== correct) o.classList.add('selected-wrong');
      o.style.pointerEvents = 'none';
    });
    /* 主区点选判错同样要收进错题本，同时将该题设为当前锚点卡片以便跨端精准定位 */
    markQuestionDone(q.id);
    if (chosen !== correct) addToWrongBook(q.id);
    if (typeof saveMainScrollForView === 'function') saveMainScrollForView(getCurrentMainViewKey(), { force: true, anchorCard: qItem });
    const reveal = qItem.querySelector('.question-answer-reveal');
    if (reveal) reveal.classList.add('show');
    return;
  }
  const tfBtn = e.target.closest('.question-tf-btn');
  if (tfBtn) {
    const qItem = tfBtn.closest('.question-item');
    const qid = qItem.dataset.qid;
    const chosenTrue = parseInt(tfBtn.dataset.opt) === 0;
    const q = findQuestionByIdAny(qid);
    if (!q) return;
    const answerTrue = tfAnswerIsTrue(q.answer);
    const allTf = qItem.querySelectorAll('.question-tf-btn');
    allTf.forEach(b => {
      const valTrue = parseInt(b.dataset.opt) === 0;
      if (valTrue === answerTrue) b.classList.add('selected-correct');
      if (valTrue === chosenTrue && chosenTrue !== answerTrue) b.classList.add('selected-wrong');
      b.style.pointerEvents = 'none';
    });
    markQuestionDone(q.id);
    if (chosenTrue !== answerTrue) addToWrongBook(q.id);
    if (typeof saveMainScrollForView === 'function') saveMainScrollForView(getCurrentMainViewKey(), { force: true, anchorCard: qItem });
    const reveal = qItem.querySelector('.question-answer-reveal');
    if (reveal) reveal.classList.add('show');
    return;
  }
  const termItem = e.target.closest('.terminology-item');
  if (termItem) {
    const answer = termItem.querySelector('.terminology-answer');
    if (answer) answer.classList.toggle('show');
    if (termItem.dataset.qid) {
      markQuestionDone(termItem.dataset.qid);
      if (typeof saveMainScrollForView === 'function') saveMainScrollForView(getCurrentMainViewKey(), { force: true, anchorCard: termItem });
    }
    return;
  }
  const checkBtn = e.target.closest('.btn-check-multi');
  if (checkBtn) {
    const qItem = checkBtn.closest('.question-item');
    const q = findQuestionByIdAny(qItem.dataset.qid);
    if (!q) return;
    const checked = Array.from(qItem.querySelectorAll('.multi-opt input:checked')).map(i => parseInt(i.value, 10)).sort(function (a, b) { return a - b; });
    const correct = (Array.isArray(q.answer) ? q.answer.slice() : []).sort(function (a, b) { return a - b; });
    const isCorrect = checked.length > 0 && JSON.stringify(checked) === JSON.stringify(correct);
    qItem.querySelectorAll('.multi-opt').forEach(o => {
      const val = parseInt(o.querySelector('input').value);
      if (correct.indexOf(val) >= 0) o.classList.add('selected-correct');
      if (checked.indexOf(val) >= 0 && correct.indexOf(val) < 0) o.classList.add('selected-wrong');
      o.querySelector('input').disabled = true;
    });
    const reveal = qItem.querySelector('.question-answer-reveal');
    if (reveal) reveal.classList.add('show');
    // 结果提示：明确告知对错与漏选/多选，不再只靠颜色
    const tf = qItem.querySelector('.multi-result-tip');
    if (tf) {
      const missed = correct.filter(function (v) { return checked.indexOf(v) < 0; });
      const extra = checked.filter(function (v) { return correct.indexOf(v) < 0; });
      var tip = isCorrect ? '✓ 全对' : ('✗ 答错' + (missed.length ? '，漏选 ' + missed.length + ' 项' : '') + (extra.length ? '，多选 ' + extra.length + ' 项' : ''));
      tf.className = 'multi-result-tip ' + (isCorrect ? 'is-correct' : 'is-wrong');
      tf.textContent = tip;
    }
    markQuestionDone(q.id);
    if (!isCorrect) addToWrongBook(q.id);
    if (typeof saveMainScrollForView === 'function') saveMainScrollForView(getCurrentMainViewKey(), { force: true, anchorCard: qItem });
    checkBtn.disabled = true;
    return;
  }
    const mtag = e.target.closest('.mastery-tag');
  if (mtag) {
    const next = mtag.dataset.mastery || null;
    if ((state.masteryFilter || null) === next) return;
    state.masteryFilter = next;
    saveProgress();
    renderMainKnowledge({ animate: true });
    return;
  }
  const relLink = e.target.closest('.detail-related-link');
  if (relLink) {
    // Save current concept to history before navigating to question
    if (state.selectedDetail && state.selectedDetail.type === 'concept') {
      state.detailHistory.push({ ...state.selectedDetail });
    }
    state.selectedDetail = { type: 'question', id: relLink.dataset.qid, qtype: relLink.dataset.qtype };
    renderDetailPanel();
    return;
  }
  // Back button in detail panel
  const backBtn = e.target.closest('.detail-back-btn');
  if (backBtn) {
    if (state.detailHistory.length > 0) {
      state.selectedDetail = state.detailHistory.pop();
    } else {
      state.selectedDetail = null;
    }
    renderDetailPanel();
    return;
  }
}
function handleModeToggle(e) {
  const btn = e.target.closest('.sidebar-mode-btn');
  if (!btn) return;
  const nextMode = btn.dataset.mode;
  if (!nextMode) return;
  if (typeof cancelKnowledgeTransition === 'function') cancelKnowledgeTransition();
  /* 切换「知识点 ↔ 题目」前分别落盘当前视图与详情进度，绝不清空另一边的章节/筛选/卡片进度 */
  if (typeof saveMainScrollForView === 'function' && typeof getCurrentMainViewKey === 'function') {
    saveMainScrollForView(getCurrentMainViewKey(), { force: true, silentSync: true });
  }
  if (state.selectedDetail && state.selectedDetail.id && typeof saveDetailScrollForKey === 'function') {
    saveDetailScrollForKey(String(state.selectedDetail.type || 'concept') + ':' + String(state.selectedDetail.id), { force: true, silentSync: true });
  }
  state.sidebarMode = nextMode;
  state.activeCreativeTab = null;
  if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
  if (window.innerWidth <= 767) closeMobileSidebar();
  document.querySelectorAll('.sidebar-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === state.sidebarMode));
  renderAll();
}
function toggleMobileSidebar() {
  state.sidebarOpen = !state.sidebarOpen;
  if (state.sidebarOpen) {
    dom.sidebar.classList.add('show');
    dom.sidebarOverlay.classList.add('show');
    document.body.style.overflow = 'hidden';
  } else {
    closeMobileSidebar();
  }
}
function closeMobileSidebar() {
  state.sidebarOpen = false;
  dom.sidebar.classList.remove('show');
  dom.sidebarOverlay.classList.remove('show');
  document.body.style.overflow = '';
}
function handleDetailClose() { closeDetail(); }
function handleDetailStar(e) {
  e.preventDefault();
  e.stopPropagation();
  const starBtn = e.target.closest('[data-star-concept]');
  if (starBtn) { handleFavoriteConcept(starBtn.dataset.starConcept); }
}
function handleWindowResize() {
  if (window.innerWidth > 1024) {
    dom.appDetail.classList.remove('show');
    dom.detailOverlay.style.display = 'none';
    dom.sidebar.classList.remove('show');
    dom.sidebarOverlay.classList.remove('show');
    document.body.style.overflow = '';
    state.sidebarOpen = false;
  }
}

function syncTableScrollEl(el) {
  if (!el || !el.classList) return;
  const sw = el.scrollWidth || 0;
  const cw = el.clientWidth || 0;
  const maxLeft = sw - cw;
  const scrollable = maxLeft > 2;
  const sl = el.scrollLeft || 0;
  const hasRight = scrollable && sl < maxLeft - 2;
  const scrolledLeft = scrollable && sl > 2;
  el.classList.toggle('is-scrollable', scrollable);
  el.classList.toggle('has-scroll-right', hasRight);
  el.classList.toggle('is-scrolled-left', scrolledLeft);
  const wrap = el.closest ? el.closest('.cmp-wrap') : null;
  if (wrap && wrap.classList) {
    wrap.classList.toggle('is-scrollable', scrollable);
    wrap.classList.toggle('is-not-scrollable', !scrollable);
    wrap.classList.toggle('has-scroll-right', hasRight);
    wrap.classList.toggle('is-scrolled-left', scrolledLeft);
  }
}
function syncAllTableScrolls() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  const run = function () {
    document.querySelectorAll('.cmp-scroll, .enh-cmp-scroll, .rv-table-wrap').forEach(syncTableScrollEl);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  else run();
}
function initTableHorizontalScroll() {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  if (initTableHorizontalScroll._bound) return;
  initTableHorizontalScroll._bound = true;
  document.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey) return;
    const target = e.target;
    const scroller = target && target.closest ? target.closest('.cmp-scroll, .enh-cmp-scroll, .rv-table-wrap, .qtype-filter-bar, .qsource-filter-bar') : null;
    if (!scroller) return;
    const maxLeft = (scroller.scrollWidth || 0) - (scroller.clientWidth || 0);
    if (maxLeft <= 2) return;
    // 触控板双指横向手势直接走原生横滑
    if (Math.abs(e.deltaX || 0) > Math.abs(e.deltaY || 0)) return;
    let delta = e.deltaY || 0;
    if (!delta) return;
    if (e.deltaMode === 1) delta *= 28;
    else if (e.deltaMode === 2) delta *= (scroller.clientWidth || 300) * 0.85;
    const sl = scroller.scrollLeft || 0;
    const atStart = sl <= 1;
    const atEnd = sl >= maxLeft - 1;
    if ((delta > 0 && !atEnd) || (delta < 0 && !atStart)) {
      e.preventDefault();
      scroller.scrollLeft = Math.max(0, Math.min(maxLeft, sl + delta));
      syncTableScrollEl(scroller);
    }
  }, { passive: false });
  document.addEventListener('scroll', function (e) {
    const t = e.target;
    if (t && t.classList && (t.classList.contains('cmp-scroll') || t.classList.contains('enh-cmp-scroll') || t.classList.contains('rv-table-wrap'))) {
      syncTableScrollEl(t);
    }
  }, { capture: true, passive: true });
}

// ============================================================
// RENDER ALL
// ============================================================
function renderAll() {
  renderSidebar();
  renderMain();
  if (state.selectedDetail) { renderDetailPanel(); }
  else { if (window.innerWidth <= 1024) { dom.appDetail.classList.remove('show'); dom.detailOverlay.style.display = 'none'; } }
  updateFavCount();
  saveProgress();
  syncAllTableScrolls();
}

// ============================================================
// INITIALIZATION
// ============================================================
function init() {
  initDom();
  loadFavorites();
  loadWrongBook();
  loadDoneQuestions();
  loadProgress();
  syncModeToggleUI();
  if (dom.btnFavorites) dom.btnFavorites.classList.toggle('active', !!state.showFavoritesOnly);
  updateFavCount();
  if (dom.sidebarTree) dom.sidebarTree.addEventListener('click', handleSidebarClick);
  if (dom.sidebarQuestionTabs) dom.sidebarQuestionTabs.addEventListener('click', handleSidebarClick);
  if (dom.sidebarCreativeTabs) dom.sidebarCreativeTabs.addEventListener('click', function(e) { const btn = e.target.closest('[data-creative-tab]'); if (btn && window.RV_KIT) window.RV_KIT.switchTab(btn.dataset.creativeTab); });
  if (dom.mainContent) dom.mainContent.addEventListener('click', handleMainClick);
  if (dom.detailBody) dom.detailBody.addEventListener('click', handleMainClick);
  // Search events
  if (dom.searchInput) dom.searchInput.addEventListener('input', handleSearchInput);
  if (dom.searchClear) dom.searchClear.addEventListener('click', handleSearchClear);
  if (dom.searchTrigger) dom.searchTrigger.addEventListener('click', expandSearch);
  syncSearchCollapsedWidth();
  window.addEventListener('resize', syncSearchCollapsedWidth);
  if (dom.searchInput) dom.searchInput.addEventListener('blur', function(e) {
    const related = e.relatedTarget;
    if (related && related.closest('#searchWrap')) return;
    if (state.searchQuery || dom.searchInput.value.trim()) return;
    setTimeout(() => collapseSearch(), 200);
  });
  if (dom.searchInput) dom.searchInput.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && !state.searchQuery) {
      dom.searchInput.value = '';
      dom.searchWrap.classList.remove('expanded');
      dom.searchInput.blur();
    }
  });
  // Other events
  if (dom.btnFavorites) dom.btnFavorites.addEventListener('click', handleFavoritesToggle);
  if (dom.btnHamburger) dom.btnHamburger.addEventListener('click', toggleMobileSidebar);
  if (dom.sidebarOverlay) dom.sidebarOverlay.addEventListener('click', closeMobileSidebar);
  if (dom.detailOverlay) dom.detailOverlay.addEventListener('click', closeDetail);
  if (dom.btnQuiz) dom.btnQuiz.addEventListener('click', openQuizModal);
  if (dom.detailClose) dom.detailClose.addEventListener('click', handleDetailClose);
  if (dom.detailBack) dom.detailBack.addEventListener('click', handleDetailClose);
  if (dom.detailStar) dom.detailStar.addEventListener('click', handleDetailStar);
  if (dom.quizModalClose) dom.quizModalClose.addEventListener('click', closeQuizModal);
  if (dom.quizModalOverlay) dom.quizModalOverlay.addEventListener('click', function(e) { if (e.target === dom.quizModalOverlay) closeQuizModal(); });
  if (dom.sidebarModeToggle) dom.sidebarModeToggle.addEventListener('click', handleModeToggle);
  const sidebarClose = document.getElementById('sidebarClose');
  if (sidebarClose) sidebarClose.addEventListener('click', closeMobileSidebar);
  // Global keyboard shortcuts
  document.addEventListener('keydown', function(e) {
    // Ctrl+K or / to focus search
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      expandSearch();
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && document.activeElement === document.body) {
      e.preventDefault();
      expandSearch();
    }
    // Escape: quiz > detail > sidebar > search
    if (e.key === 'Escape') {
      if (state.quizState) { closeQuizModal(); return; }
      if (state.selectedDetail) { closeDetail(); return; }
      if (state.sidebarOpen) { closeMobileSidebar(); return; }
      if (state.searchQuery) { handleSearchClear(); return; }
    }
  });
  window.addEventListener('resize', handleWindowResize);
  window.addEventListener('resize', syncMasteryPill);
  window.addEventListener('resize', syncAllTableScrolls);
  // Save on actual state changes, never retimestamp stale tabs on exit.
  if (typeof bindNativeScrollMemory === 'function') bindNativeScrollMemory();
  initTableHorizontalScroll();
  rvBooting=rvApplying=true;
  try {
    renderSidebar();
    renderMain();
    rvAppliedProgress=localStorage.getItem(STORAGE_PROGRESS);
  } finally { rvBooting=rvApplying=false; }
  const bootInput=rvInput, bootDetail=JSON.stringify(state.selectedDetail);
  if (state.selectedDetail) requestAnimationFrame(function () {
    if (bootInput===rvInput && bootDetail===JSON.stringify(state.selectedDetail)) {
      rvApplying=true;
      try { renderDetailPanel(); } finally { rvApplying=false; }
    }
  });
  autoCloudSyncPullOnBoot();
}
