// ============================================================
// RENDER: MAIN CONTENT
// ============================================================
let _lastMainViewKey = null;
let _mainRestoreSeq = 0;
function getCurrentMainViewKey() {
  if (state.sidebarMode === 'creative') return 'c:' + String(state.activeCreativeTab || '');
  if (state.sidebarMode === 'question') {
    return 'q:' + String(state.questionTab || 'all') + '|' + String(state.activeQuestionChapterId || '') + '|' + String(state.questionSourceFilter || 'all') + '|' + String(state.searchQuery || '');
  }
  return 'k:' + String(state.activeCategoryId || '') + '|' + String(state.activeSubcategoryId || '') + '|' + String(state.masteryFilter || '') + '|' + (state.showFavoritesOnly ? '1' : '0') + '|' + String(state.searchQuery || '');
}
if (typeof window !== 'undefined') window.__rvGetMainViewKey = getCurrentMainViewKey;
function resetMainScrollTop() {
  if (typeof markMainScrollProgrammatic === 'function') markMainScrollProgrammatic(220);
  const box=dom.mainContent, seq=++_mainRestoreSeq;
  requestAnimationFrame(function () {
    if (seq!==_mainRestoreSeq || !box) return;
    if (box.scrollTop) box.scrollTop=0;
  });
}
// RV anchor v3. Keep the original pixel fields for older clients.
let rvInput = 0, rvApplying = false, rvPending = false, rvBooting = false, rvBootPullActive = false, rvUserScrolled = false, rvAppliedProgress = null;
if (window.history && 'scrollRestoration' in history) history.scrollRestoration = 'manual';
for (const type of ['pointerdown','touchstart','wheel','keydown']) {
  window.addEventListener(type, () => {
    rvInput++;
    _mainRestoreSeq++;
    _detailRestoreSeq++;
    rvPending = false;
    _rvScrollGuardUntil = _rvDetailGuardUntil = 0;
  }, {capture:true, passive:true});
}
document.addEventListener('scroll', function (e) {
  var tgt = e.target;
  if (!tgt) return;
  if (tgt === dom.mainContent || tgt === dom.detailBody || tgt === document || tgt === document.documentElement || (tgt.classList && tgt.classList.contains('app-main'))) {
    if (!rvPending && Date.now() >= _rvScrollGuardUntil && Date.now() >= _rvDetailGuardUntil) {
      rvUserScrolled = true;
    }
  }
}, { capture: true, passive: true });
function rvCards(box) {
  return box.querySelectorAll('.concept-card[data-concept-id],.concept-slot[data-concept-id],.question-item[data-qid],.terminology-item[data-qid]');
}
function rvId(el) { return el.dataset.conceptId || el.dataset.qid; }
function rvLine(box) {
  const head = box.querySelector('.main-header');
  const top = box.getBoundingClientRect().top + box.clientTop;
  return head && getComputedStyle(head).position === 'sticky' ? top + head.offsetHeight : top;
}
function rvAnchor(box, preferredCard) {
  if (!box) return null;
  if (preferredCard) return rvViewportAnchor(box, preferredCard, true);
  /* 知识卡模式下，若当前选中的知识卡仍在可视区域内，优先以该选中卡作为锚点，避免微调滚轮冲掉选中卡 */
  if (state.sidebarMode === 'knowledge' && state.selectedDetail && state.selectedDetail.type === 'concept') {
    const selEl = box.querySelector('.concept-card[data-concept-id="' + state.selectedDetail.id + '"], .concept-slot[data-concept-id="' + state.selectedDetail.id + '"]');
    if (selEl) {
      const br = box.getBoundingClientRect();
      const sr = selEl.getBoundingClientRect();
      const line = rvLine(box);
      if (sr.bottom > line + 8 && sr.top < br.bottom - 8) {
        return rvViewportAnchor(box, selEl, true);
      }
    }
  }
  if (!box.scrollTop) return null;
  const line = rvLine(box), cards = rvCards(box);
  /* 兼容桌面多列网格：不能只靠二分假设每行唯一，先找到第一个下边缘在可视区内的卡片 */
  let pick = null;
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i].getBoundingClientRect();
    if (r.bottom > line + 8) { pick = cards[i]; break; }
  }
  if (!pick) return null;
  return rvViewportAnchor(box, pick, false);
}
function rvViewportAnchor(box, card, isExplicit) {
  const line = rvLine(box), br = box.getBoundingClientRect(), rect = card.getBoundingClientRect();
  const availH = Math.max(120, br.bottom - line);
  const rawOff = (rect.top - line) / availH;
  return {
    id: rvId(card),
    explicit: !!isExplicit,
    fraction: (line - rect.top) / Math.max(1, rect.height),
    viewportOffset: Math.max(0, Math.min(0.75, Math.round(rawOff * 1000) / 1000)),
    width: box.clientWidth,
    height: box.clientHeight
  };
}
function hydrateConceptSlotIfNeeded(slotEl) {
  if (!slotEl || !slotEl.classList || !slotEl.classList.contains('concept-slot')) return slotEl;
  const cid = slotEl.dataset.conceptId;
  const concept = typeof getConceptById === 'function' ? getConceptById(cid) : null;
  if (!concept) return slotEl;
  const tmp = document.createElement('div');
  tmp.innerHTML = buildConceptListHtml([concept]);
  const hydrated = tmp.firstElementChild && tmp.firstElementChild.firstElementChild;
  if (hydrated) {
    slotEl.replaceWith(hydrated);
    return hydrated;
  }
  return slotEl;
}
function restoreMainScrollForView(viewKey) {
  const seq = ++_mainRestoreSeq, saved = getSavedMainScroll(viewKey) || { m: 0, w: 0, ratio: null, n: 0, t: 0, dev: '' }, box = dom.mainContent;
  rvPending = false;
  const hasSelectedConcept = (state.sidebarMode === 'knowledge' && state.selectedDetail && state.selectedDetail.type === 'concept' && !!state.selectedDetail.id);
  if (!box || (!saved.anchor && !saved.m && !saved.w && saved.ratio === null && !hasSelectedConcept)) {
    if (_lastMainViewKey !== viewKey || !rvBooting) resetMainScrollTop();
    return false;
  }

  /* 第一铁律：跨端/重载永远以「卡片 ID」优先定位，保证目标卡片 100% 在当前屏幕可见，绝不盲用另一端的像素 scrollTop！ */
  let anchor = saved.anchor || null;
  if (hasSelectedConcept) {
    const selId = String(state.selectedDetail.id);
    const hasSelInView = !!Array.from(rvCards(box)).find(function (el) { return rvId(el) === selId; });
    if (hasSelInView) {
      let progUpdatedAt = 0;
      try {
        const pr = JSON.parse(localStorage.getItem(STORAGE_PROGRESS) || 'null');
        progUpdatedAt = (pr && typeof pr.updatedAt === 'number') ? pr.updatedAt : 0;
      } catch (e) {}
      const sameDevice = !!(saved.dev && typeof _rvSyncClientId !== 'undefined' && saved.dev === _rvSyncClientId);
      const isCrossDeviceOrNewerSelection = !sameDevice || progUpdatedAt >= (saved.t || 0) || !anchor || !anchor.id;
      if (anchor && String(anchor.id) === selId) {
        /* 锚点就是当前选中卡片：直接沿用其相对视口偏移 */
      } else if (isCrossDeviceOrNewerSelection) {
        /* 跨端打开（如电脑点地西泮→手机打开）或选中卡时间更新：强制优先锁死该选中卡片！ */
        anchor = {
          id: selId,
          explicit: true,
          viewportOffset: (anchor && Number.isFinite(anchor.viewportOffset)) ? anchor.viewportOffset : 0.22
        };
      }
    }
  }

  const lazy = state.sidebarMode === 'question' && _qLazyState;
  const index = (lazy && anchor && anchor.id) ? lazy.list.findIndex(function (q) { return String(q.id) === String(anchor.id); }) : -1;
  const target = index >= 0 ? index + 5 : saved.n;
  rvPending = true;
  let corrections = 0;
  function step() {
    if (seq !== _mainRestoreSeq) return;
    if (viewKey !== getCurrentMainViewKey()) { rvPending = false; return; }
    markMainScrollProgrammatic(160);
    if (lazy && lazy === _qLazyState && lazy.rendered < lazy.list.length &&
        (lazy.rendered < target || (index < 0 && saved.m > 0 && box.scrollHeight < saved.m + box.clientHeight))) {
      const prev = lazy.rendered;
      appendMoreQuestions();
      if (lazy.rendered > prev) { requestAnimationFrame(step); return; }
    }
    let card = (anchor && anchor.id) ? Array.from(rvCards(box)).find(function (el) { return rvId(el) === String(anchor.id); }) : null;
    if (card) {
      card = hydrateConceptSlotIfNeeded(card);
      const br = box.getBoundingClientRect();
      const line = rvLine(box);
      const r = card.getBoundingClientRect();
      const availH = Math.max(120, br.bottom - line);
      let desiredOffsetPx;
      if (anchor.nearest) {
        desiredOffsetPx = Math.max(12, Math.min(availH - r.height - 16, r.top - line));
      } else {
        const offRatio = Number.isFinite(anchor.viewportOffset) ? anchor.viewportOffset : 0.22;
        const maxTopPx = Math.max(12, availH - Math.min(r.height, availH * 0.72) - 16);
        desiredOffsetPx = Math.max(12, Math.min(maxTopPx, offRatio * availH));
      }
      const delta = r.top - (line + desiredOffsetPx);
      if (Math.abs(delta) > 0.75) box.scrollTop += delta;
      /* 再次校核：确保目标卡片顶底完全处于可视区，绝不因极端容器高度被挤出屏幕 */
      const r2 = card.getBoundingClientRect();
      if (r2.top < line + 4) {
        box.scrollTop -= (line + 12 - r2.top);
      } else if (r2.bottom > br.bottom - 4 && r2.height < availH - 8) {
        box.scrollTop += (r2.bottom - (br.bottom - 12));
      }
      if (lazy && ++corrections < 2 && Math.abs(delta) > 2) {
        requestAnimationFrame(step); return;
      }
    } else {
      /* 找不到具体锚点卡片时：若跨屏宽度差异较大，按滚动条相对比例 ratio 定位，避免把 PC 像素硬套到长很多倍的手机列表 */
      const sameWidth = anchor && anchor.width && Math.abs(anchor.width - box.clientWidth) < 120;
      const maxScroll = Math.max(0, box.scrollHeight - box.clientHeight);
      if (!sameWidth && saved.ratio !== null && maxScroll > 0) {
        box.scrollTop = Math.round(saved.ratio * maxScroll);
      } else {
        box.scrollTop = saved.m;
        if (saved.w) window.scrollTo(0, saved.w);
      }
    }
    rvPending = false;
  }
  requestAnimationFrame(step);
  return true;
}
function rvResumeRemote(before, input) {
  if (input!==rvInput || rvUserScrolled || document.hidden || state.searchQuery) return;
  const after=rvSnapshot();
  if (before===after && localStorage.getItem(STORAGE_PROGRESS) === rvAppliedProgress) return;
  rvApplying=true;
  try {
    const old=getCurrentMainViewKey(), selected=JSON.stringify(state.selectedDetail);
    const prior=JSON.parse(before);
    loadProgress();
    rvAppliedProgress=localStorage.getItem(STORAGE_PROGRESS);
    if (old!==getCurrentMainViewKey()) {
      syncModeToggleUI();
      renderAll();
      if (!state.selectedDetail && _lastDetailKey) renderDetailPanel();
      if (dom.btnFavorites) dom.btnFavorites.classList.toggle('active',!!state.showFavoritesOnly);
    }
    else {
      const selChanged = selected !== JSON.stringify(state.selectedDetail);
      if (selChanged) renderDetailPanel();
      if (selChanged || JSON.stringify(prior[1]) !== JSON.stringify(getSavedMainScroll(old))) {
        restoreMainScrollForView(old);
      }
    }
    if(state.selectedDetail && prior[2]!==getSavedDetailScroll(_lastDetailKey)) restoreDetailScrollForKey(_lastDetailKey);
  } finally { rvApplying=false; }
}
function rvSnapshot() {
  return JSON.stringify([localStorage.getItem(STORAGE_PROGRESS),getSavedMainScroll(getCurrentMainViewKey()),
    _lastDetailKey && getSavedDetailScroll(_lastDetailKey)]);
}


