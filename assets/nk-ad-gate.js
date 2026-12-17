/* N.K. Works 共通：画面の下の帯に出すバナー広告（下に広告の帯があるゲーム用）
 * ・開いた直後と、遊んでいる間は出さない。1回遊んで結果画面まで来たら出す。
 *   そのあとは、結果画面と、タイトル画面など（data-title の画面）の時だけ出す。
 *   遊び始めたら、広告はかくさずに取りのぞく（AdSense の規約で、出した広告をかくすのは禁止）。
 *   空になった帯だけを見えなくし、次に結果画面・タイトル画面を開いた時に新しい広告を入れる。
 *   ページを開き直すと、また最初から（開いた直後は出ない）。
 * 使い方：ページの最後で読み込む
 *   <script src="/assets/nk-ad-gate.js" data-zone="#ad-banner" data-result="#res" data-title="#title" defer></script>
 *   data-zone      … 広告を入れる場所
 *   data-result    … 結果画面（カンマで区切って複数書ける）。ここが画面に見えたら「1回遊んだ」とみなす
 *   data-title     … 1回遊んだ後なら広告を見せてよい画面（タイトル画面など。なくてもよい）
 *   data-ins-style … 広告の枠の大きさ（書かなければ 320×50）
 * ・nkworks-games.com で開いた時だけ広告を読み込む（ほかの場所では何もしない）
 * ・確認用：URL に ?nkadtest を付けると、どこで開いても灰色の仮の枠を出す
 * ・出したあとも nk-ad-guard.js が見張り、ボタンやリンクにかぶったら広告を取りのぞく（画面を閉じるまで入れ直さない）
 * ・30秒ルール（2026-12-14 追加。nk-ads.js と共通）：前の広告を入れてから30秒たっていない時は、その画面には広告を入れない
 * ・広告ユニットは置き場所ごと（result＝結果画面、title＝タイトル画面など。nk-ads.js と同じユニット）
 * ・結果画面の「次はこれ」カード（/assets/nk-next.js）も、ここから読み込む（結果画面は data-result で見分ける）
 */
(function () {
  'use strict';
  var me = document.currentScript;
  if (!me || window.__nkAdGate) return; window.__nkAdGate = true;
  var CLIENT = 'ca-pub-2073267239630350';
  var SLOT = '6261635446';   // 古い共通の広告ユニット。下の SLOTS に無い時に使う
  var SLOTS = { result: '3149178870', title: '2168762982' };   // 置き場所ごとの広告ユニット（nk-ads.js と同じ番号：ゲーム結果画面バナー・ゲームタイトル画面バナー）
  var COOL = 30000;          // 30秒ルール（ミリ秒）
  function cooling() { return Date.now() - (window.__nkAdLast || 0) < COOL; }
  var LIVE = /(^|\.)nkworks-games\.com$/.test(location.hostname);
  var TEST = !LIVE && /[?&]nkadtest\b/.test(location.search);
  if (!LIVE && !TEST) return;
  var RES = me.getAttribute('data-result'), TTL = me.getAttribute('data-title');
  var STYLE = me.getAttribute('data-ins-style') || 'display:inline-block;width:320px;height:50px';
  var zone = document.querySelector(me.getAttribute('data-zone') || '#ad-banner');
  if (!zone || !RES) return;
  var played = false, wasOn = false, seen = 0, skipped = false;
  // 広告がボタンにかぶっていないか・閉じた画面に残っていないかを、ずっと見張る（かくさずに取りのぞく）
  if (!document.querySelector('script[src*="nk-ad-guard.js"]')) { var g = document.createElement('script'); g.src = '/assets/nk-ad-guard.js'; g.defer = true; document.head.appendChild(g); }
  if (!document.querySelector('script[src*="nk-next.js"]')) { var nx = document.createElement('script'); nx.src = '/assets/nk-next.js'; nx.defer = true; document.head.appendChild(nx); }
  if (!document.querySelector('script[src*="nk-visit.js"]')) { var nv = document.createElement('script'); nv.src = '/assets/nk-visit.js'; nv.defer = true; document.head.appendChild(nv); }   // 「また来た人」を数える

  // その画面が、いま本当に見えているか（display:none・透明・visibility:hidden は「見えていない」）
  function shown(sel) {
    var list;
    try { list = document.querySelectorAll(sel); } catch (e) { return false; }
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!el.getClientRects().length) continue;
      if (getComputedStyle(el).visibility === 'hidden') continue;
      var ok = true;
      for (var p = el; p && p !== document.documentElement; p = p.parentElement)
        if (parseFloat(getComputedStyle(p).opacity) < 0.1) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  }
  function fill(place) {
    window.__nkAdLast = Date.now();   // 30秒ルールの時計
    if (TEST) { zone.innerHTML = '<div class="nk-ad-test" style="width:320px;height:50px;background:#8a8a8a;color:#fff;font:700 13px/50px sans-serif;text-align:center;opacity:.85">広告（320×50）</div>'; return; }
    if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
      var s = document.createElement('script');
      s.async = true; s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT;
      document.head.appendChild(s);
    }
    zone.innerHTML = '<ins class="adsbygoogle" style="' + STYLE + '" data-ad-client="' + CLIENT + '" data-ad-slot="' + (SLOTS[place] || SLOT) + '" data-full-width-responsive="false"></ins>';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { }
  }
  function tick() {
    var r = shown(RES), t = !!TTL && shown(TTL);
    if (r) { if (++seen >= 2) played = true; } else seen = 0;   // 結果画面が0.3秒ほど続けて見えたら「1回遊んだ」
    var on = played && (r || t);
    if (on) {
      // 結果画面・タイトル画面を開いた時だけ、新しい広告を入れる（見張りが取りのぞいた時は、閉じるまで入れ直さない）
      // 30秒ルールで入れない時は、その画面を閉じるまで帯ごと見せない
      if (!wasOn) skipped = cooling();
      zone.style.visibility = skipped ? 'hidden' : ''; zone.style.pointerEvents = skipped ? 'none' : '';
      if (!wasOn && !skipped) fill(r ? 'result' : 'title');
    } else {
      if (zone.firstChild) zone.innerHTML = '';   // 先に広告を取りのぞいてから、空になった帯だけを見えなくする
      zone.style.visibility = 'hidden'; zone.style.pointerEvents = 'none';
    }
    wasOn = on;
  }
  tick();
  setInterval(tick, 300);
})();
