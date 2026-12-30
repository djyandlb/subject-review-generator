// ============================================================
// QUIZ MODAL (v4 Soft UI · 章节范围 / 筛选策略 / 题型胶囊 / 即时练习与模考双模式)
// ============================================================
var quizConfig = {
  chapters: null,      // Set of chapterIds (null = all)
  source: 'all',       // 'all' | 'undone' | 'wrong' | 'fav'
  types: null,         // Set of question types
  count: 20,           // number or 0 (= all)
  mode: 'practice',    // 'practice' (即时解析) | 'exam' (模考统一交卷)
  order: 'random'      // 'random' | 'chapter'
};

function _quizFilterPool(cfg) {
  const all = getAllQuestionsFlat();
  const wbSet = new Set(state.wrongBook || []);
  return all.filter(function (q) {
    if (cfg.chapters && cfg.chapters.size > 0 && !cfg.chapters.has(String(q._chapterId || ''))) return false;
    if (cfg.source === 'real' && !q._isReal) return false;
    if (cfg.source === 'undone' && isQuestionDone(q.id)) return false;
    if (cfg.source === 'wrong' && !wbSet.has(q.id)) return false;
    if (cfg.source === 'fav' && !isFavorite('q_' + q.id)) return false;
    if (cfg.types && cfg.types.size > 0 && !cfg.types.has(q._type)) return false;
    return true;
  });
}

