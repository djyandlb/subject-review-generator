/* rv-pos-memory：视角隔离退出位置记忆（不抢滚轮、不跨章/跨页/跨卡串位）
   记录：列表滚动位置（.app-main + 当前视图键 vk）、详情面板滚动位置（#detailBody + 当前卡片 id）；
   用户发生滚轮/触摸/按键/切视角/切卡片后立即中止启动期恢复；跨章、跨页或打开新卡片一律归零从顶部开始。 */
(function () {
  if (window.__rvPosMem) return;
  window.__rvPosMem = true;
  var P = location.pathname;
  var K_SCROLL = 'rvpos:' + P;
  var K_DETAIL = 'rvposd:' + P;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  if (P && P.indexOf('/data/') >= 0) {
    lsSet('rv-last-page', P);
    lsSet('rv-last-page-ts', String(Date.now()));
  }
  function listBox() { return document.querySelector('.app-main'); }
  function getViewKey() {
    try { return typeof window.__rvGetMainViewKey === 'function' ? String(window.__rvGetMainViewKey() || '') : ''; }
    catch (e) { return ''; }
  }
  function snapshotScroll() {
    var m = 0, w = 0;
    var e = listBox();
    if (e) m = Math.round(e.scrollTop || 0);
    w = Math.round(window.pageYOffset || document.documentElement.scrollTop || 0);
    return { m: m, w: w, vk: getViewKey(), t: Date.now() };
  }
  var lastSnap = '';
  function saveScroll() {
    var s = snapshotScroll();
    var k = s.vk + '|' + s.m + ':' + s.w;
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
    lsSet(K_DETAIL, JSON.stringify({ id: id, top: top, t: Date.now() }));
  }

  var posRestoreCancelled = false;
  var detailRestoreCancelled = false;
  function cancelPosRestore() { posRestoreCancelled = true; }
  function cancelDetailRestore() { detailRestoreCancelled = true; window.__rvDetailUserNavigated = true; }
  window.__rvCancelPosRestore = cancelPosRestore;
  window.__rvCancelDetailRestore = cancelDetailRestore;

  function markUser() {
    posRestoreCancelled = true;
    detailRestoreCancelled = true;
    window.__rvDetailUserNavigated = true;
  }
  window.addEventListener('wheel', markUser, { passive: true, once: true });
  window.addEventListener('touchstart', markUser, { passive: true, once: true });
  window.addEventListener('keydown', markUser, { passive: true, once: true });
  document.addEventListener('pointerdown', markUser, { passive: true, once: true });

  var t1 = 0, t2 = 0;
  document.addEventListener('scroll', function (e) {
    var tgt = e.target;
    if (tgt && tgt.id === 'detailBody') {
      if (t2) clearTimeout(t2);
      t2 = setTimeout(saveDetailScroll, 240);
    } else {
      if (t1) clearTimeout(t1);
      t1 = setTimeout(saveScroll, 240);
    }
  }, true);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { saveScroll(); saveDetailScroll(); }
  });
  window.addEventListener('pagehide', function () { saveScroll(); saveDetailScroll(); });

  var snap0 = null;
  try { snap0 = JSON.parse(lsGet(K_SCROLL) || 'null'); } catch (e) { snap0 = null; }
  function applyScroll() {
    if (posRestoreCancelled || !snap0) return;
    var curVk = getViewKey();
    if (snap0.vk && curVk && snap0.vk !== curVk) return;
    var e = listBox();
    if (e && snap0.m > 0 && Math.abs((e.scrollTop || 0) - snap0.m) > 2) {
      try { e.scrollTop = snap0.m; } catch (err) {}
    }
    if (snap0.w > 0 && Math.abs((window.pageYOffset || 0) - snap0.w) > 2) {
      try { window.scrollTo(0, snap0.w); } catch (err) {}
    }
  }
  function restoreDetail() {
    if (detailRestoreCancelled) return;
    var panel = detailPanel(), el = detailBody();
    if (!panel || !el || !panel.classList.contains('show')) return;
    var raw = lsGet(K_DETAIL);
    if (!raw) return;
    var d = null;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || !d.id) return;
    var id = getDetailId();
    if (!id || id !== d.id) return;
    if (Math.abs((el.scrollTop || 0) - d.top) > 2) {
      try { el.scrollTop = d.top; } catch (e) {}
    }
  }
  function restoreAll() {
    if (snap0 && (snap0.m > 0 || snap0.w > 0)) {
      applyScroll();
      setTimeout(applyScroll, 80);
    }
    restoreDetail();
    setTimeout(restoreDetail, 120);
  }
  if (document.readyState === 'complete') restoreAll();
  else window.addEventListener('load', restoreAll);
})();
