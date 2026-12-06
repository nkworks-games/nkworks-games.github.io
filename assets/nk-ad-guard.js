/* N.K. Works 共通：広告がボタンやリンクにかぶらないようにする見張り
 * ・ページの中のバナー広告（ins.adsbygoogle と、確認用の灰色の枠 .nk-ad-test）をずっと見張る。
 *   画面に見えているボタン・リンクの上に広告が重なったら、重なっている間だけ広告を見えなく・押せなくする。
 *   ボタンが広告の上に乗っている時（広告のすぐそばを押すと広告に当たってしまう）も同じようにかくす。
 *   重ならなくなって少したったら、また見せる。
 * ・AdSense が広告の高さを勝手に大きくした時や、画面の大きさが変わった時、結果画面の中身が変わった時も、
 *   重なったらすぐかくす（1コマごとに確かめる）。
 * ・見張らないもの：画面の下に出しっぱなしにする枠（data-nk-ad="sticky" の中）、AdSense の自動広告（全画面広告など）、
 *   data-nk-guard="off" の中、画面の半分より大きいボタン（画面全体をタップする場所など）。
 * 使い方：<script src="/assets/nk-ad-guard.js" defer></script>
 *         （nk-ads.js と nk-ad-gate.js を使っているゲームは、そちらが自動で読み込む）
 */
