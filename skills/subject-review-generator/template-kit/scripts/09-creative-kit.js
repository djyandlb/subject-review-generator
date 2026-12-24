// ============================================================
// CREATIVE KIT API (window.RV_KIT) — 路线 B 原模板创意扩展插槽
// 允许学科创意脚本在不破坏原模板 CSS/知识卡/掌握度/题库体系的前提下：
//   1) RV_KIT.registerTab({ id, icon, label, badge?, title, subtitle?, render(container, kit), onMount?(container, kit) })
//   2) RV_KIT.registerDetailWidget({ id, match(concept), render(concept, kit), onMount?(el, concept, kit) })
//   3) RV_KIT.registerHeaderAction({ id, icon, label, title?, onClick(kit) })
// ============================================================
(function () {
  'use strict';
  const creativeTabs = [];
  const detailWidgets = [];
  const headerActions = [];
  let headerMounted = false;

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getKitContext() {
    return {
      state,
      categories: getCategories(),
      questionBank: getQuestionBank(),
      getAllConcepts: getAllConceptsFlat,
      getConceptById,
      escHtml,
      openConcept(conceptId) {
        state.selectedDetail = { type: 'concept', id: conceptId };
        renderDetailPanel();
      },
      switchTab(tabId) {
        if (typeof cancelKnowledgeTransition === 'function') cancelKnowledgeTransition();
        if (!tabId) {
          state.sidebarMode = 'knowledge';
          state.activeCreativeTab = null;
        } else {
          state.sidebarMode = 'creative';
          state.activeCreativeTab = tabId;
        }
        if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
        syncModeToggleUI();
        if (window.innerWidth <= 767) closeMobileSidebar();
        renderAll();
      },
      switchToKnowledge(catId) {
        if (typeof cancelKnowledgeTransition === 'function') cancelKnowledgeTransition();
        state.sidebarMode = 'knowledge';
        state.activeCreativeTab = null;
        if (dom.btnEnhance) dom.btnEnhance.classList.remove('active');
        if (catId) {
          state.activeCategoryId = catId;
          state.expandedCategories.add(catId);
        }
        syncModeToggleUI();
        renderAll();
      },
      addToWrongBook(qid) {
        if (typeof addToWrongBook === 'function') addToWrongBook(qid);
      },
      renderAll
    };
  }

  const kitApi = {
    registerTab(spec) {
      if (!spec || !spec.id || typeof spec.render !== 'function') return;
      const idx = creativeTabs.findIndex(t => t.id === spec.id);
      if (idx >= 0) creativeTabs[idx] = spec;
      else creativeTabs.push(spec);
      if (dom.sidebarCreativeTabs) kitApi._renderSidebarTabs();
    },
    registerDetailWidget(spec) {
      if (!spec || !spec.id || typeof spec.render !== 'function') return;
      const idx = detailWidgets.findIndex(w => w.id === spec.id);
      if (idx >= 0) detailWidgets[idx] = spec;
      else detailWidgets.push(spec);
    },
    registerHeaderAction(spec) {
      if (!spec || !spec.id || typeof spec.onClick !== 'function') return;
      const idx = headerActions.findIndex(a => a.id === spec.id);
      if (idx >= 0) headerActions[idx] = spec;
      else headerActions.push(spec);
      if (headerMounted) kitApi._mountHeaderActions(true);
    },
    switchTab(tabId) {
      getKitContext().switchTab(tabId);
    },
    listTabs() {
      return creativeTabs.map(t => ({ id: t.id, label: t.label || t.id }));
    },
    getContext: getKitContext,
    _renderSidebarTabs() {
      if (!dom.sidebarCreativeTabs) return;
      if (!creativeTabs.length) {
        dom.sidebarCreativeTabs.classList.add('hidden');
        dom.sidebarCreativeTabs.innerHTML = '';
        return;
      }
      dom.sidebarCreativeTabs.classList.remove('hidden');
      let html = '<div class="sidebar-heading">互动实验室</div>';
      for (const t of creativeTabs) {
        const active = state.sidebarMode === 'creative' && state.activeCreativeTab === t.id;
        html += '<button type="button" class="sidebar-creative-tab' + (active ? ' active' : '') + '" data-creative-tab="' + escHtml(t.id) + '">';
        html += '<span class="ctab-icon" aria-hidden="true">' + (t.icon || '✨') + '</span>';
        html += '<span class="ctab-label">' + escHtml(t.label || t.id) + '</span>';
        if (t.badge) html += '<span class="ctab-badge">' + escHtml(t.badge) + '</span>';
        html += '</button>';
      }
      dom.sidebarCreativeTabs.innerHTML = html;
    },
    _renderActiveTab() {
      if (typeof cancelKnowledgeTransition === 'function') cancelKnowledgeTransition();
      const tab = creativeTabs.find(t => t.id === state.activeCreativeTab) || creativeTabs[0];
      if (!tab || !dom.mainContent) return false;
      state.activeCreativeTab = tab.id;
      const ctx = getKitContext();
      const wrap = document.createElement('div');
      wrap.className = 'rv-creative-view';
      wrap.dataset.creativeView = tab.id;
      if (tab.title) {
        const hero = document.createElement('div');
        hero.className = 'main-header';
        hero.innerHTML = '<div><div class="main-title">' + (tab.icon ? tab.icon + ' ' : '') + escHtml(tab.title) + '</div>' +
          (tab.subtitle ? '<div class="main-subtitle">' + escHtml(tab.subtitle) + '</div>' : '') + '</div>';
        wrap.appendChild(hero);
      }
      const body = document.createElement('div');
      body.className = 'rv-creative-body';
      const out = tab.render(body, ctx);
      if (typeof out === 'string') body.innerHTML = out;
      else if (out && out.nodeType) body.appendChild(out);
      wrap.appendChild(body);
      dom.mainContent.innerHTML = '';
      dom.mainContent.appendChild(wrap);
      if (typeof tab.onMount === 'function') tab.onMount(body, ctx);
      if (typeof syncAllTableScrolls === 'function') syncAllTableScrolls();
      return true;
    },
    _mountDetailWidgets(concept, detailBody) {
      if (!detailWidgets.length || !detailBody || !concept) return;
      const ctx = getKitContext();
      for (const w of detailWidgets) {
        if (typeof w.match === 'function' && !w.match(concept, ctx)) continue;
        const box = document.createElement('div');
        box.className = 'rv-detail-widget';
        box.dataset.widgetId = w.id;
        const out = w.render(concept, ctx);
        if (typeof out === 'string') box.innerHTML = out;
        else if (out && out.nodeType) box.appendChild(out);
        else continue;
        detailBody.appendChild(box);
        if (typeof w.onMount === 'function') w.onMount(box, concept, ctx);
      }
      if (typeof syncAllTableScrolls === 'function') syncAllTableScrolls();
    },
    _mountHeaderActions(force) {
      if (!dom.headerActions || (!force && headerMounted) || !headerActions.length) return;
      headerMounted = true;
      dom.headerActions.querySelectorAll('[data-creative-action]').forEach(el => el.remove());
      const ctx = getKitContext();
      for (const a of headerActions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-icon';
        btn.dataset.creativeAction = a.id;
        btn.title = a.title || a.label || a.id;
        btn.innerHTML = (a.icon ? a.icon + ' ' : '') + '<span>' + escHtml(a.label || a.id) + '</span>';
        btn.addEventListener('click', () => a.onClick(ctx));
        dom.headerActions.insertBefore(btn, dom.headerActions.firstChild);
      }
    }
  };

  window.RV_KIT = kitApi;
})();
