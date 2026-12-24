// ============================================================
// RENDER: MAIN CONTENT
// ============================================================
function renderMain() {
  if (state.sidebarMode !== 'knowledge') cancelKnowledgeTransition();
  if (state.sidebarMode === 'creative' && window.RV_KIT && typeof window.RV_KIT._renderActiveTab === 'function') {
    if (window.RV_KIT._renderActiveTab()) return;
    state.sidebarMode = 'knowledge';
  }
  if (state.sidebarMode === 'knowledge') { renderMainKnowledge(); }
  else { renderMainQuestions(); }
}
function knowledgeTitleText() {
  const activeCat = state.activeCategoryId ? getCategoryById(state.activeCategoryId) : null;
  return activeCat ? activeCat.name : (state.showFavoritesOnly ? '⭐ 收藏的知识点' : (state.searchQuery ? '🔍 搜索结果' : '全部知识点'));
}
function buildConceptListHtml(concepts) {
  if (concepts.length === 0) {
    return '<div class="empty-state"><div class="empty-state-icon">🔬</div><div class="empty-state-text">没有找到匹配的知识点</div></div>';
  }
  let html = '<div class="concept-grid">';
  for (const c of concepts) {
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
function transitionKnowledgeList(concepts) {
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
  const canAnimate = opts.animate !== false && hasShell;
  if (canAnimate) {
    transitionKnowledgeList(concepts);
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
  html += buildConceptListHtml(concepts);
  dom.mainContent.innerHTML = html;
  requestAnimationFrame(function () {
    syncMasteryPill();
    if (opts.enter !== false) {
      dom.mainContent.querySelectorAll('.concept-card, .empty-state').forEach(function (el, i) {
        el.classList.add('is-entering');
        if (el.classList.contains('concept-card')) {
          el.style.animationDelay = (Math.min(i, 12) * 25) + 'ms';
        }
      });
    }
  });
}
function renderMainQuestions() {
  cancelKnowledgeTransition();
  let questions, typeLabel;
  if (state.questionTab === 'wrongbook') {
    /* 覆盖全部题型：早年只遍历 choice/truefalse/terminology，多选题/填空/简答的错题永远查不到 */
    questions = getWrongBookQuestions();
    typeLabel = '错题本';
  } else {
    questions = getFilteredQuestions(state.questionTab);
    typeLabel = QUESTION_TYPE_LABEL[state.questionTab] || '题目';
  }
  let html = '';
  html += '<div class="question-list-header">';
  html += '<div class="main-title">' + typeLabel + '</div>';
  const wbCount = state.wrongBook.length;
  html += '<div class="question-stats">共 <span>' + questions.length + '</span> 题';
  if (state.questionTab === 'wrongbook' && wbCount > 0) {
    html += ' <button onclick="clearWrongBook()" style="margin-left:12px;padding:4px 12px;border:1px solid #e74c3c;color:#e74c3c;border-radius:12px;font-size:.75rem;cursor:pointer;background:none;">清空错题本</button>';
  }
  html += '</div>';
  html += '</div>';
  if (questions.length === 0) {
    var _wbEmptyTip = '错题本为空，刷题后错题会自动收集到这里';
    if (state.questionTab === 'wrongbook' && state.wrongPrunedCount > 0) {
      _wbEmptyTip = '原有 ' + state.wrongPrunedCount + ' 条错题记录对应的题目已不在当前题库（题库重建过），已自动清理';
    }
    html += '<div class="empty-state"><div class="empty-state-icon">📕</div><div class="empty-state-text">' + (state.questionTab === 'wrongbook' ? _wbEmptyTip : '没有找到匹配的题目') + '</div></div>';
  } else {
    // All question types render in the main area
    const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const qtype = q._type || state.questionTab;
      /* 错题本是混合题型清单，每条都标出来源题型，否则分不清是选择还是多选 */
      const srcTag = state.questionTab === 'wrongbook'
        ? '<span class="wrongbook-src">' + (QUESTION_TYPE_LABEL[qtype] || qtype) + '</span>' : '';
      const rmBtn = state.questionTab === 'wrongbook'
        ? '<button onclick="event.stopPropagation();removeFromWrongBook(\'' + q.id + '\');renderSidebar();renderMain();" style="margin-top:8px;padding:4px 12px;background:none;border:1px solid #e74c3c;color:#e74c3c;border-radius:12px;cursor:pointer;font-size:.75rem;">✕ 从错题本移除</button>' : '';

      if (qtype === 'choice') {
        const aIdx = (typeof q.answer === 'number' && q.answer >= 0 && q.answer < (q.options || []).length) ? q.answer : 0;
        html += '<div class="question-item" data-qid="' + q.id + '" data-qtype="choice">';
        html += '<div class="question-stem">' + srcTag + '<span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '</div>';
        html += '<div class="question-options">';
        for (let j = 0; j < (q.options || []).length; j++) {
          html += '<span class="question-option" data-opt="' + j + '">' + labels[j] + '. ' + q.options[j] + '</span>';
        }
        html += '</div>';
        html += '<div class="question-answer-reveal"><strong>答案：' + labels[aIdx] + '. ' + (q.options[aIdx] || '') + '</strong>' + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
        html += rmBtn;
        html += '</div>';
      } else if (qtype === 'truefalse') {
        html += '<div class="question-item" data-qid="' + q.id + '" data-qtype="truefalse">';
        html += '<div class="question-stem">' + srcTag + '<span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '</div>';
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
        html += '<div class="terminology-item" data-qid="' + q.id + '" data-qtype="terminology">';
        html += '<div class="terminology-term">' + srcTag + '📖 ' + (q.term || q.stem || '术语') + '</div>';
        html += '<div class="terminology-hint">👆 点击显示答案与解析</div>';
        html += '<div class="terminology-answer">' + formatTermAnswer(termMain || q.explanation) + termExtraExp + '</div>';
        html += rmBtn;
        html += '</div>';
      } else if (qtype === 'fill') {
        html += '<div class="terminology-item" data-qid="' + q.id + '" data-qtype="fill">';
        html += '<div class="terminology-term">' + srcTag + '✍️ ' + q.stem + '</div>';
        html += '<div class="terminology-hint">👆 点击显示答案与解析</div>';
        html += '<div class="terminology-answer"><strong>答案：</strong>' + formatMultilineAnswer(q.answer || '') + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
        html += rmBtn;
        html += '</div>';
      } else if (qtype === 'essay') {
        html += '<div class="terminology-item" data-qid="' + q.id + '" data-qtype="essay">';
        html += '<div class="terminology-term">' + srcTag + '📝 ' + q.stem + '</div>';
        html += '<div class="terminology-hint">👆 点击显示答案要点与解析</div>';
        html += '<div class="terminology-answer"><strong>答案要点：</strong><div class="essay-answer-body">' + formatMultilineAnswer(q.answer || '') + '</div>' + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
        html += rmBtn;
        html += '</div>';
      } else if (qtype === 'multi') {
        html += '<div class="question-item" data-qid="' + q.id + '" data-qtype="multi">';
        html += '<div class="question-stem">' + srcTag + '<span class="question-number">' + (i + 1) + '.</span> ' + q.stem + '<span style="font-size:.7rem;color:var(--text-muted);margin-left:6px;">（多选）</span></div>';
        html += '<div class="question-options multi-opts">';
        for (let j = 0; j < (q.options || []).length; j++) {
          html += '<label class="multi-opt"><input type="checkbox" value="' + j + '"><span>' + labels[j] + '. ' + q.options[j] + '</span></label>';
        }
        html += '</div>';
        html += '<div class="quiz-actions"><button class="btn-secondary btn-check-multi" data-qid="' + q.id + '">✅ 提交答案</button><span class="multi-result-tip"></span></div>';
        html += '<div class="question-answer-reveal"><strong>答案：</strong>' + (Array.isArray(q.answer) ? q.answer.map(a => labels[a] + '. ' + (q.options[a] || '')).join('、') : '') + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
        html += rmBtn;
        html += '</div>';
      }
    }
  }
  dom.mainContent.innerHTML = html;
}
