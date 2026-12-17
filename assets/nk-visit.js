/* N.K. Works 共通：「また来た人」を数える（だれかは分からない形で、回数だけ）
 * ・この端末で、前に来た日とちがう日に開いた時だけ、小さな空のページ /count/〇〇/ を見えない枠で1回開く。
 *   そのページの表示回数を Cloudflare Web Analytics の「Page views」で見る（絞り込み：Path に /count/）
 *     /count/again/       … 1〜7日ぶりにまた来た　　/count/again-long/ … 8日以上あいてまた来た
 *     /count/daily-play/  … 「今日の一本」を遊んだ　/count/daily-clear/ … 目標をこえた（この2つは nk-daily.js から）
 * ・端末に残すのは、最後に来た日付だけ（localStorage の nkw_seen）。日付は外へ送らない
 * ・nkworks-games.com で開いた時だけ動く。配信サイト版（iframe の中）では動かない
 */
(function () {
  'use strict';
  if (window.nkCount) return;
  var LIVE = /(^|\.)nkworks-games\.com$/.test(location.hostname), inFrame = false;
  try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
  window.nkCount = function (name) {
    if (!LIVE || inFrame) return;
    var f = document.createElement('iframe');
    f.src = '/count/' + name + '/'; f.title = ''; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(f);
    setTimeout(function () { f.remove(); }, 15000);
  };
  function check() {
    try {
      var d = Math.floor((Date.now() + 9 * 36e5) / 864e5), last = parseInt(localStorage.getItem('nkw_seen') || '', 10);
      if (last === d) return;
      localStorage.setItem('nkw_seen', String(d));
      if (last > 0 && d > last) window.nkCount(d - last > 7 ? 'again-long' : 'again');
    } catch (e) { }
  }
  if (!LIVE || inFrame) return;
  function later() { setTimeout(check, 3000); }     // ゲームの読みこみのじゃまをしない
  // load（全部の読み込み完了）は待たない：広告の読み込みが終わらず、いつまでも来ないことがあるため（2026-12-17 に本番で確認）
  if (document.readyState !== 'loading') later(); else document.addEventListener('DOMContentLoaded', later);
})();
