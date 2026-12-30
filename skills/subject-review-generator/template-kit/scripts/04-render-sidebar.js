// ============================================================
// RENDER: SIDEBAR
// ============================================================
function renderSidebar() {
  if (state.sidebarMode === 'question') { renderQuestionSidebar(); }
  else { renderKnowledgeSidebar(); }
  if (window.RV_KIT && typeof window.RV_KIT._renderSidebarTabs === 'function') {
    window.RV_KIT._renderSidebarTabs();
  }
}
function renderKnowledgeSidebar() {
  if (dom.sidebarTree) dom.sidebarTree.classList.remove('hidden');
  if (dom.sidebarQuestionTabs) dom.sidebarQuestionTabs.classList.add('hidden');
  const categories = getCategories();
  let html = '<div class="sidebar-heading">章节导航</div>';
  for (const cat of categories) {
    const isActive = state.activeCategoryId === cat.id;
    const isExpanded = state.expandedCategories.has(cat.id);
    const conceptCount = (cat.concepts || []).length;
    html += '<div class="sidebar-category ' + (isActive ? 'active' : '') + ' ' + (isExpanded ? 'expanded' : '') + '" data-cat-id="' + cat.id + '">';
    html += '<div class="sidebar-category-header">';
    html += '<span class="sidebar-arrow">&#9654;</span>';
    html += '<div class="sidebar-category-info">';
    html += '<span class="sidebar-icon">' + (cat.icon || '') + '</span>';
    html += '<span class="sidebar-name">' + cat.name + '</span>';
    html += '<span class="sidebar-count">' + conceptCount + '</span>';
    html += '</div></div>';
    html += '<div class="sidebar-subcategories"><div class="sidebar-subcategories-inner"><div class="sidebar-sub-pad">';
    if (cat.subcategories) {
      for (const sub of cat.subcategories) {
        const subIsActive = String(state.activeSubcategoryId || '') === String(sub.id || '');
        html += '<div class="sidebar-subcategory ' + (subIsActive ? 'active' : '') + '" data-sub-id="' + sub.id + '" data-cat-id="' + cat.id + '">';
        html += '<span>' + sub.name + '</span></div>';
      }
    }
    html += '</div></div></div></div>';
  }
  if (dom.sidebarTree) dom.sidebarTree.innerHTML = html;
}
function renderQuestionSidebar() {
  if (dom.sidebarTree) dom.sidebarTree.classList.add('hidden');
  if (dom.sidebarQuestionTabs) dom.sidebarQuestionTabs.classList.remove('hidden');
  const categories = getCategories();
  const allQuestions = getAllQuestionsFlat();
  const wbCount = state.wrongBook.length;
  const realTotal = allQuestions.filter(function (q) { return !!q._isReal; }).length;
  const TYPE_META = {
    choice: { label: '选择题', icon: '📋' }, multi: { label: '多选题', icon: '🔢' },
    truefalse: { label: '判断题', icon: '✅' }, terminology: { label: '名词解释', icon: '📖' },
    fill: { label: '填空题', icon: '✍️' }, essay: { label: '简答题', icon: '📝' },
  };

  /* 预先按章节和题型统计计数，确保与知识点章节 100% 一一对应 */
  const byChap = {};
  for (let i = 0; i < categories.length; i++) {
    byChap[String(categories[i].id)] = { total: 0, real: 0, byType: {} };
  }
  for (let i = 0; i < allQuestions.length; i++) {
    const q = allQuestions[i];
    const cid = String(q._chapterId || '');
    if (!byChap[cid]) byChap[cid] = { total: 0, real: 0, byType: {} };
    byChap[cid].total++;
    if (q._isReal) byChap[cid].real++;
    byChap[cid].byType[q._type] = (byChap[cid].byType[q._type] || 0) + 1;
  }

  let html = '<div class="sidebar-heading">习题章节</div>';

  /* 全部题目入口 */
  const isAllActive = state.questionTab !== 'wrongbook' && !state.activeQuestionChapterId && state.questionSourceFilter !== 'real';
  html += '<div class="sidebar-qtab ' + (isAllActive ? 'active' : '') + '" data-qt="all" data-qcat-id="">';
  html += '<span class="qtab-icon" aria-hidden="true">📚</span>';
  html += '<span class="qtab-label">全部题目</span>';
  html += '<span class="qtab-count">' + allQuestions.length + '</span>';
  html += '</div>';

  /* 若本学科含历年真题，提供独立醒目的真题总入口（且每道真题同时归属到下方对应章节） */
  if (realTotal > 0) {
    const isRealActive = state.questionTab !== 'wrongbook' && !state.activeQuestionChapterId && state.questionSourceFilter === 'real';
    html += '<div class="sidebar-qtab sidebar-qtab-real ' + (isRealActive ? 'active' : '') + '" data-qt="real" data-qcat-id="">';
    html += '<span class="qtab-icon" aria-hidden="true">⭐</span>';
    html += '<span class="qtab-label">历年真题</span>';
    html += '<span class="qtab-count">' + realTotal + '</span>';
    html += '</div>';
  }

  /* 按知识点章节生成完全同款手风琴折叠树 */
  const qExpanded = state.expandedQuestionCategories || new Set();
  for (let i = 0; i < categories.length; i++) {
    const cat = categories[i];
    const cid = String(cat.id);
    const stat = byChap[cid] || { total: 0, real: 0, byType: {} };
    const isActive = state.questionTab !== 'wrongbook' && String(state.activeQuestionChapterId || '') === cid;
    const isExpanded = qExpanded.has(cid);
    html += '<div class="sidebar-category sidebar-qcat ' + (isActive ? 'active' : '') + ' ' + (isExpanded ? 'expanded' : '') + (stat.total === 0 ? ' is-empty-qcat' : '') + '" data-qcat-id="' + cid + '">';
    html += '<div class="sidebar-category-header sidebar-qcat-header">';
    html += '<span class="sidebar-arrow">&#9654;</span>';
    html += '<div class="sidebar-category-info">';
    html += '<span class="sidebar-icon">' + (cat.icon || '📑') + '</span>';
    html += '<span class="sidebar-name">' + cat.name + '</span>';
    html += '<span class="sidebar-count">' + stat.total + '</span>';
    html += '</div></div>';
    html += '<div class="sidebar-subcategories"><div class="sidebar-subcategories-inner"><div class="sidebar-sub-pad">';
    if (stat.total > 0) {
      const subAllActive = isActive && (!state.questionTab || state.questionTab === 'all') && state.questionSourceFilter !== 'real';
      html += '<div class="sidebar-subcategory sidebar-qsub ' + (subAllActive ? 'active' : '') + '" data-qcat-id="' + cid + '" data-qsub-type="all" data-qsub-src="all">';
      html += '<span>全部题型</span><span class="qsub-count">' + stat.total + '</span></div>';
      if (stat.real > 0) {
        const subRealAct = isActive && state.questionSourceFilter === 'real';
        html += '<div class="sidebar-subcategory sidebar-qsub sidebar-qsub-real ' + (subRealAct ? 'active' : '') + '" data-qcat-id="' + cid + '" data-qsub-type="all" data-qsub-src="real">';
        html += '<span>⭐ 本章真题</span><span class="qsub-count">' + stat.real + '</span></div>';
      }
      for (const t of QUESTION_TYPE_ORDER) {
        const cnt = stat.byType[t] || 0;
        if (!cnt) continue;
        const meta = TYPE_META[t] || { label: t, icon: '📋' };
        const subAct = isActive && state.questionTab === t && state.questionSourceFilter !== 'real';
        html += '<div class="sidebar-subcategory sidebar-qsub ' + (subAct ? 'active' : '') + '" data-qcat-id="' + cid + '" data-qsub-type="' + t + '" data-qsub-src="all">';
        html += '<span>' + meta.icon + ' ' + meta.label + '</span><span class="qsub-count">' + cnt + '</span></div>';
      }
    } else {
      html += '<div class="sidebar-subcategory sidebar-qsub is-empty-sub"><span>本章节暂无习题</span></div>';
    }
    html += '</div></div></div></div>';
  }

  /* 错题本固定在底部 */
  const wbActive = state.questionTab === 'wrongbook';
  html += '<div class="sidebar-qtab-sep" aria-hidden="true"></div>';
  html += '<div class="sidebar-qtab sidebar-wrongbook ' + (wbActive ? 'active' : '') + '" data-qt="wrongbook">';
  html += '<span class="qtab-icon" aria-hidden="true">📕</span><span class="qtab-label">错题本</span>';
  html += '<span class="qtab-count' + (wbCount > 0 ? ' has-wrong' : '') + '">' + wbCount + '</span>';
  html += '</div>';
  if (dom.sidebarQuestionTabs) dom.sidebarQuestionTabs.innerHTML = html;
}
