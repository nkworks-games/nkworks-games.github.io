/* N.K. Works 共通：タイトル画面・結果画面の 320x50 バナー（AdSense「ゲーム用バナー」）
 * 使い方：広告を出したい場所に <div class="nk-ad" data-nk-ad></div> を置き、
 *         ページの最後で <script src="/assets/nk-ads.js" defer></script> を読み込む。
 * ・nkworks-games.com で開いた時だけ広告を読み込む（ほかの場所では枠ごと出さない）
 * ・開いた直後のタイトル画面には出さない。1回遊んで結果画面まで来たら、結果画面に出す。
 *   そのあとタイトル画面に戻った時は、タイトル画面にも出す（ページを開き直すと、また最初から）
 * ・枠が画面に見えた時に広告を入れる（見えていない枠に入れると広告が出ないため）
 * ・その画面を閉じたら、広告はかくさずに取りのぞく（AdSense の規約で、出した広告をかくすのは禁止）。
 *   次にその画面を開いた時に、新しい広告を入れる
 * ・広告が来なかった時（unfilled）は枠をたたむ
 * ・確認用：URL に ?nkadtest を付けると、どこで開いても灰色の仮の枠を出す
 * ・トップなどスクロールするページで画面の下に出しっぱなしにする枠は data-nk-ad="sticky" にする
 *   （ページの下に余白をあけるので、下の方のボタンもスクロールすれば押せる。隠れる判定はしない）
 *   広告が入っている間は、後ろに画面の幅いっぱいの帯（.nk-ad-band）をしいて、ページの文字が透けないようにする
 * ・結果画面の枠は data-nk-ad="result" にする（新作も公開日から出す。data-published は今は使っていない）
 * ・出したあとも nk-ad-guard.js が見張り、ボタンやリンクにかぶったら広告を取りのぞく（その画面を閉じるまで入れ直さない）
 * ・結果画面にこの枠ではない自前の広告だけを出すゲームは、結果画面で window.dispatchEvent(new Event('nk-ad-played')) を送る
 *   （結果画面まで来たことになり、そのあとタイトル画面に戻った時にバナーが出る）
 * ・結果画面の前から広告を出したいゲームは、ゲームが終わって操作を受けつけなくなった時（結果画面の直前の演出の前）に
 *   window.dispatchEvent(new Event('nk-ad-pre')) を送る（2026-12-13 追加。結果画面ですぐ閉じられて広告が映らないのを減らすため）
 *   → 0.3秒あけて（まだ動いている指で誤タップしないように）、画面の下（結果画面の枠と同じ場所）に広告を出す。
 *     結果画面に入っても入れ直さず、同じ広告を出し続ける（1回遊ぶごとに広告は1回）。結果画面を閉じたら取りのぞく。
 *     遊ぶ画面のボタンにかかる時・結果画面の前にボタンが押された時・12秒たっても結果画面が出ない時は、出さない／取りのぞく。
 *   合図を送らないゲームは、今までどおり結果画面が出てから入れる。
 * ・30秒ルール（2026-12-14 追加）：前の広告を入れてから30秒たっていない時は、新しい広告を入れない（その画面は広告なし）。
 *   すぐ「もう一度」を押す人に、見られないまま消える広告を何度も出さないため。画面の下に出しっぱなしの枠（sticky）は数えない
 * ・広告ユニットは置き場所ごとに分ける（2026-12-14 追加。どこが稼いでいるかを AdSense の「広告ユニット別」で比べるため）：
 *   result＝結果画面、pre＝ゲームが終わった瞬間から結果画面まで、title＝タイトル画面など、play＝遊んでいる間、sticky＝画面の下に出しっぱなし。
 *   遊んでいる間に出す枠は data-nk-place="play" を付ける（付けない時は title として数える）
 * ・結果画面の「次はこれ」カード（/assets/nk-next.js）も、ここから読み込む
 */