function renderMain() {
  const prevViewKey = _lastMainViewKey;
  const nextViewKey = getCurrentMainViewKey();
  const isFirstRender = (prevViewKey === null);
  const viewChanged = (!isFirstRender && prevViewKey !== nextViewKey);
  /* 切换视角前，先将上一个视图的真实滚动进度独立落盘，绝不互相覆盖 */
  if (viewChanged && typeof saveMainScrollForView === 'function') {
    saveMainScrollForView(prevViewKey, { force: true, silentSync: true });
  }
  _lastMainViewKey = nextViewKey;
  if (viewChanged) {
    if (typeof window !== 'undefined' && typeof window.__rvCancelPosRestore === 'function') {
      window.__rvCancelPosRestore();
    }
  }
  if (state.sidebarMode !== 'knowledge') cancelKnowledgeTransition();
  if (state.sidebarMode === 'creative' && window.RV_KIT && typeof window.RV_KIT._renderActiveTab === 'function') {
    if (window.RV_KIT._renderActiveTab()) {
      if (isFirstRender || viewChanged) restoreMainScrollForView(nextViewKey);
      return;
    }
    state.sidebarMode = 'knowledge';
  }
  if (state.sidebarMode === 'knowledge') {
    renderMainKnowledge({ restoreViewKey: (isFirstRender || viewChanged) ? nextViewKey : null });
  } else {
    renderMainQuestions();
    if (isFirstRender || viewChanged) restoreMainScrollForView(nextViewKey);
  }
}
function knowledgeTitleText() {
  const activeCat = state.activeCategoryId ? getCategoryById(state.activeCategoryId) : null;
  return activeCat ? activeCat.name : (state.showFavoritesOnly ? '⭐ 收藏的知识点' : (state.searchQuery ? '🔍 搜索结果' : '全部知识点'));
}
function buildConceptListHtml(concepts, lazy) {
  if (concepts.length === 0) {
    return '<div class="empty-state"><div class="empty-state-icon">🔬</div><div class="empty-state-text">没有找到匹配的知识点</div></div>';
  }
  let html = '<div class="concept-grid">';
  for (const [index,c] of concepts.entries()) {
    if (lazy && index>=12 && (!state.selectedDetail || String(state.selectedDetail.id)!==String(c.id))) {
      html += '<div class="concept-slot" data-concept-id="'+c.id+'" aria-hidden="true"></div>';
      continue;
    }
    const isFav = isFavorite('concept_' + c.id);
    const favClass = isFav ? 'favorited' : '';
    const masterClass = c.mastery === '掌握' ? ' is-master' : (c.mastery === '熟悉' ? ' is-familiar' : (c.mastery === '了解' ? ' is-understand' : ''));
    const keyClass = c.isKey ? ' is-key' : '';
    const selClass = (state.selectedDetail && state.selectedDetail.type === 'concept' && String(state.selectedDetail.id) === String(c.id)) ? ' is-selected' : '';
    const badgeClass = c.mastery === '掌握' ? 'badge-master' : (c.mastery === '熟悉' ? 'badge-familiar' : 'badge-understand');
    html += '<div class="concept-card' + masterClass + keyClass + selClass + '" data-concept-id="' + c.id + '"' + (selClass ? ' aria-current="true"' : '') + '>';
    html += '<div class="concept-card-header"><div class="concept-card-title">' + c.title + '</div><span class="concept-card-badge ' + badgeClass + '">' + c.mastery + '</span></div>';
    html += '<div class="concept-card-summary">' + c.summary + '</div>';
    html += '<div class="concept-card-footer">';
    html += '<div class="concept-card-tags">' + (c.tags || []).slice(0, 4).map(t => '<span class="concept-card-tag">' + t + '</span>').join('') + '</div>';
    html += '<button type="button" class="concept-card-star ' + favClass + '" data-star-concept="' + c.id + '" title="' + (isFav ? '取消收藏' : '收藏') + '" aria-label="收藏" aria-pressed="' + (isFav ? 'true' : 'false') + '">★</button>';
    html += '</div></div>';
  }
  html += '</div>';
  return html;
}
function mountLazyConceptCards(concepts) {
  const box=dom.mainContent, grid=box.querySelector('.concept-grid');
  if (!grid || typeof IntersectionObserver!=='function') return;
  const lookup=new Map(concepts.map(c=>[String(c.id),c]));
  const pending=new Set();
  let scheduled=false;
  const observer=new IntersectionObserver(entries=>{
    if (!grid.isConnected) {observer.disconnect();return;}
    for (const entry of entries) if(entry.isIntersecting) pending.add(entry.target);
    if (!scheduled && pending.size) {scheduled=true;requestAnimationFrame(hydrate);}
  },{root:box, rootMargin:'240px 0px'});
  function hydrate(){
    scheduled=false;
    if(!grid.isConnected){observer.disconnect();return;}
    let count=0;
    for (const slot of pending){
      pending.delete(slot);observer.unobserve(slot);
      const concept=lookup.get(slot.dataset.conceptId);
      if(concept && slot.isConnected){
        const container=document.createElement('div');
        container.innerHTML=buildConceptListHtml([concept]);
        slot.replaceWith(container.firstElementChild.firstElementChild);
      }
      if(++count===8)break;
    }
    if(pending.size){scheduled=true;requestAnimationFrame(hydrate);}
  }
  grid.querySelectorAll('.concept-slot').forEach(slot=>observer.observe(slot));
}
function syncMasteryPill() {
  const rail = dom.mainContent && dom.mainContent.querySelector('.mastery-filters');
  if (!rail) return;
  let pill = rail.querySelector('.mastery-pill');
  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'mastery-pill';
    pill.setAttribute('aria-hidden', 'true');
    rail.appendChild(pill);
  }
  const active = rail.querySelector('.mastery-tag.active');
  if (!active) {
    pill.style.opacity = '0';
    return;
  }
  pill.style.opacity = '1';
  pill.style.width = active.offsetWidth + 'px';
  pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
}
function syncMasteryFilterUI() {
  const rail = dom.mainContent && dom.mainContent.querySelector('.mastery-filters');
  if (!rail) return;
  rail.querySelectorAll('.mastery-tag').forEach(function (btn) {
    const v = btn.dataset.mastery || '';
    const active = state.masteryFilter ? v === state.masteryFilter : v === '';
    btn.classList.toggle('active', active);
  });
  requestAnimationFrame(syncMasteryPill);
}
let knowledgeTransitionLock = false;
let knowledgeAnimToken = 0;
let knowledgeAnimTimer = null;
function cancelKnowledgeTransition() {
  knowledgeAnimToken++;
  if (knowledgeAnimTimer) {
    clearTimeout(knowledgeAnimTimer);
    knowledgeAnimTimer = null;
  }
  knowledgeTransitionLock = false;
}
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function transitionKnowledgeList(concepts, restoreViewKey) {
  const root = dom.mainContent;
  if (!root || state.sidebarMode !== 'knowledge') return;
  if (knowledgeAnimTimer) {
    clearTimeout(knowledgeAnimTimer);
    knowledgeAnimTimer = null;
  }
  const token = ++knowledgeAnimToken;
  const title = root.querySelector('.main-title');
  const sub = root.querySelector('.main-subtitle');
  if (title) title.textContent = knowledgeTitleText();
  if (sub) sub.textContent = '共 ' + concepts.length + ' 个知识点';
  syncMasteryFilterUI();

  const oldGrid = root.querySelector('.concept-grid');
  const oldEmpty = root.querySelector('.empty-state');
  const leavers = oldGrid
    ? Array.prototype.slice.call(oldGrid.querySelectorAll('.concept-card'))
    : (oldEmpty ? [oldEmpty] : []);

  const applyNew = function () {
    /* 异步回调防串页：模式已切换或有更新渲染到来时立刻中止，绝不往题目/实验室视图 append 知识卡 */
    if (token !== knowledgeAnimToken || state.sidebarMode !== 'knowledge') {
      knowledgeTransitionLock = false;
      return;
    }
    if (oldGrid && oldGrid.parentNode) oldGrid.remove();
    if (oldEmpty && oldEmpty.parentNode) oldEmpty.remove();
    const wrap = document.createElement('div');
    wrap.innerHTML = buildConceptListHtml(getFilteredConcepts());
    const node = wrap.firstElementChild;
    if (node) {
      if (node.classList.contains('concept-grid')) {
        Array.prototype.forEach.call(node.querySelectorAll('.concept-card'), function (card, i) {
          card.classList.add('is-entering');
          card.style.animationDelay = (Math.min(i, 12) * 25) + 'ms';
        });
      } else {
        node.classList.add('is-entering');
      }
      root.appendChild(node);
    }
    if (restoreViewKey) restoreMainScrollForView(restoreViewKey);
    knowledgeTransitionLock = false;
  };

  if (!leavers.length || prefersReducedMotion()) {
    applyNew();
    return;
  }

  knowledgeTransitionLock = true;
  leavers.forEach(function (el) { el.classList.add('is-leaving'); });
  let done = false;
  const finish = function () {
    if (done) return;
    done = true;
    knowledgeAnimTimer = null;
    applyNew();
  };
  knowledgeAnimTimer = setTimeout(finish, 300);
  leavers[0].addEventListener('transitionend', function onEnd(e) {
    if (e.target !== leavers[0] || (e.propertyName && e.propertyName !== 'opacity')) return;
    if (knowledgeAnimTimer) {
      clearTimeout(knowledgeAnimTimer);
      knowledgeAnimTimer = null;
    }
    leavers[0].removeEventListener('transitionend', onEnd);
    finish();
  });
}
function renderMainKnowledge(opts) {
  opts = opts || {};
  const concepts = getFilteredConcepts();
  const headerEl = dom.mainContent && dom.mainContent.querySelector('.main-header');
  const hasShell = !!(headerEl && headerEl.querySelector('.mastery-filters'));
  const canAnimate = !rvApplying && opts.animate !== false && hasShell;
  const restoreVk = opts.restoreViewKey || (opts.resetScroll ? getCurrentMainViewKey() : null);
  if (canAnimate) {
    transitionKnowledgeList(concepts, restoreVk);
    return;
  }
  let html = '';
  html += '<div class="main-header">';
  html += '<div>';
  html += '<div class="main-title">' + knowledgeTitleText() + '</div>';
  html += '<div class="main-subtitle">共 ' + concepts.length + ' 个知识点</div>';
  html += '</div><div class="mastery-filters">';
  const masteryOptions = [
    { value: null, label: '全部' },
    { value: '掌握', label: '掌握', cls: 'mastery-zhangwo' },
    { value: '熟悉', label: '熟悉', cls: 'mastery-shuxi' },
    { value: '了解', label: '了解', cls: 'mastery-lejie' },
  ];
  for (const opt of masteryOptions) {
    const isActive = state.masteryFilter === opt.value;
    html += '<button class="mastery-tag ' + (opt.cls || '') + ' ' + (isActive ? 'active' : '') + '" data-mastery="' + (opt.value || '') + '">' + opt.label + '</button>';
  }
  html += '</div></div>';
  const lazy=typeof IntersectionObserver==='function' && concepts.length>40;
  html += buildConceptListHtml(concepts,lazy);
  if (typeof markMainScrollProgrammatic === 'function') markMainScrollProgrammatic(220);
  dom.mainContent.innerHTML = html;
  if (restoreVk) restoreMainScrollForView(restoreVk);
  if(lazy) mountLazyConceptCards(concepts);
  requestAnimationFrame(function () {
    syncMasteryPill();
    if (opts.enter !== false && !restoreVk) {
      dom.mainContent.querySelectorAll('.concept-card, .empty-state').forEach(function (el, i) {
        el.classList.add('is-entering');
        if (el.classList.contains('concept-card')) {
          el.style.animationDelay = (Math.min(i, 12) * 25) + 'ms';
        }
      });
    }
  });
}
var _qLazyState = null;
var _qLazyObserver = null;

