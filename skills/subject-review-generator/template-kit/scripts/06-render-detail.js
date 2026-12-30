// ============================================================
// ENHANCEMENTS (原生内置对比表 / 表格 / 分类树 / 流程 / 速记卡 / 结构卡 / 分期原位渲染)
// ============================================================
function stripEnhanceMarkers(content) {
  if (!content) return '';
  return String(content).replace(/(?:<p><b>[^<]*<\/b><\/p>\s*)?【(?:对比表|表格|树|流程|速记|结构卡|分期)[^】]*】[^\n]*[\s\S]*?(?=(?:<p>|<ul>|【(?:对比表|表格|树|流程|速记|结构卡|分期)|\n\s*\n|$))/g, '');
}
function parseContentEnhancements(content) {
  function escHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var text = String(content || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  var html = '';
  var m;
  var cmpRe = /【对比表\s*[:：]\s*([^】]+)】\s*\n?([\s\S]*?)(?=(?:【对比表|【表格|【树|【流程|【速记|【结构卡|【分期|\n\s*\n|$))/g;
  while ((m = cmpRe.exec(text))) {
    var cmpTitle = (m[1] || '').trim();
    var splitSides = function (str) {
      return String(str || '').split(/\s*(?:vs\.?|VS|与)\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
    };
    var headName = cmpTitle;
    var sides = [];
    var paren = cmpTitle.match(/[（(]([^）)]*)[)）]/);
    if (paren) {
      var innerSides = splitSides(paren[1]);
      if (innerSides.length > 1) { headName = cmpTitle.replace(paren[0], '').trim() || cmpTitle; sides = innerSides; }
    }
    if (!sides.length) sides = splitSides(cmpTitle);
    var grid = [];
    var maxCols = 0;
    (m[2] || '').split('\n').forEach(function (line) {
      line = line.trim().replace(/^-\s*/, '').replace(/^\*\s*/, '');
      if (!line || line.indexOf('【') === 0) return;
      var p = line.split('|').map(function (s) { return s.trim(); });
      if (p.length >= 2) { grid.push(p); if (p.length > maxCols) maxCols = p.length; }
    });
    if (!grid.length) continue;
    var colNames = [];
    for (var j = 1; j < maxCols; j++) colNames.push(sides.length > 1 ? (sides[j - 1] || ('对象' + j)) : ('对象' + j));
    var ths = '<th class="cmp-key">对比项</th>';
    colNames.forEach(function (n) { ths += '<th>' + escHtml(n) + '</th>'; });
    var rows = grid.map(function (p) {
      var tds = '<td class="cmp-key">' + escHtml(p[0] || '') + '</td>';
      for (var i = 1; i < maxCols; i++) {
        tds += '<td class="cmp-cell" data-col="' + escHtml(colNames[i - 1] || '') + '">' + escHtml(p[i] || '') + '</td>';
      }
      return '<tr>' + tds + '</tr>';
    });
    var cmpScrollTip = maxCols >= 4 ? '<span class="cmp-scroll-hint">↔ 可横向滑动</span>' : '';
    html += '<div class="cmp-wrap"><div class="cmp-head"><span>⚖️ ' + escHtml(headName) + '</span>' + cmpScrollTip + '</div><div class="cmp-scroll"><table class="cmp-table cmp-cols-' + maxCols + '"><thead><tr class="cmp-header">' + ths + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div></div>';
  }
  var tblRe = /【表格\s*[:：]\s*([^】]+)】\s*\n?([\s\S]*?)(?=(?:【对比表|【表格|【树|【流程|【速记|【结构卡|【分期|\n\s*\n|$))/g;
  while ((m = tblRe.exec(text))) {
    var tblTitle = (m[1] || '').trim() || '数据表';
    var tblRows = [];
    var tblMaxCols = 0;
    (m[2] || '').split('\n').forEach(function (line) {
      line = line.trim().replace(/^[-*]\s*/, '');
      if (!line || line.indexOf('【') === 0) return;
      var cols = line.split('|').map(function (s) { return s.trim(); });
      if (cols.length >= 2) { tblRows.push(cols); if (cols.length > tblMaxCols) tblMaxCols = cols.length; }
    });
    if (tblRows.length < 2) continue;
    if (tblMaxCols >= 5 && tblRows.length <= 4) {
      var trans = [];
      for (var c = 0; c < tblMaxCols; c++) {
        var nr = [];
        for (var rIdx = 0; rIdx < tblRows.length; rIdx++) nr.push(tblRows[rIdx][c] || '');
        trans.push(nr);
      }
      tblRows = trans;
      tblMaxCols = tblRows[0].length;
    }
    var hdr = tblRows[0];
    var thHtml = '';
    for (var hi = 0; hi < tblMaxCols; hi++) {
      thHtml += '<th' + (hi === 0 ? ' class="cmp-key"' : '') + '>' + escHtml(hdr[hi] || ('列' + (hi + 1))) + '</th>';
    }
    var bodyHtml = tblRows.slice(1).map(function (r) {
      var tds = '<td class="cmp-key">' + escHtml(r[0] || '') + '</td>';
      for (var ci = 1; ci < tblMaxCols; ci++) {
        tds += '<td class="cmp-cell" data-col="' + escHtml(hdr[ci] || '') + '">' + escHtml(r[ci] || '') + '</td>';
      }
      return '<tr>' + tds + '</tr>';
    }).join('');
    var scrollTip = tblMaxCols >= 4 ? '<span class="cmp-scroll-hint">↔ 可横向滑动</span>' : '';
    html += '<div class="cmp-wrap"><div class="cmp-head"><span>📊 ' + escHtml(tblTitle) + '</span>' + scrollTip + '</div><div class="cmp-scroll"><table class="cmp-table cmp-cols-' + tblMaxCols + '"><thead><tr class="cmp-header">' + thHtml + '</tr></thead><tbody>' + bodyHtml + '</tbody></table></div></div>';
  }
  var treeRe = /【树\s*[:：]\s*([^\n]+)】\s*\n([\s\S]*?)(?=(?:【树|【流程|【速记|【对比表|【表格|【结构卡|【分期|\n\s*\n|$))/g;
  var tm;
  while ((tm = treeRe.exec(text))) {
    var treeLines = tm[2].split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    var treeHtml = '<div class="enh-tree"><div class="enh-tree-title">🌳 ' + escHtml(tm[1].trim()) + '</div>';
    treeLines.forEach(function (line) {
      var mm = /^(-+)\s*(.+)$/.exec(line);
      if (!mm) return;
      var depth = mm[1].length;
      treeHtml += '<div class="enh-tree-row lvl-' + Math.min(depth, 3) + '" style="padding-left:' + (depth * 16) + 'px"><span class="enh-tree-mark">' + (depth > 1 ? '└' : '▸') + '</span>' + escHtml(mm[2].trim()) + '</div>';
    });
    treeHtml += '</div>';
    html += treeHtml;
  }
  var flowRe = /【流程\s*[:：]\s*([^\n]+)】\s*\n([\s\S]*?)(?=(?:【树|【流程|【速记|【对比表|【表格|【结构卡|【分期|\n\s*\n|$))/g;
  var fm;
  while ((fm = flowRe.exec(text))) {
    var body = fm[2].trim();
    var steps = body.indexOf('→') >= 0 ? body.split('→').map(function (s) { return s.trim(); }).filter(Boolean)
      : body.split('\n').map(function (s) { return s.trim().replace(/^[①②③④⑤⑥⑦⑧⑨⑩]+\s*/, ''); }).filter(Boolean);
    if (steps.length) {
      html += '<div class="enh-flow"><div class="enh-flow-title">🔀 ' + escHtml(fm[1].trim()) + '</div><div class="enh-flow-steps">' + steps.map(function (s) { return '<span class="enh-flow-step">' + escHtml(s) + '</span>'; }).join('<span class="enh-flow-arrow">→</span>') + '</div></div>';
    }
  }
  var fcRe = /【速记\s*[:：]\s*([^\n]+)】\s*\n([\s\S]*?)(?=(?:【速记|【树|【流程|【对比表|【表格|【结构卡|【分期|\n\s*\n|$))/g;
  var fm2;
  while ((fm2 = fcRe.exec(text))) {
    var cards = fm2[2].split('\n').map(function (line) {
      line = line.trim().replace(/^[-*]\s*/, '');
      if (!line) return null;
      var p = line.split(/→|：|->/).map(function (s) { return s.trim(); });
      if (p.length >= 2) return { q: p[0], a: p.slice(1).join('：').trim() };
      return null;
    }).filter(Boolean);
    if (cards.length) {
      html += '<div class="enh-fc"><div class="enh-fc-title">🎴 ' + escHtml(fm2[1].trim()) + '</div>' +
        cards.map(function (c, i) { return '<div class="fc-card" data-fc="' + i + '"><div class="fc-q">' + escHtml(c.q) + '</div><div class="fc-a" style="display:none">' + escHtml(c.a) + '</div></div>'; }).join('') + '</div>';
    }
  }
  var scRe = /【结构卡\s*[:：]\s*([^】]+)】\s*\n?([\s\S]*?)(?=(?:【结构卡|【分期|【对比表|【表格|【树|【流程|【速记|\n\s*\n|$))/g;
  while ((m = scRe.exec(text))) {
    var panels = [];
    (m[2] || '').split('\n').forEach(function (line) {
      line = line.trim().replace(/^[-*]\s*/, '');
      if (!line) return;
      var pp = line.split('|').map(function (s) { return s.trim(); });
      if (pp.length >= 2) panels.push({ label: pp[0], body: pp.slice(1).join('|').trim() });
    });
    if (panels.length) {
      html += '<div style="margin-top:14px;border:1px solid var(--color-border);border-radius:var(--radius-md);overflow:hidden;"><div style="background:var(--bg-soft);padding:8px 12px;font-family:var(--font-heading);font-weight:600;font-size:0.9rem;">🗂️ ' + escHtml((m[1] || '').trim() || '结构卡') + '</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;">' +
        panels.map(function (p) { return '<div style="border:1px solid var(--color-border-soft);border-radius:var(--radius-sm);border-top:3px solid var(--color-accent);padding:8px 10px;background:var(--bg-card);"><div style="font-family:var(--font-heading);font-weight:700;font-size:0.82rem;color:var(--color-accent);margin-bottom:4px;">' + escHtml(p.label) + '</div><div style="font-size:0.85rem;line-height:1.6;">' + escHtml(p.body) + '</div></div>'; }).join('') + '</div></div>';
    }
  }
  var stRe = /【分期\s*[:：]\s*([^】]+)】\s*\n?([\s\S]*?)(?=(?:【分期|【结构卡|【对比表|【表格|【树|【流程|【速记|\n\s*\n|$))/g;
  while ((m = stRe.exec(text))) {
    var stages = [];
    (m[2] || '').split('\n').forEach(function (line) {
      line = line.trim().replace(/^[-*]\s*/, '').replace(/^\d+[\.、．]\s*/, '');
      if (!line) return;
      var sp = line.split('|').map(function (s) { return s.trim(); });
      if (sp.length >= 2) stages.push({ name: sp[0], desc: sp.slice(1).join('|').trim() });
      else if (sp[0]) stages.push({ name: sp[0], desc: '' });
    });
    if (stages.length) {
      html += '<div style="margin-top:14px;border:1px solid var(--color-border);border-radius:var(--radius-md);padding:10px 12px;"><div style="font-family:var(--font-heading);font-weight:600;font-size:0.9rem;margin-bottom:8px;">⏳ ' + escHtml((m[1] || '').trim() || '分期') + '</div><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;">' +
        stages.map(function (s, i) { return '<span style="background:' + (i === 0 ? 'var(--bg-soft)' : 'var(--bg-card)') + ';border:1px solid var(--color-border);padding:4px 10px;border-radius:var(--radius-sm);font-size:0.8rem;font-weight:600;">' + escHtml(s.name) + '</span>'; }).join('<span style="color:var(--text-muted);">→</span>') + '</div><div style="font-size:0.85rem;line-height:1.65;color:var(--text-main);">' +
        stages.map(function (s) { return '<div style="margin-bottom:6px;"><b style="color:var(--color-accent);">' + escHtml(s.name) + '</b> ' + escHtml(s.desc) + '</div>'; }).join('') + '</div></div>';
    }
  }
  return html || null;
}
function bindEnhancements() {
  var cards = document.querySelectorAll('.fc-card');
  cards.forEach(function (card) {
    if (card._fcBound) return;
    card._fcBound = true;
    card.addEventListener('click', function () {
      var a = this.querySelector('.fc-a');
      if (a) a.style.display = a.style.display === 'none' ? 'block' : 'none';
    });
  });
  if (typeof syncAllTableScrolls === 'function') syncAllTableScrolls();
}
function renderContentWithEnhancements(content) {
  if (!content) return '';
  var s = String(content);
  var blockRe = /(?:<p[^>]*>\s*(?:<(?:b|strong)>[^<]*<\/(?:b|strong)>\s*)?)?(?:【(?:对比表|表格|树|流程|速记|结构卡|分期)[^】]*】[^\n]*[\s\S]*?)(?=(?:<\/p>\s*(?=<(?:h[1-6]|p|ul|ol|div|blockquote|table)\b|\s*$)|<(?:h[1-6]|p|ul|ol|div|blockquote|table)\b|【(?:对比表|表格|树|流程|速记|结构卡|分期)|\n\s*\n|$))(?:<\/p>)?/gi;
  return s.replace(blockRe, function (matched) {
    var inner = matched.replace(/^<p[^>]*>\s*/i, '').replace(/\s*<\/p>$/i, '');
    var rendered = parseContentEnhancements(inner);
    return rendered ? rendered : matched;
  });
}

// ============================================================
// RENDER: DETAIL PANEL
// ============================================================
let _lastDetailKey = null;
let _detailRestoreSeq = 0;
function resetDetailScrollTop() {
  if (typeof markDetailScrollProgrammatic === 'function') markDetailScrollProgrammatic(220);
  if (dom.detailBody) dom.detailBody.scrollTop = 0;
}
function restoreDetailScrollForKey(detailKey) {
  const savedTop = (typeof getSavedDetailScroll === 'function') ? getSavedDetailScroll(detailKey) : 0;
  if (savedTop <= 0) {
    resetDetailScrollTop();
    return;
  }
  const seq = ++_detailRestoreSeq;
  const abortOnUser = function () { _detailRestoreSeq++; };
  if (dom.detailBody) {
    dom.detailBody.addEventListener('wheel', abortOnUser, { passive: true, once: true });
    dom.detailBody.addEventListener('touchstart', abortOnUser, { passive: true, once: true });
  }
  const applyOnce = function () {
    if (seq !== _detailRestoreSeq || _lastDetailKey !== detailKey || !dom.detailBody) return;
    if (typeof markDetailScrollProgrammatic === 'function') markDetailScrollProgrammatic(240);
    try { dom.detailBody.scrollTop = savedTop; } catch (e) {}
  };
  applyOnce();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(applyOnce);
  setTimeout(applyOnce, 90);
}
function renderDetailPanel() {
  if (!state.selectedDetail) {
    if (_lastDetailKey && typeof saveDetailScrollForKey === 'function') {
      saveDetailScrollForKey(_lastDetailKey, { force: true, silentSync: true });
    }
    _lastDetailKey = null;
    dom.detailTitle.textContent = '详情';
    dom.detailBody.innerHTML = '<div class="app-detail-empty">点击知识点或题目查看详情</div>';
    resetDetailScrollTop();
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
  const detailKey = String(type || '') + ':' + String(id || '');
  const prevDetailKey = _lastDetailKey;
  const detailChanged = (prevDetailKey !== detailKey);
  const wasAlreadyOpen = (prevDetailKey !== null);
  /* 切换知识卡前，先独立保存上一张知识卡的阅读滚动进度 */
  if (detailChanged && wasAlreadyOpen && typeof saveDetailScrollForKey === 'function') {
    saveDetailScrollForKey(prevDetailKey, { force: true, silentSync: true });
  }
  _lastDetailKey = detailKey;
  if (detailChanged && wasAlreadyOpen && typeof window !== 'undefined' && typeof window.__rvCancelDetailRestore === 'function') {
    window.__rvCancelDetailRestore();
  }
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
    html += '<div style="margin-top:12px;">' + renderContentWithEnhancements(concept.content) + '</div>';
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
    if (typeof bindEnhancements === 'function') bindEnhancements();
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
    const q = findQuestionByIdAny(id);
    if (!q) { closeDetail(); return; }
    const qtype = q._type || state.selectedDetail.qtype || 'choice';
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
    if (typeof bindEnhancements === 'function') bindEnhancements();
  }
  if (window.innerWidth <= 1024) {
    dom.appDetail.classList.add('show');
    dom.detailOverlay.style.display = 'block';
  }
  if (detailChanged) {
    restoreDetailScrollForKey(detailKey);
  }
  syncSelectedCard();
  if (typeof syncAllTableScrolls === 'function') syncAllTableScrolls();
}
function closeDetail() {
  if (_lastDetailKey && typeof saveDetailScrollForKey === 'function') {
    saveDetailScrollForKey(_lastDetailKey, { force: true, silentSync: true });
  }
  _lastDetailKey = null;
  if (typeof window !== 'undefined' && typeof window.__rvCancelDetailRestore === 'function') {
    window.__rvCancelDetailRestore();
  }
  state.selectedDetail = null;
  state.detailHistory = [];
  dom.detailTitle.textContent = '详情';
  dom.detailBody.innerHTML = '<div class="app-detail-empty">点击知识点或题目查看详情</div>';
  resetDetailScrollTop();
  if (dom.detailBadge) { dom.detailBadge.style.display = 'none'; }
  if (dom.detailStar) { dom.detailStar.style.display = 'none'; }
  if (window.innerWidth <= 1024) {
    dom.appDetail.classList.remove('show');
    dom.detailOverlay.style.display = 'none';
  }
  syncSelectedCard();
  saveProgress();
}
