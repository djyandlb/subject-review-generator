/* rv-pos-memory：退出位置与「上次复习」记忆
   - 新版学科页已内置视图级/卡片级独立滚动引擎（window.__rvNativePosMem === true）：
     本脚本仅维护 rv-last-page（供总集页与 APK「继续阅读」），绝不重复劫持或覆盖滚动位置；
   - 旧版页面兜底：按视图键(views)与卡片ID(cards)分开持久化，兼容 PC 与移动端。 */
(function () {
  if (window.__rvPosMem) return;
  window.__rvPosMem = true;
  var P = location.pathname;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  if (P && P.indexOf('/data/') >= 0) {
    lsSet('rv-last-page', P);
    lsSet('rv-last-page-ts', String(Date.now()));
  }
  if (window.__rvNativePosMem) return;

  var K_SCROLL = 'rvpos:' + P;
  var K_DETAIL = 'rvposd:' + P;
  function listBox() { return document.querySelector('.app-main'); }
  function getViewKey() {
    try { return typeof window.__rvGetMainViewKey === 'function' ? String(window.__rvGetMainViewKey() || '') : 'default'; }
    catch (e) { return 'default'; }
  }
  function readDict(k, field) {
    var out = { v: 2, t: 0 }; out[field] = {};
    try {
      var p = JSON.parse(lsGet(k) || 'null');
      if (p && p[field] && typeof p[field] === 'object') { out.t = p.t || 0; out[field] = p[field]; }
    } catch (e) {}
    return out;
  }
  function saveScroll() {
    var vk = getViewKey();
    var e = listBox();
    var m = e ? Math.round(e.scrollTop || 0) : 0;
    var w = Math.round(window.pageYOffset || document.documentElement.scrollTop || 0);
    var d = readDict(K_SCROLL, 'views');
    d.views[vk] = { m: m, w: w, t: Date.now() };
    d.t = Date.now();
    lsSet(K_SCROLL, JSON.stringify(d));
  }
  function detailBody() { return document.getElementById('detailBody'); }
  function getDetailId() {
    try {
      var el = document.querySelector('.concept-card.is-selected[data-concept-id]');
      if (el) return 'concept:' + el.dataset.conceptId;
    } catch (e) {}
    return '';
  }
  function saveDetailScroll() {
    var el = detailBody(), id = getDetailId();
    if (!el || !id) return;
    var d = readDict(K_DETAIL, 'cards');
    d.cards[id] = { top: Math.round(el.scrollTop || 0), t: Date.now() };
    d.t = Date.now();
    lsSet(K_DETAIL, JSON.stringify(d));
  }
  var cancelled = false;
  function cancel() { cancelled = true; }
  window.__rvCancelPosRestore = cancel;
  window.__rvCancelDetailRestore = cancel;
  ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { window.addEventListener(ev, cancel, { passive: true, once: true }); });
  var t1 = 0, t2 = 0;
  document.addEventListener('scroll', function (e) {
    if (e.target && e.target.id === 'detailBody') { clearTimeout(t2); t2 = setTimeout(saveDetailScroll, 200); }
    else { clearTimeout(t1); t1 = setTimeout(saveScroll, 200); }
  }, true);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { saveScroll(); saveDetailScroll(); }
  });
  window.addEventListener('pagehide', function () { saveScroll(); saveDetailScroll(); });
  function restore() {
    if (cancelled) return;
    var d = readDict(K_SCROLL, 'views'), it = d.views[getViewKey()];
    if (it) {
      var e = listBox();
      if (e && it.m > 0) try { e.scrollTop = it.m; } catch (err) {}
      if (it.w > 0) try { window.scrollTo(0, it.w); } catch (err) {}
    }
    var dd = readDict(K_DETAIL, 'cards'), did = getDetailId(), dit = did ? dd.cards[did] : null, el = detailBody();
    if (el && dit && dit.top > 0) try { el.scrollTop = dit.top; } catch (err) {}
  }
  if (document.readyState === 'complete') restore();
  else window.addEventListener('load', restore);
})();