function _disconnectQuestionLazy() {
  if (_qLazyObserver) {
    try { _qLazyObserver.disconnect(); } catch (e) {}
    _qLazyObserver = null;
  }
  _qLazyState = null;
}

function buildQuestionCardHtml(q, i, activeType) {
  const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const qtype = q._type || (activeType === 'all' ? 'choice' : activeType);
  const chapName = getQuestionChapterName(q);
  const qFav = isFavorite('q_' + q.id);
  const qDone = isQuestionDone(q.id);
  const isReal = !!q._isReal;
  const customTags = getQuestionTags(q).filter(function (tg) { return tg !== '真题' && tg !== '练习'; });
  const metaHead = '<div class="qcard-meta">'
    + '<div class="qcard-meta-tags">'
    + '<span class="qcard-type-tag">' + (QUESTION_TYPE_LABEL[qtype] || qtype) + '</span>'
    + (chapName ? '<span class="qcard-chap-tag">' + chapName + '</span>' : '')
    + customTags.map(function (tg) { return '<span class="qcard-custom-tag">' + tg + '</span>'; }).join('')
    + '</div>'
    + '<button type="button" class="concept-card-star qcard-star ' + (qFav ? 'favorited' : '') + '" data-star-question="' + q.id + '" title="' + (qFav ? '取消收藏本题' : '收藏本题') + '" aria-label="收藏本题" aria-pressed="' + (qFav ? 'true' : 'false') + '">★</button>'
    + '</div>';
  const rmBtn = activeType === 'wrongbook'
    ? '<button type="button" class="btn-wb-remove" onclick="event.stopPropagation();removeFromWrongBook(\'' + q.id + '\');renderMain();">✕ 从错题本移除</button>' : '';
  const realPrefix = isReal ? '<span class="qstem-real-badge">【真题】</span>' : '';
  const cardFlags = (isReal ? ' is-real-item' : '') + (qDone ? ' is-done' : '');
  let html = '';

  if (qtype === 'choice') {
    const aIdx = (typeof q.answer === 'number' && q.answer >= 0 && q.answer < (q.options || []).length) ? q.answer : 0;
    const _hasChem = questionHasSvgOptions(q);
    html += '<div class="question-item' + cardFlags + '" data-qid="' + q.id + '" data-qtype="choice">';
    html += metaHead;
    html += '<div class="question-stem">' + realPrefix + '<span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '</div>';
    html += '<div class="question-options' + (_hasChem ? ' chem-options' : '') + '">';
    for (let j = 0; j < (q.options || []).length; j++) {
      html += '<span class="question-option' + (optionHasSvg(q, j) ? ' chem-option' : '') + '" data-opt="' + j + '">' + renderOptionContent(q, j, labels) + '</span>';
    }
    html += '</div>';
    html += '<div class="question-answer-reveal"><strong>答案：' + answerOptionText(q, aIdx, labels) + '</strong>' + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
    html += rmBtn;
    html += '</div>';
  } else if (qtype === 'truefalse') {
    html += '<div class="question-item' + cardFlags + '" data-qid="' + q.id + '" data-qtype="truefalse">';
    html += metaHead;
    html += '<div class="question-stem">' + realPrefix + '<span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '</div>';
    html += '<div class="question-tf">';
    html += '<button class="question-tf-btn tf-true" data-opt="0">✓ 正确</button>';
    html += '<button class="question-tf-btn tf-false" data-opt="1">✗ 错误</button>';
    html += '</div>';
    html += '<div class="question-answer-reveal"><strong>答案：' + tfAnswerLabel(q.answer) + '</strong>' + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
    html += rmBtn;
    html += '</div>';
  } else if (qtype === 'terminology') {
    var termMain = q.fullAnswer || q.answer || '';
    var termExtraExp = (q.explanation && q.explanation.trim() && q.explanation.trim() !== termMain.trim()) ? formatExplanation(q.explanation) : '';
    html += '<div class="terminology-item' + cardFlags + '" data-qid="' + q.id + '" data-qtype="terminology">';
    html += metaHead;
    html += '<div class="terminology-term">' + realPrefix + '📖 <span class="question-number">' + (i + 1) + '.</span> ' + (q.term || q.stem || '术语') + '</div>';
    html += '<div class="terminology-hint">👆 点击显示答案与解析</div>';
    html += '<div class="terminology-answer">' + formatTermAnswer(termMain || q.explanation) + termExtraExp + '</div>';
    html += rmBtn;
    html += '</div>';
  } else if (qtype === 'fill') {
    html += '<div class="terminology-item' + cardFlags + '" data-qid="' + q.id + '" data-qtype="fill">';
    html += metaHead;
    html += '<div class="terminology-term">' + realPrefix + '✍️ <span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '</div>';
    html += '<div class="terminology-hint">👆 点击显示答案与解析</div>';
    html += '<div class="terminology-answer"><strong>答案：</strong>' + formatMultilineAnswer(q.answer || '') + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
    html += rmBtn;
    html += '</div>';
  } else if (qtype === 'essay') {
    html += '<div class="terminology-item' + cardFlags + '" data-qid="' + q.id + '" data-qtype="essay">';
    html += metaHead;
    html += '<div class="terminology-term">' + realPrefix + '📝 <span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '</div>';
    html += '<div class="terminology-hint">👆 点击显示答案要点与解析</div>';
    html += '<div class="terminology-answer"><strong>答案要点：</strong><div class="essay-answer-body">' + formatMultilineAnswer(q.answer || '') + '</div>' + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
    html += rmBtn;
    html += '</div>';
  } else if (qtype === 'multi') {
    const _hasChemM = questionHasSvgOptions(q);
    html += '<div class="question-item' + cardFlags + '" data-qid="' + q.id + '" data-qtype="multi">';
    html += metaHead;
    html += '<div class="question-stem">' + realPrefix + '<span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '<span style="font-size:.7rem;color:var(--text-muted);margin-left:6px;">（多选）</span></div>';
    html += '<div class="question-options multi-opts' + (_hasChemM ? ' chem-options' : '') + '">';
    for (let j = 0; j < (q.options || []).length; j++) {
      html += '<label class="multi-opt' + (optionHasSvg(q, j) ? ' chem-option' : '') + '"><input type="checkbox" value="' + j + '"><span>' + renderOptionContent(q, j, labels) + '</span></label>';
    }
    html += '</div>';
    html += '<div class="quiz-actions"><button class="btn-secondary btn-check-multi" data-qid="' + q.id + '">✅ 提交答案</button><span class="multi-result-tip"></span></div>';
    const ansArr = Array.isArray(q.answer) ? q.answer : [];
    const ansText = ansArr.map(function (a) { return answerOptionText(q, a, labels); }).join('、');
    html += '<div class="question-answer-reveal"><strong>答案：</strong>' + ansText + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
    html += rmBtn;
    html += '</div>';
  }
  return html;
}

