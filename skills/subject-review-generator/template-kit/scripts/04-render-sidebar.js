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
    html += '<div class="sidebar-subcategories">';
    if (cat.subcategories) {
      for (const sub of cat.subcategories) {
        const subIsActive = String(state.activeSubcategoryId || '') === String(sub.id || '');
        html += '<div class="sidebar-subcategory ' + (subIsActive ? 'active' : '') + '" data-sub-id="' + sub.id + '" data-cat-id="' + cat.id + '">';
        html += '<span>' + sub.name + '</span></div>';
      }
    }
    html += '</div></div>';
  }
  if (dom.sidebarTree) dom.sidebarTree.innerHTML = html;
}
function renderQuestionSidebar() {
  if (dom.sidebarTree) dom.sidebarTree.classList.add('hidden');
  if (dom.sidebarQuestionTabs) dom.sidebarQuestionTabs.classList.remove('hidden');
  const bank = getQuestionBank();
  const wbCount = state.wrongBook.length;
  /* 题型入口动态生成：从题库实际存在的题型生成入口（有几种题型几个入口，0 题自动隐藏） */
  const TYPE_META = {
    choice: { label: '选择题', icon: '📋' }, multi: { label: '多选题', icon: '🔢' },
    truefalse: { label: '判断题', icon: '✅' }, terminology: { label: '名词解释', icon: '📖' },
    fill: { label: '填空题', icon: '✍️' }, essay: { label: '简答题', icon: '📝' },
  };
  const tabs = Object.keys(bank).filter(k => (bank[k] || []).length > 0).map(k => ({ id: k, count: (bank[k] || []).length, ...(TYPE_META[k] || { label: k, icon: '📋' }) }));
  let html = '<div class="sidebar-heading">题型分类</div>';
  for (const tab of tabs) {
    const isActive = state.questionTab === tab.id;
    html += '<div class="sidebar-qtab ' + (isActive ? 'active' : '') + '" data-qt="' + tab.id + '">';
    html += '<span class="qtab-icon" aria-hidden="true">' + tab.icon + '</span>';
    html += '<span class="qtab-label">' + tab.label + '</span>';
    html += '<span class="qtab-count">' + tab.count + '</span>';
    html += '</div>';
  }
  // Wrong book tab
  const wbActive = state.questionTab === 'wrongbook';
  html += '<div class="sidebar-qtab-sep" aria-hidden="true"></div>';
  html += '<div class="sidebar-qtab sidebar-wrongbook ' + (wbActive ? 'active' : '') + '" data-qt="wrongbook">';
  html += '<span class="qtab-icon" aria-hidden="true">📕</span><span class="qtab-label">错题本</span>';
  html += '<span class="qtab-count' + (wbCount > 0 ? ' has-wrong' : '') + '">' + wbCount + '</span>';
  html += '</div>';
  if (dom.sidebarQuestionTabs) dom.sidebarQuestionTabs.innerHTML = html;
}
