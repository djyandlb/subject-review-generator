// ============================================================
// RENDER: DETAIL PANEL
// ============================================================
function renderDetailPanel() {
  if (!state.selectedDetail) {
    dom.detailTitle.textContent = '详情';
    dom.detailBody.innerHTML = '<div class="app-detail-empty">点击知识点或题目查看详情</div>';
    if (dom.detailBadge) { dom.detailBadge.style.display = 'none'; }
    if (dom.detailStar) { dom.detailStar.style.display = 'none'; }
    if (window.innerWidth <= 1024) {
      dom.appDetail.classList.remove('show');
      dom.detailOverlay.style.display = 'none';
    }
    syncSelectedCard();
    return;
  }
  const { type, id } = state.selectedDetail;
  if (type === 'concept') {
    const concept = getConceptById(id);
    if (!concept) { closeDetail(); return; }
    dom.detailTitle.textContent = concept.title;
    if (dom.detailStar) {
      dom.detailStar.style.display = 'flex';
      dom.detailStar.dataset.starConcept = concept.id;
      const on = isFavorite('concept_' + concept.id);
      dom.detailStar.classList.toggle('favorited', on);
      dom.detailStar.classList.remove('star-pop', 'star-unpop');
      if (!dom.detailStar.classList.contains('concept-card-star')) {
        dom.detailStar.classList.add('concept-card-star');
      }
      dom.detailStar.setAttribute('aria-pressed', on ? 'true' : 'false');
      dom.detailStar.title = on ? '取消收藏' : '收藏';
    }
    const badgeClass = concept.mastery === '掌握' ? 'badge-master' : (concept.mastery === '熟悉' ? 'badge-familiar' : 'badge-understand');
    if (dom.detailBadge) {
      dom.detailBadge.className = 'concept-card-badge detail-header-badge ' + badgeClass;
      dom.detailBadge.textContent = concept.mastery || '';
      dom.detailBadge.style.display = concept.mastery ? 'inline-flex' : 'none';
    }
    let html = '';
    html += '<div style="margin-top:12px;">' + concept.content + '</div>';
    html += '<div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap;">' + (concept.tags || []).map(t => '<span class="concept-card-tag">' + t + '</span>').join('') + '</div>';
    html += '<div style="margin-top:8px;font-size:0.8rem;color:var(--text-muted);">' + concept.chapterName + ' / ' + (concept.subcategoryName || concept.subcategory || '') + '</div>';
    // Related questions
    const bank = getQuestionBank();
    let relatedQs = [];
    for (const t of QUESTION_TYPE_ORDER) {
      for (const q of (bank[t] || [])) {
        if ((q.cardId || q.relatedCardId || '') === concept.id) {
          relatedQs.push({ ...q, _type: t });
        }
      }
    }
    if (relatedQs.length > 0) {
      html += '<div class="app-detail-section"><div class="app-detail-section-title">📝 相关题目 (' + relatedQs.length + ')</div>';
      for (const rq of relatedQs.slice(0, 5)) {
        html += '<a class="detail-related-link" data-qid="' + rq.id + '" data-qtype="' + rq._type + '">' + (rq.stem || rq.term || rq.id) + '</a>';
      }
      if (relatedQs.length > 5) html += '<div style="font-size:0.75rem;color:var(--text-muted);">还有 ' + (relatedQs.length - 5) + ' 道相关题目...</div>';
      html += '</div>';
    }
    dom.detailBody.innerHTML = html;
    /* 自动美化正文原生 <table> 与首段核心界定：套用 Soft UI 样式 */
    if (typeof dom.detailBody.querySelectorAll === 'function') {
      var _firstP = dom.detailBody.querySelector('p');
      if (_firstP && /^\s*(?:概述|核心界定)\s*[：:]/.test(_firstP.textContent || '')) {
        _firstP.classList.add('detail-lead');
      }
      dom.detailBody.querySelectorAll('table').forEach(function (tbl) {
        if (tbl.classList && (tbl.classList.contains('cmp-table') || tbl.classList.contains('enh-cmp-table') || tbl.classList.contains('rv-table'))) return;
        if (tbl.closest && tbl.closest('.cmp-scroll, .enh-cmp-scroll, .rv-table-wrap, .detail-table-wrap')) return;
        if (!tbl.parentNode || typeof tbl.parentNode.insertBefore !== 'function') return;
        var wrap = document.createElement('div');
        wrap.className = 'cmp-wrap detail-table-wrap';
        var scroll = document.createElement('div');
        scroll.className = 'cmp-scroll';
        tbl.classList.add('cmp-table');
        tbl.parentNode.insertBefore(wrap, tbl);
        scroll.appendChild(tbl);
        wrap.appendChild(scroll);
      });
    }
    if (window.RV_KIT && typeof window.RV_KIT._mountDetailWidgets === 'function') { window.RV_KIT._mountDetailWidgets(concept, dom.detailBody); }
  } else if (type === 'question') {
    const bank = getQuestionBank();
    const qtype = state.selectedDetail.qtype || 'choice';
    const questions = bank[qtype] || [];
    const q = questions.find(q => q.id === id);
    if (!q) { closeDetail(); return; }
    if (dom.detailBadge) { dom.detailBadge.style.display = 'none'; }
    if (dom.detailStar) { dom.detailStar.style.display = 'none'; }
    dom.detailTitle.textContent = q.stem || q.term || '题目详情';
    const hasHistory = state.detailHistory.length > 0;
    let html = '';
    if (qtype === 'choice') {
      const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      html += '<p style="font-weight:600;margin-bottom:10px;">' + q.stem + '</p>';
      for (let j = 0; j < (q.options || []).length; j++) {
        const correct = j === q.answer;
        html += '<div class="quiz-opt-review' + (correct ? ' is-correct' : '') + '">' + labels[j] + '. ' + q.options[j] + (correct ? ' ✓' : '') + '</div>';
      }
      html += '<div class="app-detail-section"><div class="app-detail-section-title">📖 解析</div>' + (q.explanation ? formatExplanation(q.explanation) : '<p style="font-size:0.86rem;color:var(--text-muted);">暂无解析</p>') + '</div>';
    } else if (qtype === 'truefalse') {
      html += '<p style="font-weight:600;margin-bottom:10px;">' + q.stem + '</p>';
      html += '<p style="color:' + (tfAnswerIsTrue(q.answer) ? 'var(--color-correct)' : 'var(--color-wrong)') + ';font-weight:700;font-size:1.1rem;">答案：' + tfAnswerLabel(q.answer) + '</p>';
      html += '<div class="app-detail-section"><div class="app-detail-section-title">📖 解析</div>' + (q.explanation ? formatExplanation(q.explanation) : '<p style="font-size:0.86rem;color:var(--text-muted);">暂无解析</p>') + '</div>';
    } else if (qtype === 'multi') {
      const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const ansArr = Array.isArray(q.answer) ? q.answer : [];
      html += '<p style="font-weight:600;margin-bottom:10px;">' + q.stem + '</p>';
      for (let j = 0; j < (q.options || []).length; j++) {
        const correct = ansArr.indexOf(j) >= 0;
        html += '<div class="quiz-opt-review' + (correct ? ' is-correct' : '') + '">' + labels[j] + '. ' + q.options[j] + (correct ? ' ✓' : '') + '</div>';
      }
      html += '<div class="app-detail-section"><div class="app-detail-section-title">📖 解析</div>' + (q.explanation ? formatExplanation(q.explanation) : '<p style="font-size:0.86rem;color:var(--text-muted);">暂无解析</p>') + '</div>';
    } else if (qtype === 'fill') {
      html += '<p style="font-weight:600;margin-bottom:10px;">' + q.stem + '</p>';
      html += '<div class="app-detail-section"><div class="app-detail-section-title">✍️ 参考答案</div><p style="font-weight:600;color:var(--color-primary);">' + formatMultilineAnswer(q.answer || '') + '</p></div>';
      if (q.explanation) {
        html += '<div class="app-detail-section"><div class="app-detail-section-title">📖 解析</div>' + formatExplanation(q.explanation) + '</div>';
      }
    } else if (qtype === 'essay') {
      html += '<p style="font-weight:600;margin-bottom:10px;">' + q.stem + '</p>';
      html += '<div class="app-detail-section"><div class="app-detail-section-title">📝 参考要点</div><p style="font-size:0.88rem;line-height:1.75;white-space:pre-line;">' + (q.answer || '') + '</p></div>';
      if (q.explanation) {
        html += '<div class="app-detail-section"><div class="app-detail-section-title">📖 解析</div>' + formatExplanation(q.explanation) + '</div>';
      }
    } else if (qtype === 'terminology') {
      html += '<h3 style="color:var(--color-primary);margin-bottom:10px;">' + (q.term || '术语') + '</h3>';
      html += '<div class="app-detail-section">' + formatTermAnswer(q.fullAnswer || q.answer || q.explanation) + '</div>';
      /* 精炼解析：与全文不同才显示，避免重复 */
      if (q.explanation && q.explanation !== q.fullAnswer && q.explanation !== q.answer) {
        html += '<div class="app-detail-section"><div class="app-detail-section-title">📖 理解与辨析</div>' + formatExplanation(q.explanation) + '</div>';
      }
    }
    // Back button at bottom if navigated from a concept
    if (hasHistory) {
      html += '<div style="margin-top:20px;padding-top:12px;border-top:1px solid var(--color-border);"><button class="detail-back-btn">← 返回知识点</button></div>';
    }
    dom.detailBody.innerHTML = html;
  }
  if (window.innerWidth <= 1024) {
    dom.appDetail.classList.add('show');
    dom.detailOverlay.style.display = 'block';
  }
  syncSelectedCard();
  if (typeof syncAllTableScrolls === 'function') syncAllTableScrolls();
}
function closeDetail() {
  state.selectedDetail = null;
  state.detailHistory = [];
  dom.detailTitle.textContent = '详情';
  dom.detailBody.innerHTML = '<div class="app-detail-empty">点击知识点或题目查看详情</div>';
  if (dom.detailBadge) { dom.detailBadge.style.display = 'none'; }
  if (dom.detailStar) { dom.detailStar.style.display = 'none'; }
  if (window.innerWidth <= 1024) {
    dom.appDetail.classList.remove('show');
    dom.detailOverlay.style.display = 'none';
  }
  syncSelectedCard();
}