function appendMoreQuestions() {
  if (!_qLazyState) return;
  const st = _qLazyState;
  if (st.rendered >= st.list.length) return;
  const listEl = document.getElementById('questionListMount');
  const sentinel = document.getElementById('qLoadMoreSentinel');
  if (!listEl) return;
  const nextEnd = Math.min(st.list.length, st.rendered + st.batchSize);
  let chunk = '';
  for (let i = st.rendered; i < nextEnd; i++) {
    chunk += buildQuestionCardHtml(st.list[i], i, st.activeType);
  }
  st.rendered = nextEnd;
  listEl.insertAdjacentHTML('beforeend', chunk);
  if (sentinel) {
    if (st.rendered >= st.list.length) {
      sentinel.innerHTML = '<span class="q-load-done">已加载全部 ' + st.list.length + ' 题</span>';
      if (_qLazyObserver) { try { _qLazyObserver.disconnect(); } catch (e) {} _qLazyObserver = null; }
    } else {
      sentinel.innerHTML = '<button type="button" class="q-load-more-btn" id="btnLoadMoreQ">加载更多（已显示 ' + st.rendered + ' / ' + st.list.length + ' 题）</button>';
      var b = document.getElementById('btnLoadMoreQ');
      if (b) b.onclick = appendMoreQuestions;
    }
  }
}

