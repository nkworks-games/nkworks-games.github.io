/* N.K. Works 共通：広告を「かくさない」ための見張り（2026-12-08 AdSense の規約に合わせて作り直し）
 * AdSense の規約では、一度出した広告をかくす（display:none・visibility:hidden・透明にする）のは禁止。
 * そこで、広告はかくさずに「ページから取りのぞく」。
 * ・広告の入った画面が見えなくなったら（画面の切りかえ・枠を display:none にした・透明にした等）、その広告を取りのぞく。
 *   ページの変化をすぐ見つけて（MutationObserver）、画面が描き直される前に取りのぞく。
 *   次にその画面を開いた時は、各ゲームの広告の処理が新しい広告を入れる（遊び終わる・ボタンを押すなど、プレイヤーの操作のあと）。
 * ・広告がボタンやリンクに重なったら（ボタンが広告の上に乗っている時も）、その広告を取りのぞく。
 *   空になった外側の箱だけは、ボタンをふさがないように見えなくする（中に広告がないので規約の問題はない）。
 *   その画面を一度閉じるまでは、同じ枠に入れ直さないように、枠に data-nk-ad-blocked を付ける。
 * ・AdSense が広告の高さを勝手に大きくした時や、画面の大きさ・結果画面の中身が変わった時も、1コマごとに確かめる。
 * ・見張らないもの：画面の下に出しっぱなしにする枠（data-nk-ad="sticky" の中）、AdSense の自動広告（全画面広告など）、
 *   data-nk-guard="off" の中、画面の半分より大きいボタン（画面全体をタップする場所など）。
 *   .ad-box の中（トップ・紹介ページの文章の間の広告。流すと上に付いてくる言語の帯の下を通るだけなので、重なりに数えない）。
 * 使い方：<script src="/assets/nk-ad-guard.js" defer></script>
 *         （nk-ads.js と nk-ad-gate.js を使っているゲームは、そちらが自動で読み込む）
 */
(function () {
  'use strict';
  if (window.__nkAdGuard) return; window.__nkAdGuard = true;
  var css = document.createElement('style');
  // 中の広告を取りのぞいたあとの「空の箱」だけに付ける（広告が入っている箱には付けない）
  css.textContent = '.nk-ad-covered{visibility:hidden!important;pointer-events:none!important}';
  (document.head || document.documentElement).appendChild(css);

  var CTRL = 'button,a[href],input:not([type=hidden]),select,textarea,label,summary,[role=button],[role=link],[role=tab],[onclick],[data-act],[tabindex]:not([tabindex="-1"])';
  var AD = 'ins.adsbygoogle,.nk-ad-test';

  // 見張る広告（自動広告・出しっぱなしの枠・見張りオフの中はのぞく）
  function ads() {
    var out = [], list = document.querySelectorAll(AD);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.tagName === 'INS' && (!e.hasAttribute('data-ad-slot') || e.classList.contains('adsbygoogle-noablate') ||
        e.hasAttribute('data-vignette-loaded') || e.hasAttribute('data-anchor-status'))) continue;
      if (e.closest('[data-nk-ad="sticky"],[data-nk-guard="off"],.ad-box')) continue;
      out.push(e);
    }
    return out;
  }
  // 広告だけを入れている外側の箱（.nk-ad など）まで広げる。重なりはこの箱で調べ、広告を取りのぞいたあとは空の箱だけを見えなくする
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
  // いま画面に出ているか（display:none の中・visibility:hidden・透明 ではない）。高さ0でも表示中ならあり
  function shown(e) {
    if (!e || !e.isConnected) return false;
    if (e === document.body || e === document.documentElement) return true;
    if (!e.getClientRects().length) return false;
    if (getComputedStyle(e).visibility === 'hidden') return false;
    for (var p = e; p && p !== document.documentElement; p = p.parentElement) if (parseFloat(getComputedStyle(p).opacity) < 0.1) return false;
    return true;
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
  // 広告の箱 t が、見えているボタン・リンクと重なっているか
  // （調べる間だけ一瞬 visibility を変えるが、同じ処理の中で元に戻すので画面には出ない）
  function covers(t) {
    var a = area(t);
    if (a.r - a.l < 1 || a.b - a.t < 1) return false;
    var W = innerWidth, H = innerHeight, big = W * H * 0.5;
    var list = document.querySelectorAll(CTRL), hit = false;
    var pe = t.style.pointerEvents, vis = t.style.visibility;
    t.style.pointerEvents = 'auto';   // 押せなくしてある箱でも、上に描かれているかを調べられるように
    var own = t.getBoundingClientRect();
    try {
      for (var i = 0; i < list.length && !hit; i++) {
        var e = list[i];
        if (t.contains(e) || e.contains(t)) continue;
        var q = e.getBoundingClientRect();
        if (q.width < 2 || q.height < 2 || q.width * q.height > big) continue;
        var fx = [0.1, 0.5, 0.9], fy = [0.15, 0.5, 0.85];
        // ボタンが広告の枠の上に乗っている
        var l2 = Math.max(q.left, own.left, 0), r2 = Math.min(q.right, own.right, W), t2 = Math.max(q.top, own.top, 0), b2 = Math.min(q.bottom, own.bottom, H);
        if (r2 - l2 >= 1 && b2 - t2 >= 1) {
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
    }
    return hit;
  }
  // 広告を取りのぞく。overlap＝ボタンと重なったため（空の箱を見えなくして、画面を閉じるまで入れ直さない）
  function drop(e, w, overlap) {
    var box = e.parentElement;
    e.remove();
    if (overlap) {
      if (w !== e && !w.querySelector(AD)) w.classList.add('nk-ad-covered');
      if (box) box.setAttribute('data-nk-ad-blocked', '1');
    }
  }
  var busy = false, raf = 0, mo = null;
  // full＝ボタンとの重なりも調べる（重いので1コマごと。ページの変化を見つけた時は「見えなくなった広告」だけ調べる）
  function check(full) {
    if (busy) return; busy = true;
    var any = false;
    try {
      // 空の箱の後始末：新しい広告が入った箱は見えるように戻す。画面を閉じた箱は印を消す（次に開いた時は入れ直せる）
      var marks = document.querySelectorAll('.nk-ad-covered,[data-nk-ad-blocked]');
      for (var k = 0; k < marks.length; k++) {
        var m = marks[k];
        if (m.querySelector(AD)) m.classList.remove('nk-ad-covered');
        else if (!shown(m.parentElement)) { m.classList.remove('nk-ad-covered'); m.removeAttribute('data-nk-ad-blocked'); }
      }
      var list = ads();
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (shown(e)) {
          e.__nkShown = true; any = true;
          if (full) { var w = wrap(e); if (covers(w)) drop(e, w, true); }
        } else if (e.__nkShown) drop(e, e, false);   // 一度出た広告の画面が閉じた → かくさずに取りのぞく
      }
    } catch (err) { }
    if (mo) mo.takeRecords();   // 上で自分が変えた分は、ページの変化として数えない
    busy = false;
    // 広告が出ている間は1コマごとに確かめる（出ていない間は下の setInterval だけ）
    if (any && !raf) raf = requestAnimationFrame(function () { raf = 0; check(true); });
  }
  window.nkAdGuardCheck = function () { check(true); };
  if (window.MutationObserver) {
    mo = new MutationObserver(function () { if (document.querySelector(AD)) check(false); });
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  }
  setInterval(function () { check(true); }, 250);
  addEventListener('resize', function () { check(true); });
  addEventListener('orientationchange', function () { check(true); });
  addEventListener('scroll', function () { check(true); }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { check(true); }); else check(true);
})();
