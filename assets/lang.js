/* N.K. Works 共通：言語の切り替え（トップ・ゲーム一覧の日本語版と /en/ /ko/ /zh/ /tw/ 版）
 * 使い方：ヘッダーに .langs（言語のリンク）を置き、ページの最後で <script src="/assets/lang.js" defer></script> を読み込む。
 * ・.langs のリンクを押したら、選んだ言語を覚える（localStorage の nkw_lang。各ゲームの言語切り替えと共通）
 * ・日本語のトップ・一覧を開いた人を、その人の言語の版へ自動で送るのは、日本語ページの <head> にある1行の <script>
 *   （前に選んだ言語 → このタブで見ていた言語 → スマホ・ブラウザの言語 → 英語。日本語の人と検索ロボットは送らない）
 * ・/en/ などを直接開いた人の言語がそのページとちがう時は、いちばん上に「한국어로 보기」のような帯を出す
 *   （リンクで来たページなので勝手には移動しない）。×で閉じたら次からは出さない
 * ・確認用：URL に ?nklang=ko のように付けると、その言語の人として帯を出す
 */
(function () {
  'use strict';
  // ===== [SEC:CONFIG] =====
  var KEY = 'nkw_lang';          // 選んだ言語（ゲームと共通）
  var OFF = 'nkw_lang_bar';      // 帯を閉じたしるし
  var FALLBACK = 'en';           // どの言語にも合わない人に案内する言語
  var BOT = /bot|crawl|spider|slurp|mediapartners|googleother|inspectiontool|lighthouse|headless|preview|facebookexternalhit/i;   // 検索ロボットなど（帯を出さない）
  var TEXT = {                   // 帯の言葉（案内する言語で書く）
    ja: ['このサイトは日本語でも見られます。', '日本語で見る', '閉じる'],
    en: ['This site is available in English.', 'View in English', 'Close'],
    ko: ['이 사이트는 한국어로도 볼 수 있습니다.', '한국어로 보기', '닫기'],
    zh: ['本站提供简体中文版。', '切换到简体中文', '关闭'],
    tw: ['本站提供繁體中文版。', '切換到繁體中文', '關閉']
  };

  // ===== [SEC:切り替え] =====
  var box = document.querySelector('.langs');
  if (!box) return;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  // 言語コードをそろえる：台湾・香港・マカオ・繁体字指定の中国語は tw、そのほかの中国語は zh
  function norm(s) { s = String(s || '').toLowerCase(); return (s === 'tw' || /^zh-(tw|hk|mo|hant)/.test(s)) ? 'tw' : s.slice(0, 2); }

  var href = {}, here = null;
  Array.prototype.forEach.call(box.querySelectorAll('a[data-lang]'), function (a) {
    var l = a.getAttribute('data-lang');
    href[l] = a.getAttribute('href');
    if (a.getAttribute('aria-current') === 'true') here = l;
    a.addEventListener('click', function () { set(KEY, l); });
  });
  if (!here) return;
  // 英語版などを見ている間は、ゲームのホームボタンで日本語トップに戻っても同じ言語の版へ送る（このタブを閉じるまで）
  try { if (here === 'ja') sessionStorage.removeItem('nkw_site'); else sessionStorage.setItem('nkw_site', here); } catch (e) {}

  // ===== [SEC:案内の帯] =====
  function want() {
    var q = /[?&]nklang=([a-z-]+)/i.exec(location.search);
    if (q && href[norm(q[1])]) return norm(q[1]);
    var s = norm(get(KEY));
    if (href[s]) return s;
    var ls = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
    for (var i = 0; i < ls.length; i++) { var n = norm(ls[i]); if (href[n]) return n; }
    return FALLBACK;
  }
  var w = want();
  if (w === here || !href[w] || !TEXT[w] || get(OFF) === '0' || BOT.test(navigator.userAgent)) return;

  var bar = document.createElement('div');
  bar.className = 'lang-bar';
  bar.lang = ({ zh: 'zh-Hans', tw: 'zh-Hant' })[w] || w;
  var msg = document.createElement('span');
  msg.textContent = TEXT[w][0];
  var go = document.createElement('a');
  go.href = href[w] + location.hash;
  go.textContent = TEXT[w][1];
  go.addEventListener('click', function () { set(KEY, w); });
  var x = document.createElement('button');
  x.type = 'button';
  x.setAttribute('aria-label', TEXT[w][2]);
  x.textContent = '×';
  x.addEventListener('click', function () { set(OFF, '0'); bar.remove(); });
  bar.appendChild(msg); bar.appendChild(go); bar.appendChild(x);
  document.body.insertBefore(bar, document.body.firstChild);
})();