(function () {
  'use strict';
  var CLIENT = 'ca-pub-2073267239630350';
  var SLOT = '6261635446';   // 古い共通の広告ユニット（ゲーム用バナー）。下の SLOTS に無い時に使う
  // 置き場所ごとの広告ユニット（AdSense の広告ユニット名：ゲーム結果画面バナー・ゲーム終了直後バナー・ゲームタイトル画面バナー・
  //   ゲームプレイ中バナー・画面下固定バナー（トップ・紹介））
  var SLOTS = { result: '3149178870', pre: '5695130362', title: '2168762982', play: '6816640342', sticky: '4190477007' };
  var COOL = 30000;          // 30秒ルール：前の広告を入れてから、次の広告を入れられるまで（ミリ秒）
  var LIVE = /(^|\.)nkworks-games\.com$/.test(location.hostname);
  var TEST = !LIVE && /[?&]nkadtest\b/.test(location.search);
  if (window.__nkAds) return; window.__nkAds = true;
  // 30秒ルール：最後に広告を入れた時刻（nk-ad-gate.js と共通）
  function cooling() { return Date.now() - (window.__nkAdLast || 0) < COOL; }
  var played = false;   // 結果画面を1回でも見たか（見るまではタイトル画面に広告を出さない）
  window.addEventListener('nk-ad-played', function () { played = true; });
  // ゲームが終わった合図（nk-ad-pre）で出す、結果画面の前からの広告
  var PRE_DELAY = 300, PRE_MAX = 12000;   // 合図から広告を入れるまで（ミリ秒）／結果画面が出るのを待つ長さ（ミリ秒）
  var pre = null, preState = 0, preAt = 0;   // preState：0＝出していない 1＝結果画面を待っている 2＝結果画面が出た
  window.addEventListener('nk-ad-pre', function () {
    played = true;
    if (preState || (!LIVE && !TEST)) return;
    preState = 1; preAt = Date.now();
  });
  // 結果画面の前にボタンが押された（最初からやり直す・ホームなど）→ 広告は出さない／取りのぞく
  document.addEventListener('click', function (e) {
    if (preState === 1 && e.target && e.target.closest && e.target.closest('button,a,[role=button]') && !(pre && pre.contains(e.target))) preEnd();
  }, true);

  var css = document.createElement('style');
  css.textContent =
    '.nk-ad{display:none}' +
    (LIVE || TEST ?
      // 画面のいちばん下に固定（ゲームごとの並べ方をくずさない）。その分、画面の下にすき間をあける
      '.nk-ad{display:flex;justify-content:center;align-items:center;position:fixed;left:50%;bottom:max(8px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:30;width:320px;max-width:100%;height:50px;max-height:50px!important;margin:0;overflow:hidden!important}' +
      '.nk-ad-host{padding-bottom:calc(66px + env(safe-area-inset-bottom))!important}' +
      // 画面の下がゲームの操作パネルなどで使えない作品は、class="nk-ad nk-ad-top" で上に出す
      '.nk-ad.nk-ad-top{top:calc(max(8px,env(safe-area-inset-top)) + var(--nk-ad-top,0px));bottom:auto}' +
      // AdSense が広告の高さを勝手に大きくしても、枠から上にはみ出さない
      '.nk-ad ins{display:inline-block;width:320px;height:50px;max-height:50px!important;overflow:hidden!important}' +
      // 押せるのは画面に見えている間だけ（透明にして隠した画面の広告が、遊んでいる時のタップを横取りしないように）
      '.nk-ad{pointer-events:none}' +
      '.nk-ad.nk-ad-live{pointer-events:auto}' +
      '.nk-ad.nk-ad-empty,.nk-ad.nk-ad-skip{display:none}' +
      // 画面の下に出しっぱなしの枠（sticky）は、広告が入っている間だけ、画面の幅いっぱいの帯を後ろにしく
      // （文字だけの広告は後ろが透けるので、ページの文字が広告に重なって見えないように）
      '.nk-ad-band{display:none;position:fixed;left:0;right:0;bottom:0;height:calc(max(8px,env(safe-area-inset-bottom)) + 58px);background:var(--bg,#fbf7ed);border-top:1px solid var(--line,#e4dccb);z-index:29}' +
      '.nk-ad.nk-ad-live.nk-ad-filled+.nk-ad-band{display:block}' +
      '.nk-ad-test{width:320px;height:50px;background:#8a8a8a;color:#fff;font:700 13px/50px sans-serif;text-align:center;opacity:.85}'
      : '');
  document.head.appendChild(css);
  if (!LIVE && !TEST) return;
  // sticky の枠のすぐ後ろに帯を1つ置く（出すかどうかは上の CSS で決める）
  var stk = document.querySelectorAll('[data-nk-ad="sticky"]');
  for (var b = 0; b < stk.length; b++) {
    var nx = stk[b].nextElementSibling;
    if (nx && nx.classList.contains('nk-ad-band')) continue;
    var band = document.createElement('div'); band.className = 'nk-ad-band';
    stk[b].parentNode.insertBefore(band, stk[b].nextSibling);
  }
  // 広告がボタンにかぶっていないか・閉じた画面に残っていないかを、ずっと見張る（かくさずに取りのぞく）
  if (!document.querySelector('script[src*="nk-ad-guard.js"]')) { var g = document.createElement('script'); g.src = '/assets/nk-ad-guard.js'; g.defer = true; document.head.appendChild(g); }
  // 結果画面の「次はこれ」カード（ほかのゲームへの案内）
  if (!document.querySelector('script[src*="nk-next.js"]')) { var nx = document.createElement('script'); nx.src = '/assets/nk-next.js'; nx.defer = true; document.head.appendChild(nx); }
  if (!document.querySelector('script[src*="nk-visit.js"]')) { var nv = document.createElement('script'); nv.src = '/assets/nk-visit.js'; nv.defer = true; document.head.appendChild(nv); }   // 「また来た人」を数える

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
  // ボタンが、広告の場所にかからないスクロールする箱（結果のカードなど）の中にあるか。
  // その箱の外にはみ出した部分は見えないので、スクロールしても広告の下には来ない
  function inClearBox(e, a) {
    for (var p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      var r = p.getBoundingClientRect();
      if (r.width >= 2 && r.height >= 2 && (r.bottom <= a.top + 2 || r.top >= a.bottom - 2 || r.right <= a.left || r.left >= a.right)) return true;
    }
    return false;
  }
  // 画面が小さくてボタンやリンクが広告の下に隠れてしまう時は、その画面には広告を出さない
  function blocked(el) {
    var host = el.parentElement, a = el.getBoundingClientRect();
    if (!host) return false;
    var all = host.querySelectorAll('button,a,input,select,textarea,[role=button],[data-act]');
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (el.contains(e) || inClearBox(e, a)) continue;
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
    var kind = el.getAttribute('data-nk-ad'), sticky = kind === 'sticky';
    var place = sticky ? 'sticky' : kind === 'result' ? 'result' : (el.getAttribute('data-nk-place') || 'title');
    if (!sticky) lift(el);
    if (!sticky && (cooling() || blocked(el))) {   // 30秒ルール、またはボタンにかかる → この画面では出さない
      el.classList.add('nk-ad-skip');
      var h = el.parentElement, lifted = h ? h.querySelectorAll('[data-nk-lift]') : [];
      for (var k = 0; k < lifted.length; k++) { lifted[k].style.bottom = lifted[k].getAttribute('data-nk-lift'); lifted[k].removeAttribute('data-nk-lift'); }
      if (h && !h.querySelector('.nk-ad:not(.nk-ad-skip)')) { h.classList.remove('nk-ad-host'); h.setAttribute('data-nk-nohost', '1'); }
      return;
    }
    el.classList.add('nk-ad-live');
    putAd(el, place);
  }
  // 枠に広告を入れる（結果画面の前からの広告も、これを使う）
  function putAd(el, place) {
    if (place !== 'sticky') window.__nkAdLast = Date.now();   // 30秒ルールの時計（出しっぱなしの枠は数えない）
    if (TEST) { el.innerHTML = '<div class="nk-ad-test" data-place="' + place + '">広告（320×50）' + place + '</div>'; return; }
    loadLib();
    // 大きさを 320×50 に決めて、スマホで画面の幅いっぱいに広がる広告（full-width）にしない
    el.innerHTML = '<ins class="adsbygoogle" style="display:inline-block;width:320px;height:50px" data-ad-client="' + CLIENT + '" data-ad-slot="' + (SLOTS[place] || SLOT) + '" data-full-width-responsive="false"></ins>';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { }
    var ins = el.firstChild, n = 0;
    var t = setInterval(function () {   // 広告が来なかったら枠をたたむ
      if (!ins.isConnected) { clearInterval(t); return; }   // もう取りのぞいた広告（次の新しい広告の枠はたたまない）
      var st = ins.getAttribute('data-ad-status');
      if (st === 'unfilled') { el.classList.add('nk-ad-empty'); el.setAttribute('data-nk-unfilled', '1'); clearInterval(t); }
      else if (st === 'filled' || ++n > 30) clearInterval(t);
    }, 1000);
  }
  // 枠が入っている画面（親）が、いま出ているか。枠そのものは、たたんでいると幅0になるので親で調べる
  function hostShown(el) {
    var h = el.parentElement;
    if (!h || h === document.body) return true;
    if (!h.getClientRects().length || getComputedStyle(h).visibility === 'hidden') return false;
    for (var p = h; p && p !== document.body; p = p.parentElement) if (parseFloat(getComputedStyle(p).opacity) < 0.1) return false;
    return true;
  }
  // 画面を閉じた枠：広告を取りのぞいて、次に開いた時にまた入れられるようにもどす
  function unfill(el) {
    el.innerHTML = '';
    el.removeAttribute('data-nk-done'); el.removeAttribute('data-nk-ad-blocked'); el.removeAttribute('data-nk-unfilled');
    el.classList.remove('nk-ad-live', 'nk-ad-empty', 'nk-ad-skip', 'nk-ad-covered', 'nk-ad-filled');
    el.__nkSeen = 0;
  }
  // ===== 結果画面の前からの広告（nk-ad-pre の合図があった時だけ動く） =====
  function preShowing() { return preState > 0 && !!pre && !!pre.querySelector('ins.adsbygoogle,.nk-ad-test'); }
  function preEnd() {
    preState = 0;
    if (!pre) return;
    pre.innerHTML = '';
    pre.removeAttribute('data-nk-done'); pre.removeAttribute('data-nk-ad-blocked'); pre.removeAttribute('data-nk-unfilled');
    pre.classList.remove('nk-ad-live', 'nk-ad-empty', 'nk-ad-covered', 'nk-ad-filled');
  }
  function preScan() {
    if (!preState) return;
    var rs = document.querySelectorAll('[data-nk-ad="result"]'), onRes = false;
    for (var i = 0; i < rs.length; i++) if (hostShown(rs[i])) { onRes = true; break; }
    if (!pre) {
      // 画面のいちばん外（body の直下）に、結果画面の枠と同じ場所に出る枠を1つ作る
      pre = document.createElement('div');
      pre.className = 'nk-ad nk-ad-pre' + (rs.length && rs[0].classList.contains('nk-ad-top') ? ' nk-ad-top' : '');
      document.body.appendChild(pre);
    }
    var done = pre.hasAttribute('data-nk-done');
    if (!done) {
      if (onRes || Date.now() - preAt > PRE_MAX) { preEnd(); return; }   // 入れる前に結果画面になった・待ちすぎ → 今までどおり
      if (Date.now() - preAt < PRE_DELAY) return;                         // 指がまだ動いているかもしれないので、少し待つ
      pre.setAttribute('data-nk-done', '1');
      if (cooling() || blocked(pre)) { preEnd(); return; }                // 30秒ルール・遊ぶ画面のボタンにかかる時は出さない
      pre.classList.add('nk-ad-live');
      putAd(pre, 'pre');
      return;
    }
    // ボタンと重なって見張りが取りのぞいた・広告が来なかった → 終わり（結果画面では今までどおりの枠が入る）
    if (!preShowing() || pre.hasAttribute('data-nk-unfilled')) { preEnd(); return; }
    if (onRes) preState = 2;
    else if (preState === 2 || Date.now() - preAt > PRE_MAX) preEnd();   // 結果画面を閉じた（もう1回・タイトルへ）・結果画面が出ないまま
  }
  function scan() {
    preScan();
    var done = document.querySelectorAll('[data-nk-ad][data-nk-done]');
    for (var j = 0; j < done.length; j++) {
      var d = done[j];
      if (d.getAttribute('data-nk-ad') !== 'sticky' && !hostShown(d)) { unfill(d); continue; }
      var has = !!d.querySelector('ins.adsbygoogle,.nk-ad-test');
      if (!has && !d.classList.contains('nk-ad-skip')) {
        // ボタンと重なって取りのぞいた・広告が来なかった → 画面を閉じるまで空のままたたむ
        if (d.hasAttribute('data-nk-ad-blocked') || d.hasAttribute('data-nk-unfilled')) d.classList.add('nk-ad-empty');
        else { unfill(d); continue; }   // 画面が一瞬だけ閉じて取りのぞかれた → 見えたらまた入れる
      }
      d.classList.toggle('nk-ad-live', has && !d.classList.contains('nk-ad-skip') && visible(d));
      // 後ろの帯は、広告が本当に入って見えている時だけ出す（広告ブロックで止められた・隠された時は、空の帯を出さない）
      var ins = d.querySelector('ins.adsbygoogle');
      d.classList.toggle('nk-ad-filled', !!d.querySelector('.nk-ad-test') || (!!ins && ins.getAttribute('data-ad-status') === 'filled' && ins.getBoundingClientRect().height > 0));
    }
    var list = document.querySelectorAll('[data-nk-ad]:not([data-nk-done])');
    for (var i = 0; i < list.length; i++) {
      var p = list[i].parentElement;
      if (p && !list[i].classList.contains('nk-ad-top') && !p.hasAttribute('data-nk-nohost') && !p.classList.contains('nk-ad-host')) p.classList.add('nk-ad-host');
      // 画面が出てくる動きが終わるのを待つ（見えた状態が0.6秒ほど続いたら入れる）
      var el = list[i], kind = el.getAttribute('data-nk-ad');
      if (!visible(el)) { el.__nkSeen = 0; continue; }
      if (kind === 'result') {
        played = true;                                                         // 結果画面まで来た
        if (preShowing()) { el.__nkSeen = 0; continue; }                       // 結果画面の前から出ている広告をそのまま使う（入れ直さない）
      }
      else if (kind !== 'sticky' && !played) { el.__nkSeen = 0; continue; }   // 開いた直後のタイトル画面には出さない
      if ((el.__nkSeen = (el.__nkSeen || 0) + 1) >= 3) fill(el);
    }
  }
  scan();
  setInterval(scan, 300);
})();