(function () {
  'use strict';
  if (window.__nkAdGuard) return; window.__nkAdGuard = true;
  var css = document.createElement('style');
  css.textContent = '.nk-ad-covered{visibility:hidden!important;pointer-events:none!important}';
  (document.head || document.documentElement).appendChild(css);

  var CTRL = 'button,a[href],input:not([type=hidden]),select,textarea,label,summary,[role=button],[role=link],[role=tab],[onclick],[data-act],[tabindex]:not([tabindex="-1"])';
  var SHOW_AFTER = 250;   // 重ならなくなってから、また見せるまで（ミリ秒）。画面が動いている間にちらつかないように

  function targets() {
    var out = [], list = document.querySelectorAll('ins.adsbygoogle,.nk-ad-test');
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.tagName === 'INS' && (!e.hasAttribute('data-ad-slot') || e.classList.contains('adsbygoogle-noablate') ||
        e.hasAttribute('data-vignette-loaded') || e.hasAttribute('data-anchor-status'))) continue;   // 自動広告は見張らない
      if (e.closest('[data-nk-ad="sticky"],[data-nk-guard="off"]')) continue;
      var w = wrap(e); if (out.indexOf(w) < 0) out.push(w);
    }
    return out;
  }
  // 広告だけを入れている外側の箱（.nk-ad など）まで広げる。かくす時は箱ごとかくす（空の箱がボタンの上に残らないように）
  // 広告より大きすぎる箱（画面全体など）は、広告の箱とはみなさない
  function wrap(e) {
    for (var n = 0; n < 4; n++) {
      var p = e.parentElement;
      if (!p || p === document.body || p === document.documentElement || p.children.length !== 1 || p.matches(CTRL)) break;
      var r0 = e.getBoundingClientRect(), r1 = p.getBoundingClientRect();
      if (r0.width < 1 || r0.height < 1 || r1.width * r1.height > r0.width * r0.height * 2.5) break;
      var txt = false;
      for (var c = p.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.nodeValue.trim()) { txt = true; break; }
      if (txt) break;
      e = p;
    }
    return e;
  }
  // 広告が描かれているかもしれない範囲（広告の枠と、その中の iframe など）
  function area(t) {
    var r = t.getBoundingClientRect(), L = r.left, T = r.top, R = r.right, B = r.bottom;
    var kids = t.querySelectorAll('*');
    for (var i = 0; i < kids.length && i < 40; i++) {
      var q = kids[i].getBoundingClientRect();
      if (q.width < 1 || q.height < 1) continue;
      if (q.left < L) L = q.left; if (q.top < T) T = q.top; if (q.right > R) R = q.right; if (q.bottom > B) B = q.bottom;
    }
    return { l: L, t: T, r: R, b: B };
  }
  function inside(t, h) { return !!h && (h === t || t.contains(h)); }
  // 広告がいま本当に見えているか（かくした画面の中・透明・visibility:hidden ではない）
  function shownAd(t) {
    if (getComputedStyle(t).visibility === 'hidden') return false;
    for (var p = t; p && p !== document.documentElement; p = p.parentElement) if (parseFloat(getComputedStyle(p).opacity) < 0.1) return false;
    return true;
  }
  // 広告 t が、見えているボタン・リンクの上に重なっているか
  function covers(t) {
    var a = area(t);
    if (a.r - a.l < 1 || a.b - a.t < 1) return false;
    var W = innerWidth, H = innerHeight, big = W * H * 0.5;
    var list = document.querySelectorAll(CTRL), hit = false;
    var hadCls = t.classList.contains('nk-ad-covered'), pe = t.style.pointerEvents, vis = t.style.visibility;
    if (hadCls) t.classList.remove('nk-ad-covered');
    t.style.pointerEvents = 'auto';   // 押せなくしてある広告でも、上に描かれているかを調べられるように
    var own = t.getBoundingClientRect(), seen = shownAd(t);
    try {
      for (var i = 0; i < list.length && !hit; i++) {
        var e = list[i];
        if (t.contains(e) || e.contains(t)) continue;
        var q = e.getBoundingClientRect();
        if (q.width < 2 || q.height < 2 || q.width * q.height > big) continue;
        var fx = [0.1, 0.5, 0.9], fy = [0.15, 0.5, 0.85];
        // ボタンが広告の枠の上に乗っている
        var l2 = Math.max(q.left, own.left, 0), r2 = Math.min(q.right, own.right, W), t2 = Math.max(q.top, own.top, 0), b2 = Math.min(q.bottom, own.bottom, H);
        if (seen && r2 - l2 >= 1 && b2 - t2 >= 1) {
          t.style.visibility = vis;
          for (var u2 = 0; u2 < 3 && !hit; u2++) for (var v2 = 0; v2 < 3 && !hit; v2++)
            if (inside(e, document.elementFromPoint(l2 + (r2 - l2) * fx[u2], t2 + (b2 - t2) * fy[v2]))) hit = true;
          if (hit) break;
        }
        // 広告がボタンの上に乗っている
        var l = Math.max(q.left, a.l, 0), r = Math.min(q.right, a.r, W), tp = Math.max(q.top, a.t, 0), b = Math.min(q.bottom, a.b, H);
        if (r - l < 1 || b - tp < 1) continue;
        for (var u = 0; u < 3 && !hit; u++) for (var v = 0; v < 3 && !hit; v++) {
          var x = l + (r - l) * fx[u], y = tp + (b - tp) * fy[v];
          t.style.visibility = vis;
          if (!inside(t, document.elementFromPoint(x, y))) continue;   // ここでは広告が上に描かれていない（切れている・下にある）
          t.style.visibility = 'hidden';
          if (inside(e, document.elementFromPoint(x, y))) hit = true;  // 広告がなければ、ここにボタンが見えている
        }
      }
    } finally {
      t.style.pointerEvents = pe; t.style.visibility = vis;
      if (hadCls) t.classList.add('nk-ad-covered');
    }
    return hit;
  }
  var busy = false, raf = 0;
  function check() {
    if (busy) return; busy = true;
    var any = false, list = targets(), now = Date.now();
    try {
      for (var i = 0; i < list.length; i++) {
        var t = list[i], r = t.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) { t.__nkClear = 0; continue; }
        any = true;
        if (covers(t)) { t.classList.add('nk-ad-covered'); t.__nkClear = 0; }
        else if (t.classList.contains('nk-ad-covered')) {
          if (!t.__nkClear) t.__nkClear = now;
          else if (now - t.__nkClear >= SHOW_AFTER) { t.classList.remove('nk-ad-covered'); t.__nkClear = 0; }
        }
      }
    } catch (e) { }
    busy = false;
    // 広告が出ている間は1コマごとに確かめる（出ていない間は下の setInterval だけ）
    if (any && !raf) raf = requestAnimationFrame(function () { raf = 0; check(); });
  }
  window.nkAdGuardCheck = check;
  setInterval(check, 250);
  addEventListener('resize', check);
  addEventListener('orientationchange', check);
  addEventListener('scroll', check, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
})();
