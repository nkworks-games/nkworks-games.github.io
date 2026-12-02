/* N.K. Works 共通：タイトル画面・結果画面の 320x50 バナー（AdSense「ゲーム用バナー」）
 * 使い方：広告を出したい場所に <div class="nk-ad" data-nk-ad></div> を置き、
 *         ページの最後で <script src="/assets/nk-ads.js" defer></script> を読み込む。
 * ・nkworks-games.com で開いた時だけ広告を読み込む（ほかの場所では枠ごと出さない）
 * ・枠が画面に見えた時に1回だけ広告を入れる（見えていない枠に入れると広告が出ないため）
 * ・広告が来なかった時（unfilled）は枠をたたむ
 * ・確認用：URL に ?nkadtest を付けると、どこで開いても灰色の仮の枠を出す
 * ・トップなどスクロールするページで画面の下に出しっぱなしにする枠は data-nk-ad="sticky" にする
 *   （ページの下に余白をあけるので、下の方のボタンもスクロールすれば押せる。隠れる判定はしない）
 * ・結果画面の枠は data-nk-ad="result" にする。読み込みのタグに data-published="2026-11-30"（サイトの公開日）を
 *   付けると、結果画面の広告は公開日の7日後から出る（タイトル画面の広告は公開日から出る）
 */
