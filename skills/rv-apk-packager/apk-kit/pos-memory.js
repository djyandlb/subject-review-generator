/* rv-pos-memory：退出位置记忆
   记录：列表滚动位置（.app-main，或 window 兜底）、详情面板滚动位置（#detailBody，含卡片 id）、选中的卡片；
   在滚动停止 / 点击 / 切后台 / 退出时落盘，重新进入时恢复，并记录 rv-last-page 供总集页冷启动返回。 */
(function () {
  if (window.__rvPosMem) return;
  window.__rvPosMem = true;
  var P = location.pathname;
  var K_SCROLL = 'rvpos:' + P;
  var K_DETAIL = 'rvposd:' + P;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  lsSet('rv-last-page', P);
  function listBox() { return document.querySelector('.app-main'); }
  function snapshotScroll() {
    var m = 0, w = 0;
    var e = listBox();
    if (e) m = Math.round(e.scrollTop || 0);
    w = Math.round(window.pageYOffset || document.documentElement.scrollTop || 0);
    return { m: m, w: w };
  }
  var lastSnap = '';
  function saveScroll() {
    var s = snapshotScroll();
    var k = s.m + ':' + s.w;
    if (k === lastSnap) return;
    lastSnap = k;
    lsSet(K_SCROLL, JSON.stringify(s));
  }
  function detailPanel() { return document.getElementById('appDetail'); }
  function detailBody() { return document.getElementById('detailBody'); }
  function getDetailId() {
    try {
      var el = document.querySelector('.concept-card.is-selected[data-concept-id]');
      if (el) return 'concept:' + el.dataset.conceptId;
    } catch (e) {}
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && /_progress$/.test(k)) {
          var p = JSON.parse(localStorage.getItem(k) || 'null');
          if (p && p.selectedDetail && p.selectedDetail.type && p.selectedDetail.id != null) {
            return p.selectedDetail.type + ':' + p.selectedDetail.id;
          }
        }
      }
    } catch (e) {}
    return '';
  }
  var lastTop = -1, lastDid = '';
  function saveDetailScroll() {
    var panel = detailPanel(), el = detailBody();
    if (!panel || !el || !panel.classList.contains('show')) return;
    var id = getDetailId();
    if (!id) return;
    var top = Math.round(el.scrollTop || 0);
    if (top === lastTop && id === lastDid) return;
    lastTop = top; lastDid = id;
    lsSet(K_DETAIL, JSON.stringify({ id: id, top: top }));
  }
  function saveAll() {
    saveScroll();
    saveDetailScroll();
    try { if (typeof window.saveProgress === 'function') window.saveProgress(); } catch (e) {}
  }
  var t1 = 0, t2 = 0;
  document.addEventListener('scroll', function (e) {
    var tgt = e.target;
    if (tgt && tgt.id === 'detailBody') {
      if (t2) clearTimeout(t2);
      t2 = setTimeout(saveDetailScroll, 200);
    } else {
      if (t1) clearTimeout(t1);
      t1 = setTimeout(saveScroll, 200);
    }
  }, true);
  document.addEventListener('click', function () {
    setTimeout(saveAll, 250);
  }, true);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveAll();
  });
  window.addEventListener('pagehide', saveAll);
  window.addEventListener('beforeunload', saveAll);

  /* ---------- 恢复 ---------- */
  var snap0 = null;
  try { snap0 = JSON.parse(lsGet(K_SCROLL) || 'null'); } catch (e) { snap0 = null; }
  function applyScroll() {
    if (!snap0) return;
    var e = listBox();
    if (e && snap0.m > 0 && Math.abs((e.scrollTop || 0) - snap0.m) > 2) {
      try { e.scrollTop = snap0.m; } catch (err) {}
    }
    if (snap0.w > 0 && Math.abs((window.pageYOffset || 0) - snap0.w) > 2) {
      try { window.scrollTo(0, snap0.w); } catch (err) {}
    }
  }
  function restoreDetail() {
    var panel = detailPanel(), el = detailBody();
    if (!panel || !el || !panel.classList.contains('show')) return;
    var raw = lsGet(K_DETAIL);
    if (!raw) return;
    var d = null;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || !d.id) return;
    var id = getDetailId();
    if (id && id !== d.id) return;
    if (Math.abs((el.scrollTop || 0) - d.top) > 2) {
      try { el.scrollTop = d.top; } catch (e) {}
    }
  }
  function restoreAll() {
    if (snap0 && (snap0.m > 0 || snap0.w > 0)) {
      applyScroll();
      setTimeout(applyScroll, 60);
      setTimeout(applyScroll, 250);
      setTimeout(applyScroll, 700);
      setTimeout(applyScroll, 1300);
    }
    restoreDetail();
    setTimeout(restoreDetail, 100);
    setTimeout(restoreDetail, 400);
  }
  if (document.readyState === 'complete') restoreAll();
  else window.addEventListener('load', restoreAll);
})();