function renderMainQuestions() {
  cancelKnowledgeTransition();
  _disconnectQuestionLazy();
  let questions, mainTitle;
  const activeChapId = state.activeQuestionChapterId || null;
  const activeChap = activeChapId ? getCategoryById(activeChapId) : null;
  const activeType = state.questionTab || 'all';
  const activeSrc = state.questionSourceFilter || 'all';
  const hasReal = hasAnyRealQuestions();

  if (activeType === 'wrongbook') {
    questions = getWrongBookQuestions();
    mainTitle = '错题本';
  } else {
    questions = getFilteredQuestions(activeType, activeChapId, activeSrc);
    const typeName = activeType === 'all' ? '' : (QUESTION_TYPE_LABEL[activeType] || '题目');
    const srcName = activeSrc === 'real' ? '⭐ 历年真题' : (activeSrc === 'practice' ? '练习题' : '');
    if (activeChap) {
      mainTitle = activeChap.name + (srcName ? ' · ' + srcName : '') + (typeName ? ' · ' + typeName : '');
    } else if (srcName) {
      mainTitle = srcName + (typeName ? ' · ' + typeName : '');
    } else {
      mainTitle = typeName || '全部题目';
    }
  }

  let html = '';
  html += '<div class="question-list-header">';
  html += '<div class="question-header-top">';
  html += '<div><div class="main-title">' + mainTitle + '</div>';
  const wbCount = state.wrongBook.length;
  html += '<div class="question-stats">共 <span>' + questions.length + '</span> 题';
  if (activeType !== 'wrongbook' && questions.length > 0) {
    if (activeChap) {
      html += ' <button type="button" class="btn-chap-quiz" data-quiz-chap="' + activeChap.id + '" data-quiz-src="' + activeSrc + '">⚡ 刷本章' + (activeSrc === 'real' ? '真题' : '习题') + '</button>';
    } else if (activeSrc === 'real') {
      html += ' <button type="button" class="btn-chap-quiz" data-quiz-real="1">⚡ 刷历年真题</button>';
    }
  }
  if (activeType === 'wrongbook' && wbCount > 0) {
    html += ' <button type="button" class="btn-chap-quiz" data-quiz-wrong="1">⚡ 重刷错题</button>';
    html += ' <button type="button" class="btn-wb-clear" onclick="clearWrongBook()">清空错题本</button>';
  }
  html += '</div></div>';

  /* 来源筛选（含真题时出现）+ 题型快捷筛选胶囊条 */
  if (activeType !== 'wrongbook') {
    if (hasReal) {
      const chapAll = getFilteredQuestions('all', activeChapId, 'all');
      const rCnt = chapAll.filter(function (q) { return !!q._isReal; }).length;
      const pCnt = chapAll.length - rCnt;
      html += '<div class="qsource-filter-bar">';
      html += '<button type="button" class="qsource-pill ' + (activeSrc === 'all' ? 'active' : '') + '" data-qsource-filter="all">全部 <span class="qtype-pill-num">' + chapAll.length + '</span></button>';
      html += '<button type="button" class="qsource-pill is-real-pill ' + (activeSrc === 'real' ? 'active' : '') + '" data-qsource-filter="real">⭐ 真题 <span class="qtype-pill-num">' + rCnt + '</span></button>';
      html += '<button type="button" class="qsource-pill ' + (activeSrc === 'practice' ? 'active' : '') + '" data-qsource-filter="practice">练习题 <span class="qtype-pill-num">' + pCnt + '</span></button>';
      html += '</div>';
    }
    const scopeAll = getFilteredQuestions('all', activeChapId, activeSrc);
    const typeCounts = {};
    for (let i = 0; i < scopeAll.length; i++) {
      typeCounts[scopeAll[i]._type] = (typeCounts[scopeAll[i]._type] || 0) + 1;
    }
    html += '<div class="qtype-filter-bar">';
    html += '<button type="button" class="qtype-pill ' + (activeType === 'all' ? 'active' : '') + '" data-qfilter-type="all">全部题型 <span class="qtype-pill-num">' + scopeAll.length + '</span></button>';
    for (const t of QUESTION_TYPE_ORDER) {
      const cnt = typeCounts[t] || 0;
      if (!cnt) continue;
      html += '<button type="button" class="qtype-pill ' + (activeType === t ? 'active' : '') + '" data-qfilter-type="' + t + '">' + (QUESTION_TYPE_LABEL[t] || t) + ' <span class="qtype-pill-num">' + cnt + '</span></button>';
    }
    html += '</div>';
  }
  html += '</div></div>';

  if (questions.length === 0) {
    var _wbEmptyTip = '错题本为空，刷题后错题会自动收集到这里';
    if (activeType === 'wrongbook' && state.wrongPrunedCount > 0) {
      _wbEmptyTip = '原有 ' + state.wrongPrunedCount + ' 条错题记录对应的题目已不在当前题库（题库重建过），已自动清理';
    }
    html += '<div class="empty-state"><div class="empty-state-icon">' + (activeType === 'wrongbook' ? '📕' : '📝') + '</div><div class="empty-state-text">' + (activeType === 'wrongbook' ? _wbEmptyTip : '当前条件下暂无匹配的题目') + '</div></div>';
    dom.mainContent.innerHTML = html;
    return;
  }

  /* 按需分批懒加载：首屏仅渲染前 25 题，滚动接近底部自动无缝追加，彻底消除大题库首屏卡顿 */
  const BATCH_SIZE = 25;
  const initCount = Math.min(questions.length, BATCH_SIZE);
  html += '<div id="questionListMount">';
  for (let i = 0; i < initCount; i++) {
    html += buildQuestionCardHtml(questions[i], i, activeType);
  }
  html += '</div>';
  if (questions.length > initCount) {
    html += '<div class="q-load-more" id="qLoadMoreSentinel"><button type="button" class="q-load-more-btn" id="btnLoadMoreQ">加载更多（已显示 ' + initCount + ' / ' + questions.length + ' 题）</button></div>';
  }
  if (typeof markMainScrollProgrammatic === 'function') markMainScrollProgrammatic(220);
  dom.mainContent.innerHTML = html;

  if (questions.length > initCount) {
    _qLazyState = { list: questions, rendered: initCount, batchSize: BATCH_SIZE, activeType: activeType };
    const btn = document.getElementById('btnLoadMoreQ');
    if (btn) btn.onclick = appendMoreQuestions;
    const sentinel = document.getElementById('qLoadMoreSentinel');
    const scrollRoot = dom.mainContent.closest ? dom.mainContent.closest('.app-main') : null;
    if (sentinel && typeof IntersectionObserver === 'function') {
      _qLazyObserver = new IntersectionObserver(function (entries) {
        for (let k = 0; k < entries.length; k++) {
          if (entries[k].isIntersecting) {
            appendMoreQuestions();
            break;
          }
        }
      }, { root: scrollRoot || null, rootMargin: '420px 0px' });
      _qLazyObserver.observe(sentinel);
    }
  }
}