function openQuizModal(preset) {
  preset = preset || {};
  const cats = getCategories();
  const allQ = getAllQuestionsFlat();
  const chapCounts = {};
  const existTypes = new Set();
  for (let i = 0; i < allQ.length; i++) {
    const cid = String(allQ[i]._chapterId || '');
    chapCounts[cid] = (chapCounts[cid] || 0) + 1;
    existTypes.add(allQ[i]._type);
  }
  const availCats = cats.filter(function (c) { return (chapCounts[String(c.id)] || 0) > 0; });

  /* 初始化本次配置（支持从章节卡片/错题本一键带入预设） */
  if (preset.chapterId) {
    quizConfig.chapters = new Set([String(preset.chapterId)]);
  } else if (!quizConfig.chapters || quizConfig.chapters.size === 0) {
    quizConfig.chapters = new Set(availCats.map(function (c) { return String(c.id); }));
  }
  quizConfig.source = preset.source || 'all';
  if (!quizConfig.types || quizConfig.types.size === 0) {
    const defTypes = ['choice', 'multi', 'truefalse'].filter(function (t) { return existTypes.has(t); });
    quizConfig.types = new Set(defTypes.length ? defTypes : Array.from(existTypes));
  }
  if (preset.source === 'wrong' || preset.source === 'real') {
    if (!preset.chapterId) quizConfig.chapters = new Set(availCats.map(function (c) { return String(c.id); }));
    quizConfig.types = new Set(Array.from(existTypes));
  }

  dom.quizModalTitle.textContent = '刷题模式';
  const TYPE_ICONS = { choice: '📋', multi: '🔢', truefalse: '✅', terminology: '📖', fill: '✍️', essay: '📝' };
  const activeChapNow = state.activeQuestionChapterId || state.activeCategoryId || '';

  let html = '<div class="qm-setup">';

  /* 1. 章节范围多选 */
  html += '<div class="qm-section">';
  html += '<div class="qm-sec-head"><span class="qm-sec-title">出题章节</span><div class="qm-sec-tools">';
  html += '<button type="button" class="qm-mini-btn" data-qchap-act="all">全选</button>';
  if (activeChapNow && chapCounts[String(activeChapNow)]) {
    html += '<button type="button" class="qm-mini-btn" data-qchap-act="current">仅当前章</button>';
  }
  html += '<button type="button" class="qm-mini-btn" data-qchap-act="none">清空</button>';
  html += '</div></div>';
  html += '<div class="qm-chip-grid qm-chap-grid">';
  for (let i = 0; i < availCats.length; i++) {
    const c = availCats[i];
    const cid = String(c.id);
    const on = quizConfig.chapters.has(cid);
    const shortName = String(c.name || '').replace(/^第[一二三四五六七八九十百0-9]+章\s*/, function (m) { return m.trim() + ' '; });
    html += '<button type="button" class="qm-chip ' + (on ? 'is-on' : '') + '" data-qchap="' + cid + '" title="' + c.name + '">';
    html += '<span class="qm-chip-text">' + shortName + '</span><span class="qm-chip-cnt">' + chapCounts[cid] + '</span></button>';
  }
  html += '</div></div>';

  /* 2. 题目筛选策略 */
  const hasReal = hasAnyRealQuestions();
  html += '<div class="qm-section">';
  html += '<div class="qm-sec-head"><span class="qm-sec-title">题目范围</span></div>';
  const srcOpts = [
    { id: 'all', label: '全部题库' },
    ...(hasReal ? [{ id: 'real', label: '⭐ 仅真题' }] : []),
    { id: 'undone', label: '仅未做题' },
    { id: 'wrong', label: '仅错题本' },
    { id: 'fav', label: '仅收藏题' }
  ];
  html += '<div class="qm-seg-row' + (srcOpts.length === 5 ? ' has-5' : '') + '" data-qm-group="source">';
  for (let i = 0; i < srcOpts.length; i++) {
    const o = srcOpts[i];
    html += '<button type="button" class="qm-seg-btn ' + (quizConfig.source === o.id ? 'is-on' : '') + '" data-qsrc="' + o.id + '">' + o.label + ' <span class="qm-src-cnt" data-src-cnt="' + o.id + '">0</span></button>';
  }
  html += '</div></div>';

  /* 3. 题型胶囊多选 */
  html += '<div class="qm-section">';
  html += '<div class="qm-sec-head"><span class="qm-sec-title">题型筛选</span></div>';
  html += '<div class="qm-chip-grid qm-type-grid">';
  for (const t of QUESTION_TYPE_ORDER) {
    if (!existTypes.has(t)) continue;
    const on = quizConfig.types.has(t);
    html += '<button type="button" class="qm-chip qm-type-chip ' + (on ? 'is-on' : '') + '" data-qtype="' + t + '">';
    html += '<span>' + (TYPE_ICONS[t] || '📋') + ' ' + (QUESTION_TYPE_LABEL[t] || t) + '</span><span class="qm-chip-cnt" data-type-cnt="' + t + '">0</span></button>';
  }
  html += '</div></div>';

  /* 4. 题量 + 模式与顺序 */
  html += '<div class="qm-section qm-row-2">';
  html += '<div class="qm-col">';
  html += '<div class="qm-sec-head"><span class="qm-sec-title">题量设置</span></div>';
  html += '<div class="qm-count-row">';
  const cntPresets = [10, 20, 30, 50, 0];
  for (let i = 0; i < cntPresets.length; i++) {
    const v = cntPresets[i];
    const on = quizConfig.count === v;
    html += '<button type="button" class="qm-cnt-pill ' + (on ? 'is-on' : '') + '" data-qcnt="' + v + '">' + (v === 0 ? '全部' : v) + '</button>';
  }
  html += '<input type="number" class="qm-cnt-input" id="quizCount" value="' + (quizConfig.count || 20) + '" min="1" max="500" aria-label="自定义题量">';
  html += '</div></div>';

  html += '<div class="qm-col">';
  html += '<div class="qm-sec-head"><span class="qm-sec-title">答题方式与顺序</span></div>';
  html += '<div class="qm-mode-row">';
  html += '<button type="button" class="qm-seg-btn ' + (quizConfig.mode === 'practice' ? 'is-on' : '') + '" data-qmode="practice">即时解析</button>';
  html += '<button type="button" class="qm-seg-btn ' + (quizConfig.mode === 'exam' ? 'is-on' : '') + '" data-qmode="exam">模拟测验</button>';
  html += '<button type="button" class="qm-seg-btn ' + (quizConfig.order === 'random' ? 'is-on' : '') + '" data-qorder="toggle">' + (quizConfig.order === 'random' ? '🔀 随机' : '📑 顺序') + '</button>';
  html += '</div></div>';
  html += '</div>';

  html += '</div>';
  dom.quizModalBody.innerHTML = html;
  dom.quizModalFooter.className = 'modal-footer is-setup';
  dom.quizModalFooter.innerHTML = '<span class="qm-hit-info" id="qmHitInfo">共命中 0 题</span><div class="qm-foot-btns"><button type="button" class="btn-secondary" id="quizModalCancel">取消</button><button type="button" class="btn-primary" id="quizModalStart">开始答题</button></div>';
  dom.quizModalOverlay.classList.add('show');

  function refreshCounts() {
    /* 更新来源范围的实时计数（忽略 source 与 types，只看章节） */
    ['all', 'real', 'undone', 'wrong', 'fav'].forEach(function (src) {
      const n = _quizFilterPool({ chapters: quizConfig.chapters, source: src, types: null }).length;
      const el = dom.quizModalBody.querySelector('[data-src-cnt="' + src + '"]');
      if (el) el.textContent = String(n);
    });
    /* 更新各题型在当前章节 + 来源下的实时计数 */
    QUESTION_TYPE_ORDER.forEach(function (t) {
      const n = _quizFilterPool({ chapters: quizConfig.chapters, source: quizConfig.source, types: new Set([t]) }).length;
      const el = dom.quizModalBody.querySelector('[data-type-cnt="' + t + '"]');
      const chip = dom.quizModalBody.querySelector('[data-qtype="' + t + '"]');
      if (el) el.textContent = String(n);
      if (chip) chip.classList.toggle('is-zero', n === 0);
    });
    const matched = _quizFilterPool(quizConfig).length;
    const realTake = quizConfig.count === 0 ? matched : Math.min(quizConfig.count, matched);
    const infoEl = document.getElementById('qmHitInfo');
    const startBtn = document.getElementById('quizModalStart');
    if (infoEl) infoEl.textContent = matched > 0 ? ('题库命中 ' + matched + ' 题 · 本次抽取 ' + realTake + ' 题') : '当前条件无匹配题目，请放宽章节或筛选';
    if (startBtn) {
      startBtn.disabled = matched === 0;
      startBtn.textContent = matched > 0 ? ('开始答题（' + realTake + ' 题）') : '无可用题目';
    }
  }

  /* 绑定配置面板事件 */
  dom.quizModalBody.querySelectorAll('[data-qchap]').forEach(function (btn) {
    btn.onclick = function () {
      const cid = btn.getAttribute('data-qchap');
      if (quizConfig.chapters.has(cid)) quizConfig.chapters.delete(cid);
      else quizConfig.chapters.add(cid);
      btn.classList.toggle('is-on', quizConfig.chapters.has(cid));
      refreshCounts();
    };
  });
  dom.quizModalBody.querySelectorAll('[data-qchap-act]').forEach(function (btn) {
    btn.onclick = function () {
      const act = btn.getAttribute('data-qchap-act');
      if (act === 'all') quizConfig.chapters = new Set(availCats.map(function (c) { return String(c.id); }));
      else if (act === 'current' && activeChapNow) quizConfig.chapters = new Set([String(activeChapNow)]);
      else if (act === 'none') quizConfig.chapters = new Set();
      dom.quizModalBody.querySelectorAll('[data-qchap]').forEach(function (b) {
        b.classList.toggle('is-on', quizConfig.chapters.has(b.getAttribute('data-qchap')));
      });
      refreshCounts();
    };
  });
  dom.quizModalBody.querySelectorAll('[data-qsrc]').forEach(function (btn) {
    btn.onclick = function () {
      quizConfig.source = btn.getAttribute('data-qsrc');
      dom.quizModalBody.querySelectorAll('[data-qsrc]').forEach(function (b) { b.classList.toggle('is-on', b === btn); });
      refreshCounts();
    };
  });
  dom.quizModalBody.querySelectorAll('[data-qtype]').forEach(function (btn) {
    btn.onclick = function () {
      const t = btn.getAttribute('data-qtype');
      if (quizConfig.types.has(t)) quizConfig.types.delete(t);
      else quizConfig.types.add(t);
      btn.classList.toggle('is-on', quizConfig.types.has(t));
      refreshCounts();
    };
  });
  const cntInput = document.getElementById('quizCount');
  dom.quizModalBody.querySelectorAll('[data-qcnt]').forEach(function (btn) {
    btn.onclick = function () {
      const v = parseInt(btn.getAttribute('data-qcnt'), 10) || 0;
      quizConfig.count = v;
      if (cntInput && v > 0) cntInput.value = String(v);
      dom.quizModalBody.querySelectorAll('[data-qcnt]').forEach(function (b) { b.classList.toggle('is-on', b === btn); });
      refreshCounts();
    };
  });
  if (cntInput) {
    cntInput.oninput = function () {
      const v = Math.max(1, Math.min(500, parseInt(cntInput.value, 10) || 20));
      quizConfig.count = v;
      dom.quizModalBody.querySelectorAll('[data-qcnt]').forEach(function (b) {
        b.classList.toggle('is-on', parseInt(b.getAttribute('data-qcnt'), 10) === v);
      });
      refreshCounts();
    };
  }
  dom.quizModalBody.querySelectorAll('[data-qmode]').forEach(function (btn) {
    btn.onclick = function () {
      quizConfig.mode = btn.getAttribute('data-qmode');
      dom.quizModalBody.querySelectorAll('[data-qmode]').forEach(function (b) { b.classList.toggle('is-on', b === btn); });
    };
  });
  const orderBtn = dom.quizModalBody.querySelector('[data-qorder]');
  if (orderBtn) {
    orderBtn.onclick = function () {
      quizConfig.order = quizConfig.order === 'random' ? 'chapter' : 'random';
      orderBtn.textContent = quizConfig.order === 'random' ? '🔀 随机' : '📑 顺序';
      orderBtn.classList.toggle('is-on', quizConfig.order === 'random');
    };
  }

  document.getElementById('quizModalCancel').onclick = closeQuizModal;
  document.getElementById('quizModalStart').onclick = startQuiz;
  refreshCounts();
}

