// ============================================================
// QUIZ MODAL
// ============================================================
function openQuizModal() {
  dom.quizModalTitle.textContent = '刷题模式';
  /* 题型复选框由题库实际存在的题型动态生成（0 题题型不渲染），避免硬编码漏入口 */
  var _qtypeMeta = { choice: '选择题', multi: '多选题', truefalse: '判断题', terminology: '名词解释', fill: '填空题', essay: '简答题' };
  var _qbank0 = getQuestionBank();
  var _qtypes = Object.keys(_qtypeMeta).filter(function (t) { return Array.isArray(_qbank0[t]) && _qbank0[t].length > 0; });
  var _qchecks = _qtypes.map(function (t, i) { return '<label class="checkbox-label"><input type="checkbox" value="' + t + '"' + (i < 2 ? ' checked' : '') + '> ' + _qtypeMeta[t] + '</label>'; }).join('');
  dom.quizModalBody.innerHTML = '<div class="form-group"><label class="form-label">题目数量</label><input type="number" class="form-input" id="quizCount" value="20" min="1" max="200"></div><div class="form-group"><label class="form-label">题目类型</label><div class="checkbox-group">' + _qchecks + '</div></div>';
  dom.quizModalFooter.innerHTML = '<button class="btn-secondary" id="quizModalCancel">取消</button><button class="btn-primary" id="quizModalStart">开始答题</button>';
  dom.quizModalOverlay.classList.add('show');
  document.getElementById('quizModalCancel').onclick = closeQuizModal;
  document.getElementById('quizModalStart').onclick = startQuiz;
}
function closeQuizModal() {
  dom.quizModalOverlay.classList.remove('show');
  state.quizState = null;
}
function startQuiz() {
  const count = parseInt(document.getElementById('quizCount').value) || 20;
  const types = [];
  document.querySelectorAll('#quizModalBody input[type="checkbox"]:checked').forEach(cb => types.push(cb.value));
  if (types.length === 0) { alert('请选择至少一种题型'); return; }
  const bank = getQuestionBank();
  let pool = [];
  for (const t of types) {
    if (bank[t]) pool = pool.concat(bank[t].map(q => ({ ...q, _type: t })));
  }
  pool = pool.sort(() => Math.random() - 0.5).slice(0, Math.min(count, pool.length));
  state.quizState = { questions: pool, currentIndex: 0, answers: [], finished: false };
  showQuizQuestion();
}
function showQuizQuestion() {
  const qs = state.quizState;
  if (qs.currentIndex >= qs.questions.length) { showQuizResult(); return; }
  const q = qs.questions[qs.currentIndex];
  const progress = ((qs.currentIndex) / qs.questions.length * 100);
  dom.quizModalTitle.textContent = '刷题模式 (' + (qs.currentIndex + 1) + '/' + qs.questions.length + ')';
  let bodyHtml = '<div class="quiz-progress"><div class="quiz-progress-bar" style="width:' + progress + '%"></div></div>';
  /* labels 提到函数顶层：multi 分支也要用，早年在 choice 分支内 const 会让多选题渲染抛 ReferenceError */
  const labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  bodyHtml += '<div class="quiz-question"><div class="quiz-question-stem">' + (qs.currentIndex + 1) + '. ' + (q.stem || q.term) + '</div>';
  if (q._type === 'choice') {
    bodyHtml += '<div class="question-options">';
    for (let j = 0; j < (q.options || []).length; j++) {
      bodyHtml += '<button class="question-option quiz-opt" data-opt="' + j + '" style="text-align:left;width:100%;">' + labels[j] + '. ' + q.options[j] + '</button>';
    }
    bodyHtml += '</div>';
  } else if (q._type === 'truefalse') {
    bodyHtml += '<div class="question-tf"><button class="question-tf-btn tf-true quiz-opt" data-opt="0" style="flex:1;">✓ 正确</button><button class="question-tf-btn tf-false quiz-opt" data-opt="1" style="flex:1;">✗ 错误</button></div>';
  } else if (q._type === 'multi') {
    bodyHtml += '<div class="question-options multi-opts">';
    for (let j = 0; j < (q.options || []).length; j++) {
      bodyHtml += '<label class="multi-opt"><input type="checkbox" value="' + j + '"><span>' + labels[j] + '. ' + q.options[j] + '</span></label>';
    }
    bodyHtml += '</div>';
    bodyHtml += '<div class="quiz-actions"><button class="btn-primary btn-quiz-multi">✅ 提交答案</button></div>';
  } else if (q._type === 'fill' || q._type === 'essay') {
    var _hintText = q._type === 'fill' ? '填空题 — 先在心里作答，再点开答案' : '简答题 — 先列要点，再点开参考答案';
    bodyHtml += '<div style="margin-bottom:10px;font-size:0.85rem;color:var(--text-muted);">' + _hintText + '</div>';
    bodyHtml += '<button class="btn-secondary quiz-opt" data-opt="0" style="width:100%;">📖 显示答案与解析</button>';
    bodyHtml += '<div id="quizTermAnswer" style="margin-top:10px;display:none;padding:12px;background:var(--bg-soft);border-left:3px solid var(--color-familiar);border-radius:var(--radius-sm);font-size:0.88rem;line-height:1.7;">' + formatMultilineAnswer(q.answer || q.explanation || '') + '</div>';
  } else if (q._type === 'terminology') {
    bodyHtml += '<div style="margin-bottom:10px;font-size:0.85rem;color:var(--text-muted);">名词解释题 — 先回忆，再查看答案</div>';
    bodyHtml += '<button class="btn-secondary quiz-opt" data-opt="0" style="width:100%;">📖 显示答案与解析</button>';
    bodyHtml += '<div id="quizTermAnswer" style="margin-top:10px;display:none;padding:12px;background:var(--bg-soft);border-left:3px solid var(--color-familiar);border-radius:var(--radius-sm);font-size:0.88rem;line-height:1.7;">' + formatTermAnswer(q.fullAnswer || q.answer || q.explanation) + '</div>';
  }
  bodyHtml += '<div id="quizFeedback" style="margin-top:10px;"></div></div>';
  dom.quizModalBody.innerHTML = bodyHtml;
  dom.quizModalFooter.innerHTML = '<span style="font-size:0.85rem;color:var(--text-muted);">' + (qs.currentIndex + 1) + ' / ' + qs.questions.length + '</span><button class="btn-secondary" id="quizSkip">跳过</button><button class="btn-primary hidden" id="quizNext">下一题</button>';
  document.getElementById('quizSkip').onclick = () => {
    state.quizState.answers.push(null);
    state.quizState.currentIndex++;
    showQuizQuestion();
  };
  document.querySelectorAll('.quiz-opt').forEach(opt => {
    opt.onclick = function() {
      /* 名词解释 / 填空 / 简答：展示答案 + 自我评估，不进判分分支 */
      if (q._type === 'terminology' || q._type === 'fill' || q._type === 'essay') {
        const answerDiv = document.getElementById('quizTermAnswer');
        if (answerDiv) answerDiv.style.display = 'block';
        // For terminology, user self-assesses
        state.quizState.answers.push(null); // null = self-assessed
        document.getElementById('quizSkip').classList.add('hidden');
        const nextBtn = document.getElementById('quizNext');
        nextBtn.classList.remove('hidden');
        nextBtn.onclick = () => { state.quizState.currentIndex++; showQuizQuestion(); };
        // Add self-assess buttons
        const fb = document.getElementById('quizFeedback');
        var _termRef = (q.fullAnswer || q.answer || '').trim();
        var _showExp = q.explanation && q.explanation.trim() && (q._type !== 'terminology' || q.explanation.trim() !== _termRef);
        var _exp = _showExp ? ('<div style="margin-top:8px;">' + formatExplanation(q.explanation) + '</div>') : '';
        fb.innerHTML = _exp + '<div style="margin-top:12px;display:flex;gap:10px;justify-content:center;"><span style="font-size:0.85rem;color:var(--text-muted);margin-right:8px;">自我评估：</span><button class="btn-secondary" id="quizSelfCorrect" style="padding:6px 16px;font-size:.8rem;">✓ 答对了</button><button class="btn-secondary" id="quizSelfWrong" style="padding:6px 16px;font-size:.8rem;">✗ 答错了</button></div>';
        document.getElementById('quizSelfCorrect').onclick = () => {
          const idx = qs.answers.length - 1;
          if (idx >= 0) qs.answers[idx] = true;
        };
        document.getElementById('quizSelfWrong').onclick = () => {
          const idx = qs.answers.length - 1;
          if (idx >= 0) { qs.answers[idx] = false; addToWrongBook(q.id); }
        };
        return;
      }
      const chosen = parseInt(this.dataset.opt);
      const correct = q._type === 'choice' ? q.answer : (tfAnswerIsTrue(q.answer) ? 0 : 1);
      const isCorrect = chosen === correct;
      state.quizState.answers.push(isCorrect);
      if (!isCorrect) addToWrongBook(q.id);
      document.querySelectorAll('.quiz-opt').forEach(o => {
        const val = parseInt(o.dataset.opt);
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
      nextBtn.onclick = () => { state.quizState.currentIndex++; showQuizQuestion(); };
    };
  });

  /* —— 多选题：提交判定、标色、写错题本 —— */
  var mBtn = document.querySelector('.btn-quiz-multi');
  if (mBtn && q._type === 'multi') {
    mBtn.onclick = function () {
      var boxes = Array.from(document.querySelectorAll('#quizModalBody .multi-opt input'));
      var checked = boxes.filter(function (b) { return b.checked; }).map(function (b) { return parseInt(b.value); }).sort(function (a, b) { return a - b; });
      if (checked.length === 0) { return; }
      var correct = (Array.isArray(q.answer) ? q.answer.slice() : []).sort(function (a, b) { return a - b; });
      var ok = JSON.stringify(checked) === JSON.stringify(correct);
      state.quizState.answers.push(ok);
      if (!ok) addToWrongBook(q.id);
      document.querySelectorAll('#quizModalBody .multi-opt').forEach(function (o) {
        var val = parseInt(o.querySelector('input').value);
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
      nextBtn.onclick = function () { state.quizState.currentIndex++; showQuizQuestion(); };
    };
  }
}
function showQuizResult() {
  const qs = state.quizState;
  const total = qs.answers.length;
  // Only count non-null answers for terminology self-assessed
  const correct = qs.answers.filter(a => a === true).length;
  const selfAssessed = qs.answers.filter(a => a === null).length;
  const effective = total - selfAssessed;
  const pct = effective > 0 ? Math.round(correct / effective * 100) : 0;
  dom.quizModalTitle.textContent = '答题结果';
  let feedback = pct >= 80 ? '🌟 优秀！知识点掌握得很好！' : (pct >= 60 ? '👍 良好，继续加油！' : '📚 需要加强复习哦！');
  dom.quizModalBody.innerHTML = '<div class="quiz-score"><div class="quiz-score-value">' + correct + '/' + effective + '</div><div class="quiz-score-label">正确率 ' + pct + '%</div><div style="margin-top:12px;font-size:0.9rem;color:var(--text-light);">' + feedback + (selfAssessed > 0 ? '<br><span style="font-size:0.8rem;color:var(--text-muted);">（' + selfAssessed + ' 道名词解释为自我评估）</span>' : '') + '</div></div>';
  dom.quizModalFooter.innerHTML = '<button class="btn-secondary" id="quizRetry">再来一次</button><button class="btn-primary" id="quizClose">关闭</button>';
  document.getElementById('quizRetry').onclick = () => { state.quizState = null; openQuizModal(); };
  document.getElementById('quizClose').onclick = closeQuizModal;
  // Refresh sidebar to update wrong book count
  renderSidebar();
}