(function () {
  'use strict';
  var CLIENT = 'ca-pub-2073267239630350';
  var SLOT = '6261635446';
  var LIVE = /(^|\.)nkworks-games\.com$/.test(location.hostname);
  var TEST = !LIVE && /[?&]nkadtest\b/.test(location.search);
  if (window.__nkAds) return; window.__nkAds = true;
  var me = document.currentScript;
  var PUB = me && me.getAttribute('data-published');
  // 結果画面の広告：公開日（日本時間）の7日後から
  // data-result-ads="now" を付けた作品は、7日を待たずに結果画面にも出す（話題になっている時など）
  var RESULT_OK = !PUB || Date.now() >= Date.parse(PUB + 'T00:00:00+09:00') + 7 * 864e5 || (me && me.getAttribute('data-result-ads') === 'now') || /[?&]nkadresult\b/.test(location.search);

  var css = document.createElement('style');
  css.textContent =
    '.nk-ad{display:none}' +
    (LIVE || TEST ?
      // 画面のいちばん下に固定（ゲームごとの並べ方をくずさない）。その分、画面の下にすき間をあける
      '.nk-ad{display:flex;justify-content:center;align-items:center;position:fixed;left:50%;bottom:max(8px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:30;width:320px;max-width:100%;height:50px;margin:0;overflow:hidden}' +
      '.nk-ad-host{padding-bottom:calc(66px + env(safe-area-inset-bottom))!important}' +
      // 画面の下がゲームの操作パネルなどで使えない作品は、class="nk-ad nk-ad-top" で上に出す
      '.nk-ad.nk-ad-top{top:calc(max(8px,env(safe-area-inset-top)) + var(--nk-ad-top,0px));bottom:auto}' +
      '.nk-ad ins{display:inline-block;width:320px;height:50px}' +
      // 押せるのは画面に見えている間だけ（透明にして隠した画面の広告が、遊んでいる時のタップを横取りしないように）
      '.nk-ad.nk-ad-live{pointer-events:auto}' +
      '.nk-ad.nk-ad-empty,.nk-ad.nk-ad-skip{display:none}' +
      '.nk-ad-test{width:320px;height:50px;background:#8a8a8a;color:#fff;font:700 13px/50px sans-serif;text-align:center;opacity:.85}'
      : '');
  document.head.appendChild(css);
  if (!LIVE && !TEST) return;

  function loadLib() {
    if (!LIVE || document.querySelector('script[src*="adsbygoogle.js"]')) return;
    var s = document.createElement('script');
    s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT;
    document.head.appendChild(s);
  }
  function visible(el) {
    if (!el.isConnected) return false;
    var r = el.getBoundingClientRect();   // 親が display:none なら幅0になる
    if (r.width < 200 || r.height < 1) return false;
    if (getComputedStyle(el).visibility === 'hidden') return false;
    for (var p = el.parentElement; p && p !== document.body; p = p.parentElement)
      if (parseFloat(getComputedStyle(p).opacity) < 0.1) return false;   // 透明にして隠している画面
    return true;
  }
  // 画面の下に貼りついている文字やボタン（クレジットなど）が広告の下に隠れる時は、広告の上へずらす
  function lift(el) {
    var host = el.parentElement, a = el.getBoundingClientRect();
    if (!host) return;
    var all = host.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e === el || el.contains(e) || e.hasAttribute('data-nk-lift')) continue;
      var cs = getComputedStyle(e);
      if ((cs.position !== 'absolute' && cs.position !== 'fixed') || cs.bottom === 'auto' || cs.display === 'none') continue;
      var q = e.getBoundingClientRect();
      if (q.width < 2 || q.height < 2 || q.bottom <= a.top || q.top >= a.bottom || q.right <= a.left || q.left >= a.right) continue;
      e.setAttribute('data-nk-lift', e.style.bottom || '');
      e.style.bottom = (parseFloat(cs.bottom) + (q.bottom - a.top) + 6) + 'px';
    }
  }
  // 画面が小さくてボタンやリンクが広告の下に隠れてしまう時は、その画面には広告を出さない
  function blocked(el) {
    var host = el.parentElement, a = el.getBoundingClientRect();
    if (!host) return false;
    var all = host.querySelectorAll('button,a,input,select,textarea,[role=button],[data-act]');
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (el.contains(e)) continue;
      var q = e.getBoundingClientRect();
      if (q.width < 2 || q.height < 2) continue;
      if (q.bottom <= a.top + 2 || q.top >= a.bottom - 2 || q.right <= a.left || q.left >= a.right) continue;
      var cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.1) continue;
      return true;
    }
    return false;
  }
  function fill(el) {
    el.setAttribute('data-nk-done', '1');
    var sticky = el.getAttribute('data-nk-ad') === 'sticky';
    if (!sticky) lift(el);
    if (!sticky && blocked(el)) {
      el.classList.add('nk-ad-skip');
      var h = el.parentElement, lifted = h ? h.querySelectorAll('[data-nk-lift]') : [];
      for (var k = 0; k < lifted.length; k++) { lifted[k].style.bottom = lifted[k].getAttribute('data-nk-lift'); lifted[k].removeAttribute('data-nk-lift'); }
      if (h && !h.querySelector('.nk-ad:not(.nk-ad-skip)')) { h.classList.remove('nk-ad-host'); h.setAttribute('data-nk-nohost', '1'); }
      return;
    }
    el.classList.add('nk-ad-live');
    if (TEST) { el.innerHTML = '<div class="nk-ad-test">広告（320×50）</div>'; return; }
    loadLib();
    el.innerHTML = '<ins class="adsbygoogle" data-ad-client="' + CLIENT + '" data-ad-slot="' + SLOT + '"></ins>';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { }
    var ins = el.firstChild, n = 0;
    var t = setInterval(function () {   // 広告が来なかったら枠をたたむ
      var st = ins.getAttribute('data-ad-status');
      if (st === 'unfilled') { el.classList.add('nk-ad-empty'); clearInterval(t); }
      else if (st === 'filled' || ++n > 30) clearInterval(t);
    }, 1000);
  }
  function scan() {
    var done = document.querySelectorAll('[data-nk-ad][data-nk-done]');
    for (var j = 0; j < done.length; j++) done[j].classList.toggle('nk-ad-live', !done[j].classList.contains('nk-ad-skip') && visible(done[j]));
    var list = document.querySelectorAll('[data-nk-ad]:not([data-nk-done])');
    for (var i = 0; i < list.length; i++) {
      if (!RESULT_OK && list[i].getAttribute('data-nk-ad') === 'result') {   // 公開から1週間は結果画面に出さない
        list[i].setAttribute('data-nk-done', '1'); list[i].classList.add('nk-ad-skip'); continue;
      }
      var p = list[i].parentElement;
      if (p && !list[i].classList.contains('nk-ad-top') && !p.hasAttribute('data-nk-nohost') && !p.classList.contains('nk-ad-host')) p.classList.add('nk-ad-host');
      // 画面が出てくる動きが終わるのを待つ（見えた状態が0.6秒ほど続いたら入れる）
      var el = list[i];
      if (!visible(el)) { el.__nkSeen = 0; continue; }
      if ((el.__nkSeen = (el.__nkSeen || 0) + 1) >= 3) fill(el);
    }
  }
  scan();
  setInterval(scan, 300);
})();