function closeQuizModal() {
  dom.quizModalOverlay.classList.remove('show');
  state.quizState = null;
}

function startQuiz(customPool) {
  let pool = Array.isArray(customPool) ? customPool.slice() : _quizFilterPool(quizConfig);
  if (!pool.length) return;
  if (!Array.isArray(customPool)) {
    if (quizConfig.order === 'random') {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
    } else {
      const catOrder = {};
      getCategories().forEach(function (c, idx) { catOrder[String(c.id)] = idx; });
      pool.sort(function (a, b) {
        const ca = catOrder[String(a._chapterId)] ?? 999;
        const cb = catOrder[String(b._chapterId)] ?? 999;
        if (ca !== cb) return ca - cb;
        const ra = a._isReal ? 1 : 0;
        const rb = b._isReal ? 1 : 0;
        if (ra !== rb) return rb - ra;
        return QUESTION_TYPE_ORDER.indexOf(a._type) - QUESTION_TYPE_ORDER.indexOf(b._type);
      });
    }
    const take = quizConfig.count === 0 ? pool.length : Math.min(quizConfig.count, pool.length);
    pool = pool.slice(0, take);
  }
  state.quizState = {
    mode: quizConfig.mode || 'practice',
    questions: pool,
    currentIndex: 0,
    answers: new Array(pool.length).fill(undefined),
    userPicks: new Array(pool.length).fill(null),
    wrongItems: [],
    finished: false
  };
  showQuizQuestion();
}

function showQuizQuestion() {
  const qs = state.quizState;
  if (!qs) return;
  if (qs.currentIndex >= qs.questions.length) { showQuizResult(); return; }
  const idx = qs.currentIndex;
  const q = qs.questions[idx];
  const isExam = qs.mode === 'exam';
  const progress = Math.round(((idx + 1) / qs.questions.length) * 100);
  const chapName = getQuestionChapterName(q);
  const qFav = isFavorite('q_' + q.id);

  dom.quizModalTitle.textContent = (isExam ? '模拟测验' : '刷题练习') + ' (' + (idx + 1) + '/' + qs.questions.length + ')';
  const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  let bodyHtml = '<div class="quiz-progress"><div class="quiz-progress-bar" style="width:' + progress + '%"></div></div>';
  bodyHtml += '<div class="qm-q-topbar"><div class="qcard-meta-tags">'
    + '<span class="qcard-type-tag">' + (QUESTION_TYPE_LABEL[q._type] || q._type) + '</span>'
    + (chapName ? '<span class="qcard-chap-tag">' + chapName + '</span>' : '')
    + '</div>';
  bodyHtml += '<button type="button" class="concept-card-star qcard-star ' + (qFav ? 'favorited' : '') + '" data-star-question="' + q.id + '" title="' + (qFav ? '取消收藏本题' : '收藏本题') + '">★</button></div>';
  bodyHtml += '<div class="quiz-question"><div class="quiz-question-stem">' + (q._isReal ? '<span class="qstem-real-badge">【真题】</span>' : '') + (idx + 1) + '. ' + (q.stem || q.term) + '</div>';

  const prevPick = qs.userPicks[idx];
  if (q._type === 'choice') {
    const _qHasChem = questionHasSvgOptions(q);
    bodyHtml += '<div class="question-options' + (_qHasChem ? ' chem-options' : '') + '">';
    for (let j = 0; j < (q.options || []).length; j++) {
      const selCls = (isExam && prevPick === j) ? ' is-picked' : '';
      bodyHtml += '<button type="button" class="question-option quiz-opt' + (optionHasSvg(q, j) ? ' chem-option' : '') + selCls + '" data-opt="' + j + '" style="text-align:left;width:100%;">' + renderOptionContent(q, j, labels) + '</button>';
    }
    bodyHtml += '</div>';
  } else if (q._type === 'truefalse') {
    bodyHtml += '<div class="question-tf">';
    bodyHtml += '<button type="button" class="question-tf-btn tf-true quiz-opt' + (isExam && prevPick === 0 ? ' is-picked' : '') + '" data-opt="0" style="flex:1;">✓ 正确</button>';
    bodyHtml += '<button type="button" class="question-tf-btn tf-false quiz-opt' + (isExam && prevPick === 1 ? ' is-picked' : '') + '" data-opt="1" style="flex:1;">✗ 错误</button>';
    bodyHtml += '</div>';
  } else if (q._type === 'multi') {
    const pickedArr = Array.isArray(prevPick) ? prevPick : [];
    const _qmHasChem = questionHasSvgOptions(q);
    bodyHtml += '<div class="question-options multi-opts' + (_qmHasChem ? ' chem-options' : '') + '">';
    for (let j = 0; j < (q.options || []).length; j++) {
      bodyHtml += '<label class="multi-opt' + (optionHasSvg(q, j) ? ' chem-option' : '') + '"><input type="checkbox" value="' + j + '"' + (pickedArr.indexOf(j) >= 0 ? ' checked' : '') + '><span>' + renderOptionContent(q, j, labels) + '</span></label>';
    }
    bodyHtml += '</div>';
    if (!isExam) bodyHtml += '<div class="quiz-actions"><button type="button" class="btn-primary btn-quiz-multi">✅ 提交答案</button></div>';
  } else if (q._type === 'fill' || q._type === 'essay') {
    var _hintText = q._type === 'fill' ? '填空题 — 先作答，再查看标准答案' : '简答题 — 先列要点，再对照参考答案';
    bodyHtml += '<div style="margin-bottom:10px;font-size:0.84rem;color:var(--text-muted);">' + _hintText + '</div>';
    bodyHtml += '<button type="button" class="btn-secondary quiz-opt" data-opt="0" style="width:100%;">📖 显示答案与解析</button>';
    bodyHtml += '<div id="quizTermAnswer" style="margin-top:10px;display:none;padding:12px 14px;background:var(--bg-soft);border-radius:var(--radius-sm);font-size:0.88rem;line-height:1.7;">' + formatMultilineAnswer(q.answer || q.explanation || '') + '</div>';
  } else if (q._type === 'terminology') {
    bodyHtml += '<div style="margin-bottom:10px;font-size:0.84rem;color:var(--text-muted);">名词解释题 — 先回忆定义与要点，再查看答案</div>';
    bodyHtml += '<button type="button" class="btn-secondary quiz-opt" data-opt="0" style="width:100%;">📖 显示答案与解析</button>';
    bodyHtml += '<div id="quizTermAnswer" style="margin-top:10px;display:none;padding:12px 14px;background:var(--bg-soft);border-radius:var(--radius-sm);font-size:0.88rem;line-height:1.7;">' + formatTermAnswer(q.fullAnswer || q.answer || q.explanation) + '</div>';
  }
  bodyHtml += '<div id="quizFeedback" style="margin-top:10px;"></div></div>';
  dom.quizModalBody.innerHTML = bodyHtml;

  const starBtn = dom.quizModalBody.querySelector('[data-star-question]');
  if (starBtn) starBtn.onclick = function () { handleFavoriteQuestion(q.id, starBtn); };

  if (isExam) {
    const isLast = idx === qs.questions.length - 1;
    dom.quizModalFooter.className = 'modal-footer is-play';
    dom.quizModalFooter.innerHTML = '<button type="button" class="btn-secondary" id="quizPrev"' + (idx === 0 ? ' disabled' : '') + '>上一题</button><span style="font-size:.82rem;color:var(--text-muted);">' + (idx + 1) + ' / ' + qs.questions.length + '</span><button type="button" class="btn-primary" id="quizNext">' + (isLast ? '提交试卷' : '下一题') + '</button>';
    document.getElementById('quizPrev').onclick = function () { if (qs.currentIndex > 0) { qs.currentIndex--; showQuizQuestion(); } };
    document.getElementById('quizNext').onclick = function () {
      if (q._type === 'multi') {
        const ck = Array.from(document.querySelectorAll('#quizModalBody .multi-opt input:checked')).map(function (b) { return parseInt(b.value, 10); }).sort(function (a, b) { return a - b; });
        if (ck.length) qs.userPicks[idx] = ck;
      }
      if (isLast) { gradeExamAndShowResult(); }
      else { qs.currentIndex++; showQuizQuestion(); }
    };
    document.querySelectorAll('.quiz-opt').forEach(function (opt) {
      opt.onclick = function () {
        if (q._type === 'terminology' || q._type === 'fill' || q._type === 'essay') {
          const ad = document.getElementById('quizTermAnswer');
          if (ad) ad.style.display = 'block';
          qs.userPicks[idx] = 'viewed';
          return;
        }
        const chosen = parseInt(this.dataset.opt, 10);
        qs.userPicks[idx] = chosen;
        document.querySelectorAll('.quiz-opt').forEach(function (o) { o.classList.toggle('is-picked', parseInt(o.dataset.opt, 10) === chosen); });
      };
    });
    return;
  }

  /* 即时练习模式 */
  dom.quizModalFooter.className = 'modal-footer is-play';
  dom.quizModalFooter.innerHTML = '<span style="font-size:0.84rem;color:var(--text-muted);">' + (idx + 1) + ' / ' + qs.questions.length + '</span><div class="qm-foot-btns"><button type="button" class="btn-secondary" id="quizSkip">跳过</button><button type="button" class="btn-primary hidden" id="quizNext">' + (idx === qs.questions.length - 1 ? '查看成绩' : '下一题') + '</button></div>';
  document.getElementById('quizSkip').onclick = function () {
    qs.answers[idx] = null;
    qs.currentIndex++;
    showQuizQuestion();
  };

  document.querySelectorAll('.quiz-opt').forEach(function (opt) {
    opt.onclick = function () {
      markQuestionDone(q.id);
      if (q._type === 'terminology' || q._type === 'fill' || q._type === 'essay') {
        const answerDiv = document.getElementById('quizTermAnswer');
        if (answerDiv) answerDiv.style.display = 'block';
        qs.answers[idx] = null;
        document.getElementById('quizSkip').classList.add('hidden');
        const nextBtn = document.getElementById('quizNext');
        nextBtn.classList.remove('hidden');
        nextBtn.onclick = function () { qs.currentIndex++; showQuizQuestion(); };
        const fb = document.getElementById('quizFeedback');
        var _termRef = (q.fullAnswer || q.answer || '').trim();
        var _showExp = q.explanation && q.explanation.trim() && (q._type !== 'terminology' || q.explanation.trim() !== _termRef);
        var _exp = _showExp ? ('<div style="margin-top:8px;">' + formatExplanation(q.explanation) + '</div>') : '';
        fb.innerHTML = _exp + '<div class="qm-self-row"><span style="font-size:0.84rem;color:var(--text-muted);">自我评估：</span><button type="button" class="qm-cnt-pill" id="quizSelfCorrect">✓ 答对了</button><button type="button" class="qm-cnt-pill" id="quizSelfWrong">✗ 记入错题本</button></div>';
        document.getElementById('quizSelfCorrect').onclick = function () {
          qs.answers[idx] = true;
          this.classList.add('is-on');
          document.getElementById('quizSelfWrong').classList.remove('is-on');
        };
        document.getElementById('quizSelfWrong').onclick = function () {
          qs.answers[idx] = false;
          addToWrongBook(q.id);
          if (qs.wrongItems.indexOf(q) < 0) qs.wrongItems.push(q);
          this.classList.add('is-on');
          document.getElementById('quizSelfCorrect').classList.remove('is-on');
        };
        return;
      }
      const chosen = parseInt(this.dataset.opt, 10);
      const correct = q._type === 'choice' ? q.answer : (tfAnswerIsTrue(q.answer) ? 0 : 1);
      const isCorrect = chosen === correct;
      qs.answers[idx] = isCorrect;
      if (!isCorrect) {
        addToWrongBook(q.id);
        if (qs.wrongItems.indexOf(q) < 0) qs.wrongItems.push(q);
      }
      document.querySelectorAll('.quiz-opt').forEach(function (o) {
        const val = parseInt(o.dataset.opt, 10);
        if (val === correct) o.classList.add('selected-correct');
        if (val === chosen && !isCorrect) o.classList.add('selected-wrong');
        o.style.pointerEvents = 'none';
      });
      const fb = document.getElementById('quizFeedback');
      const fbIdx = (typeof q.answer === 'number' && q.answer >= 0 && q.answer < (q.options || []).length) ? q.answer : 0;
      fb.innerHTML = '<div class="quiz-feedback ' + (isCorrect ? 'correct' : 'wrong') + '"><strong>' + (isCorrect ? '✓ 正确！' : ('✗ 错误！正确答案是 ' + (q._type === 'choice' ? ('ABCDEFGH'[fbIdx] || '?') + '. ' + (q.options[fbIdx] || '') : tfAnswerLabel(q.answer)))) + '</strong>' + (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
      document.getElementById('quizSkip').classList.add('hidden');
      const nextBtn = document.getElementById('quizNext');
      nextBtn.classList.remove('hidden');
      nextBtn.onclick = function () { qs.currentIndex++; showQuizQuestion(); };
    };
  });

  var mBtn = document.querySelector('.btn-quiz-multi');
  if (mBtn && q._type === 'multi') {
    mBtn.onclick = function () {
      var boxes = Array.from(document.querySelectorAll('#quizModalBody .multi-opt input'));
      var checked = boxes.filter(function (b) { return b.checked; }).map(function (b) { return parseInt(b.value, 10); }).sort(function (a, b) { return a - b; });
      if (checked.length === 0) return;
      markQuestionDone(q.id);
      var correct = (Array.isArray(q.answer) ? q.answer.slice() : []).sort(function (a, b) { return a - b; });
      var ok = JSON.stringify(checked) === JSON.stringify(correct);
      qs.answers[idx] = ok;
      if (!ok) {
        addToWrongBook(q.id);
        if (qs.wrongItems.indexOf(q) < 0) qs.wrongItems.push(q);
      }
      document.querySelectorAll('#quizModalBody .multi-opt').forEach(function (o) {
        var val = parseInt(o.querySelector('input').value, 10);
        if (correct.indexOf(val) >= 0) o.classList.add('selected-correct');
        if (checked.indexOf(val) >= 0 && correct.indexOf(val) < 0) o.classList.add('selected-wrong');
        o.querySelector('input').disabled = true;
      });
      var lbls = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      var missed = correct.filter(function (v) { return checked.indexOf(v) < 0; });
      var extra = checked.filter(function (v) { return correct.indexOf(v) < 0; });
      var fb = document.getElementById('quizFeedback');
      fb.innerHTML = '<div class="quiz-feedback ' + (ok ? 'correct' : 'wrong') + '"><strong>' +
        (ok ? '✓ 全对！' : '✗ 答错' + (missed.length ? '，漏选 ' + missed.length + ' 项' : '') + (extra.length ? '，多选 ' + extra.length + ' 项' : '')) +
        '</strong><br>正确答案：' + correct.map(function (v) { return lbls[v] + '. ' + (q.options[v] || ''); }).join('、') +
        (q.explanation ? formatExplanation(q.explanation) : '') + '</div>';
      mBtn.disabled = true;
      document.getElementById('quizSkip').classList.add('hidden');
      var nextBtn = document.getElementById('quizNext');
      nextBtn.classList.remove('hidden');
      nextBtn.onclick = function () { qs.currentIndex++; showQuizQuestion(); };
    };
  }
}

function gradeExamAndShowResult() {
  const qs = state.quizState;
  qs.wrongItems = [];
  for (let i = 0; i < qs.questions.length; i++) {
    const q = qs.questions[i];
    const pick = qs.userPicks[i];
    if (pick !== null && pick !== undefined) markQuestionDone(q.id);
    if (q._type === 'choice') {
      const ok = pick === q.answer;
      qs.answers[i] = ok;
      if (!ok) { addToWrongBook(q.id); qs.wrongItems.push(q); }
    } else if (q._type === 'truefalse') {
      const correct = tfAnswerIsTrue(q.answer) ? 0 : 1;
      const ok = pick === correct;
      qs.answers[i] = ok;
      if (!ok) { addToWrongBook(q.id); qs.wrongItems.push(q); }
    } else if (q._type === 'multi') {
      const correct = (Array.isArray(q.answer) ? q.answer.slice() : []).sort(function (a, b) { return a - b; });
      const chosen = Array.isArray(pick) ? pick.slice().sort(function (a, b) { return a - b; }) : [];
      const ok = chosen.length > 0 && JSON.stringify(chosen) === JSON.stringify(correct);
      qs.answers[i] = ok;
      if (!ok) { addToWrongBook(q.id); qs.wrongItems.push(q); }
    } else {
      qs.answers[i] = null;
    }
  }
  showQuizResult();
}

function showQuizResult() {
  const qs = state.quizState;
  const total = qs.questions.length;
  const correct = qs.answers.filter(function (a) { return a === true; }).length;
  const selfAssessed = qs.answers.filter(function (a) { return a === null || a === undefined; }).length;
  const effective = total - selfAssessed;
  const pct = effective > 0 ? Math.round(correct / effective * 100) : 0;
  dom.quizModalTitle.textContent = qs.mode === 'exam' ? '模考成绩单' : '刷题结算';
  let feedback = pct >= 85 ? '🌟 非常扎实，继续保持！' : (pct >= 60 ? '👍 掌握良好，把错题顺手过一遍！' : '📚 建议结合对应章节重点再巩固一轮');

  let body = '<div class="quiz-score" style="padding:20px 10px 14px">';
  body += '<div class="quiz-score-value">' + correct + '/' + effective + '</div>';
  body += '<div class="quiz-score-label">客观题正确率 ' + pct + '%</div>';
  body += '<div style="margin-top:8px;font-size:0.86rem;color:var(--text-light);">' + feedback + (selfAssessed > 0 ? '（另有 ' + selfAssessed + ' 道主观/跳过题）' : '') + '</div></div>';

  if (qs.wrongItems && qs.wrongItems.length > 0) {
    const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    body += '<div class="qm-wrong-list"><div class="qm-sec-title" style="margin-bottom:8px">本次错题速览（已自动收入错题本 · ' + qs.wrongItems.length + ' 题）</div>';
    for (let i = 0; i < qs.wrongItems.length; i++) {
      const wq = qs.wrongItems[i];
      let ansTxt = '';
      if (wq._type === 'choice') ansTxt = (labels[wq.answer] || '') + '. ' + ((wq.options && wq.options[wq.answer]) || '');
      else if (wq._type === 'multi') ansTxt = (Array.isArray(wq.answer) ? wq.answer.map(function (a) { return labels[a]; }).join('') : '');
      else if (wq._type === 'truefalse') ansTxt = tfAnswerLabel(wq.answer);
      else ansTxt = String(wq.answer || wq.fullAnswer || '').slice(0, 60);
      body += '<div class="qm-wrong-card"><div class="qm-wrong-stem">' + (i + 1) + '. ' + (wq.stem || wq.term) + '</div><div class="qm-wrong-ans">正确答案：' + ansTxt + '</div></div>';
    }
    body += '</div>';
  }

  dom.quizModalBody.innerHTML = body;
  dom.quizModalFooter.className = 'modal-footer is-play';
  const retryWrongBtn = (qs.wrongItems && qs.wrongItems.length > 0) ? '<button type="button" class="btn-secondary" id="quizRetryWrong">只重做错题 (' + qs.wrongItems.length + ')</button>' : '';
  dom.quizModalFooter.innerHTML = '<div class="qm-foot-btns">' + retryWrongBtn + '<button type="button" class="btn-secondary" id="quizRetry">重新配置</button></div><button type="button" class="btn-primary" id="quizClose">完成</button>';
  if (document.getElementById('quizRetryWrong')) {
    document.getElementById('quizRetryWrong').onclick = function () { startQuiz(qs.wrongItems.slice()); };
  }
  document.getElementById('quizRetry').onclick = function () { state.quizState = null; openQuizModal(); };
  document.getElementById('quizClose').onclick = closeQuizModal;
  renderSidebar();
  if (state.sidebarMode === 'question') renderMain();
}
