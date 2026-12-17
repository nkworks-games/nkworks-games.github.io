/* N.K. Works 共通：「たけちかの今日の一本」
 * 毎日0時（日本時間）に、その日のゲームと目標が1つ決まる。遊ぶとスタンプ（紺）、目標をこえると金のスタンプがもらえる。
 * ・スタンプは「連続◯日」ではなく、たまるだけ。休んでも減らない（iPhoneのSafariは、しばらく来ないと記録が消えることがあるので、連続記録にはしない）
 * ・トップ（<section id="nk-today">）では、今日のゲーム・残り時間・スタンプ帳を出す
 * ・ゲームの中では、トップから来た時（?today=1）に目標を少しの間出し、結果画面のあとでスタンプをおす（1日に多くて2回：はじめて遊んだ時と、目標をこえた時）
 * ・日本語の画面だけで動く。記録はこのブラウザの中だけ（localStorage の nkw_daily）
 * ゲームを足す時：
 *   1) 下の LIST に1行足す（日がずれるので、足した日は今日の一本が変わることがある）
 *   2) そのゲームの </body> の前に <script src="/assets/nk-daily.js" data-game="フォルダ名" defer></script>
 *   3) 結果画面を出す所に  if (window.nkDaily) nkDaily.report(点数);
 * 確認用：URL に ?nkday=20261220 を付けると、その日として動く（記録は別の場所に入れる）
 */
(function () {
  'use strict';
  if (window.nkDaily) return;
  var me = document.currentScript, GAME = me && me.getAttribute('data-game') || '';

  // ===== [SEC:CONFIG] =====
  var BASE = 20805;           // この日（1970年1月1日から数えた日数。2026年12月18日）を LIST の1番目にする
  var SITE = 'https://nkworks-games.com/';
  var TAG = '#たけちかの今日の一本';
  var SLOTS = 10;             // スタンプ帳1枚の数
  var SHOW_AFTER = 1800;      // 結果画面が出てから、スタンプをおすまで（ミリ秒）。先に結果を見てもらう
  // s＝フォルダ名、n＝名前、m＝遊ぶモード（なければふつうに遊ぶ）、g＝目標（1周ごとに順番に使う）、f＝目標の文、u＝単位、b＝光らせるボタン
  var LIST = [
    { s: 'hanbunko', n: 'はんぶんこ', m: '今日のはんぶんこ', g: [180, 210, 240], f: '3品の合計で{n}点以上', u: '点', b: '#dailyBtn' },
    { s: 'burabura-punch', n: 'ぶらぶらパンチ', m: '', g: [380, 450, 550], f: 'パンチ力{n}kg以上', u: 'kg' },
    { s: 'tofu-nukimasu', n: '豆腐、抜きます。', m: '今日の豆腐塔', g: [10, 18, 25], f: '{n}点以上', u: '点', b: '#bDaily' },
    { s: 'unagi-tsukamimasu', n: 'うなぎ、つかみます。', m: '', g: [8, 12, 18], f: '45秒で{n}匹以上', u: '匹' },
    { s: 'hajiki-elevator', n: 'はじきエレベーター', m: '今日のビル', g: [2, 2, 3], f: '星{n}つ以上', u: 'つ星', b: '#tdaily' },
    { s: 'butter-hashimade', n: 'バターは端まで', m: '今日の5枚', g: [250, 300, 350], f: '5枚の合計で{n}点以上', u: '点', b: '#dailyBtn' },
    { s: 'kataguruma', n: '肩車、何人まで。', m: '', g: [5, 6, 8], f: '{n}人以上の肩車', u: '人' }
  ];
  // スタンプの数で変わる称号
  var TITLES = [[1, 'はじめまして'], [3, 'また来た人'], [7, '顔なじみ'], [15, '常連さん'], [30, 'ほぼ店員'], [60, 'もう住んでる'], [100, 'N.K. Works の主']];

  // ===== [SEC:DAY] =====
  var TESTDAY = (location.search.match(/[?&]nkday=(\d{8})/) || [])[1] || '';
  var KEY = TESTDAY ? 'nkw_daily_test' : 'nkw_daily';
  function dayNo() {   // 日本時間での、1970年1月1日からの日数
    if (TESTDAY) return Math.round(Date.UTC(+TESTDAY.slice(0, 4), +TESTDAY.slice(4, 6) - 1, +TESTDAY.slice(6)) / 864e5);
    return Math.floor((Date.now() + 9 * 36e5) / 864e5);
  }
  function ymd(no) { var d = new Date(no * 864e5); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
  function md(no) { var d = new Date(no * 864e5); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate(); }
  function week(no) { return '日月火水木金土'[new Date(no * 864e5).getUTCDay()]; }
  function leftMin() { return Math.ceil((864e5 - (Date.now() + 9 * 36e5) % 864e5) / 6e4); }
  function pick(no) {
    var k = no - BASE, i = ((k % LIST.length) + LIST.length) % LIST.length, g = LIST[i], lap = Math.max(0, Math.floor(k / LIST.length));   // はじめの週は、いちばんやさしい目標
    return { g: g, goal: g.g[((lap % g.g.length) + g.g.length) % g.g.length] };
  }
  function goalText(p) { return p.g.f.replace('{n}', p.goal); }

  // ===== [SEC:SAVE] =====
  // { "20261218": [段階（1＝遊んだ、2＝目標をこえた）, いちばんいい記録] }
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function stamps(o) { return Object.keys(o).sort().map(function (k) { return { d: +k, lv: o[k][0] }; }); }
  function titleOf(n) { var r = ''; TITLES.forEach(function (t) { if (n >= t[0]) r = t[1]; }); return r; }
  function nextTitle(n) { for (var i = 0; i < TITLES.length; i++) if (TITLES[i][0] > n) return TITLES[i]; return null; }
  function count(name) { if (!TESTDAY && window.nkCount) window.nkCount(name); }

  // ===== [SEC:LOOK] =====
  var css = document.createElement('style');
  css.textContent =
    '.nkd-card{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin:0;padding:0;list-style:none}' +
    '.nkd-card li{aspect-ratio:1;border:1.5px dashed #cdbf9f;border-radius:50%;margin:0;display:flex;align-items:center;justify-content:center;font:800 11px/1 system-ui,sans-serif;color:transparent}' +
    '.nkd-card li.s1{border:2px solid #3c5a78;color:#3c5a78;background:rgba(60,90,120,.1);transform:rotate(-8deg)}' +
    '.nkd-card li.s2{border:2px solid #b87308;color:#7d4d00;background:#ffd978;transform:rotate(-8deg)}' +
    '.nkd-card li.s1:nth-child(2n),.nkd-card li.s2:nth-child(2n){transform:rotate(6deg)}' +
    '.nkd-seal{flex:none;width:92px;height:92px;border-radius:50%;border:4px solid #3c5a78;color:#3c5a78;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-10deg);font-family:system-ui,sans-serif;line-height:1;background:rgba(255,255,255,.75)}' +
    '.nkd-seal.gold{border-color:#c47a06;color:#8a5200;background:#ffe7a6}' +
    '.nkd-seal b{font-size:21px;font-weight:900;border:solid currentColor;border-width:2px 0;padding:5px 0;margin:5px 0;width:100%;text-align:center;letter-spacing:.02em}' +
    '.nkd-seal span{font-size:12px;font-weight:800}' +
    /* ゲームの中のお知らせ */
    '.nkd-goal{position:fixed;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9400;pointer-events:none;max-width:calc(100vw - 16px);width:max-content;background:#fffdf7;color:#1e1e1e;border:2px solid #e0703a;border-radius:999px;padding:5px 14px;text-align:center;font:800 13px/1.4 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);transition:opacity .4s;box-sizing:border-box}' +
    '.nkd-goal.out{opacity:0}' +
    '.nkd-hit{animation:nkd-hit 1s ease-in-out 6}' +
    '@keyframes nkd-hit{50%{box-shadow:0 0 0 5px #e0703a}}' +
    '.nkd-back{position:fixed;inset:0;z-index:9500;background:rgba(20,16,10,.55);display:flex;align-items:center;justify-content:center;padding:16px;touch-action:manipulation}' +
    '.nkd-box{width:min(340px,100%);max-height:calc(100dvh - 32px);overflow:auto;background:#fffdf7;color:#1e1e1e;border-radius:20px;padding:18px 16px 14px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.4);font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;box-sizing:border-box}' +
    '.nkd-box .nkd-seal{margin:4px auto 10px}' +
    '.nkd-box h2{font-size:19px;line-height:1.35;margin:0 0 4px;padding:0;border:0;color:inherit;font-weight:900}' +
    '.nkd-box p{font-size:14px;line-height:1.6;margin:0 0 10px;color:#4a463f}' +
    '.nkd-box .nkd-card{margin:0 0 6px}' +
    '.nkd-box .nkd-n{font-size:12.5px;margin:0 0 12px;color:#5c5850}' +
    '.nkd-box a,.nkd-box button{display:flex;align-items:center;justify-content:center;width:100%;min-height:46px;border-radius:12px;border:0;font:800 15px/1.2 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;text-decoration:none;margin-top:8px;cursor:pointer;box-sizing:border-box}' +
    '.nkd-box .x{background:#14110f;color:#fff}.nkd-box .go{background:#e0703a;color:#fff}.nkd-box .sub{background:#f3ecdc;color:#1e1e1e}' +
    '@media (prefers-reduced-motion:no-preference){.nkd-back{animation:nkd-fade .2s}.nkd-back .nkd-seal{animation:nkd-stamp .45s .18s cubic-bezier(.2,.8,.3,1) both}.nkd-back li.new{animation:nkd-stamp .4s .7s cubic-bezier(.2,.8,.3,1) both}}' +
    '@keyframes nkd-fade{from{opacity:0}}' +
    '@keyframes nkd-stamp{0%{opacity:0;transform:rotate(-10deg) scale(2.6)}55%{opacity:1;transform:rotate(-10deg) scale(.92)}100%{transform:rotate(-10deg) scale(1)}}';
  document.head.appendChild(css);

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function seal(lv, no) {
    var s = el('div', 'nkd-seal' + (lv === 2 ? ' gold' : ''));
    s.appendChild(el('span', '', lv === 2 ? 'クリア' : '遊んだ')); s.appendChild(el('b', '', md(no).replace('/', '.'))); s.appendChild(el('span', '', 'たけちか'));
    return s;
  }
  // スタンプ帳（今うめている1枚）。hot＝いまおしたスタンプの日
  function card(o, hot) {
    var a = stamps(o), page = Math.max(0, Math.ceil(a.length / SLOTS) - 1), from = page * SLOTS, ul = el('ul', 'nkd-card');
    for (var i = 0; i < SLOTS; i++) {
      var s = a[from + i], li = el('li', s ? 's' + s.lv : '', s ? String(s.d % 100) : '');
      if (s && s.d === hot) li.classList.add('new');
      if (s) li.setAttribute('aria-label', Math.floor(s.d / 100) % 100 + '月' + s.d % 100 + '日 ' + (s.lv === 2 ? 'クリア' : '遊んだ')); else li.setAttribute('aria-hidden', 'true');
      ul.appendChild(li);
    }
    return { el: ul, page: page + 1, n: a.length };
  }
  function countText(c) {
    if (!c.n) return '遊ぶと1個、目標をこえると金色。休んでも減りません。';
    var nx = nextTitle(c.n);
    return (c.page > 1 ? c.page + '枚目・' : '') + '全部で' + c.n + '個「' + titleOf(c.n) + '」' + (nx ? '　あと' + (nx[0] - c.n) + '個で「' + nx[1] + '」' : '');
  }
  function shareUrl(o, no, p, best) {
    var a = stamps(o), from = Math.max(0, Math.ceil(a.length / SLOTS) - 1) * SLOTS, row = '';
    for (var i = 0; i < SLOTS; i++) row += a[from + i] ? (a[from + i].lv === 2 ? '🟠' : '🔵') : '⚪';
    var clear = o[ymd(no)] && o[ymd(no)][0] === 2;
    var tx = 'たけちかの今日の一本 ' + md(no) + '\n「' + p.g.n + '」' + best + p.g.u + (clear ? ' クリア！' : '') + '（目標' + p.goal + p.g.u + '）\n' + row + '\n' + TAG;
    return 'https://x.com/intent/post?text=' + encodeURIComponent(tx) + '&url=' + encodeURIComponent(SITE);
  }

  // ===== [SEC:GAME] =====
  function isJa() { return /^ja/i.test(document.documentElement.lang || 'ja'); }
  function inFrame() { try { return window.top !== window.self; } catch (e) { return true; } }
  function quiet(box) {   // 下のゲームに、タップやキーを伝えない
    ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'touchmove', 'click', 'wheel', 'keydown', 'keyup'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.stopPropagation(); }); });
  }
  function report(v) {
    v = Number(v);
    var no = dayNo(), p = pick(no);
    if (!GAME || GAME !== p.g.s || !isFinite(v) || !isJa() || inFrame()) return 0;
    var o = load(), k = ymd(no), old = o[k], lv = v >= p.goal ? 2 : 1;
    o[k] = [Math.max(lv, old ? old[0] : 0), Math.max(v, old ? old[1] : v)];
    if (!save(o)) return 0;            // 記録できないブラウザ（プライベートモードなど）では何も出さない
    if (old && old[0] >= lv) return lv; // もう同じスタンプがある
    if (!old) count('daily-play');
    if (lv === 2) count('daily-clear');
    setTimeout(function () { stampBox(lv, v, no, p); }, SHOW_AFTER);
    return lv;
  }
  function stampBox(lv, v, no, p) {
    var prev = document.querySelector('.nkd-back'); if (prev) prev.remove();
    var o = load(), c = card(o, ymd(no)), back = el('div', 'nkd-back'), box = el('div', 'nkd-box');
    back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-label', '今日の一本');
    box.appendChild(seal(lv, no));
    box.appendChild(el('h2', '', lv === 2 ? '今日の一本、クリア！' : /[?&]today=1\b/.test(location.search) ? 'スタンプをおしました' : 'このゲームは「今日の一本」です'));
    var rest = Math.round((p.goal - v) * 10) / 10;
    box.appendChild(el('p', '', lv === 2 ? v + p.g.u + '（目標 ' + p.goal + p.g.u + '）' : '目標は' + goalText(p) + '。あと' + rest + (p.g.u === 'つ星' ? 'つ' : p.g.u) + 'で、スタンプが金色になります。'));
    box.appendChild(c.el); box.appendChild(el('p', 'nkd-n', countText(c)));
    function shut() { back.remove(); }
    if (lv === 2) {
      var x = el('a', 'x', '𝕏 で自慢する'); x.href = shareUrl(o, no, p, v); x.target = '_blank'; x.rel = 'noopener'; box.appendChild(x);
    } else { var again = el('button', 'go', 'もう一回ねらう'); again.type = 'button'; again.onclick = shut; box.appendChild(again); }
    var book = el('a', 'sub', 'スタンプ帳を見る'); book.href = '/#nk-today'; book.setAttribute('data-google-vignette', 'false'); box.appendChild(book);
    if (lv === 2) { var cl = el('button', 'sub', 'とじる'); cl.type = 'button'; cl.onclick = shut; box.appendChild(cl); }
    back.appendChild(box); quiet(back);
    back.addEventListener('click', function (e) { if (e.target === back) shut(); });
    document.body.appendChild(back);
    var ad = document.querySelector('.nk-ad-live'), r = ad && ad.getBoundingClientRect();   // 下に広告が出ている時は、広告にかぶせない
    if (r && r.height && r.top > innerHeight * .7) back.style.bottom = (innerHeight - r.top + 4) + 'px';
  }
  function goalNote() {   // トップから来た時だけ：今日の目標を少しの間出す（押しても下のゲームがそのまま動く）
    var p = pick(dayNo());
    if (GAME !== p.g.s || !/[?&]today=1\b/.test(location.search) || !isJa() || inFrame()) return;
    var n = el('div', 'nkd-goal', '今日の目標：' + (p.g.m ? '「' + p.g.m + '」で ' : '') + goalText(p)), gone = false;
    document.body.appendChild(n);
    if (p.g.b) { var b = document.querySelector(p.g.b); if (b) b.classList.add('nkd-hit'); }
    function out() { if (gone) return; gone = true; n.classList.add('out'); setTimeout(function () { n.remove(); }, 500); }
    setTimeout(out, 12000);
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button')) out(); }, true);   // 遊びはじめたら消す
  }
  // はじきエレベーターは中身がまとめられていて書き足せないので、結果画面になったら、ゲームの中の記録（window.__hm）から星の数を読む。2回目からの「練習」も数える
  function watchHajiki() {
    var last = null;
    setInterval(function () {
      try {
        var G = window.__hm && window.__hm.G, run = G && G.run;
        if (!run || G.mode !== 'bres' || !run.daily || run === last || !run.res.length) return;
        last = run;
        var q = String(run.dkey).split('-').map(Number);
        if (q[0] * 10000 + q[1] * 100 + q[2] === ymd(dayNo())) report(run.res[run.res.length - 1].stars);
      } catch (e) { }
    }, 500);
  }

  // ===== [SEC:TOP] =====
  function renderTop() {
    var host = document.getElementById('nk-today'); if (!host) return;
    var no = dayNo(), p = pick(no), o = load(), got = o[ymd(no)], tm = pick(no + 1), m = leftMin(), c = card(o, 0);
    host.textContent = '';
    var h = el('div', 'nkt-h'); h.appendChild(el('h2', '', '今日の一本')); h.appendChild(el('span', '', md(no) + '（' + week(no) + '）')); h.appendChild(el('em', '', 'あと' + (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60) + '分')); host.appendChild(h);
    var a = el('a', 'nkt-g'); a.href = '/' + p.g.s + '/?today=1'; a.setAttribute('data-google-vignette', 'false');
    var th = el('div', 'nkt-th'), im = el('img'); im.src = '/games/' + p.g.s + '/thumb.jpg'; im.alt = ''; im.width = 600; im.height = 315; th.appendChild(im);
    if (got) th.appendChild(seal(got[0], no));
    var tx = el('div', 'nkt-tx'); tx.appendChild(el('b', '', p.g.n)); tx.appendChild(el('span', '', (p.g.m ? '「' + p.g.m + '」で' : '') + goalText(p)));
    tx.appendChild(el('i', '', !got ? '挑戦する' : got[0] === 2 ? 'クリア！ もう一回' : 'あと少し。もう一回'));
    a.appendChild(th); a.appendChild(tx); host.appendChild(a);
    host.appendChild(c.el); host.appendChild(el('p', 'nkt-n', countText(c)));
    if (got) {
      var f = el('p', 'nkt-f'); f.appendChild(el('span', '', 'あしたの一本は「' + tm.g.n + '」'));
      var s = el('a', '', '𝕏 で見せる'); s.href = shareUrl(o, no, p, got[1]); s.target = '_blank'; s.rel = 'noopener'; f.appendChild(s); host.appendChild(f);
    }
    host.hidden = false;
  }

  window.nkDaily = { report: report, today: function () { var p = pick(dayNo()); return { game: p.g.s, goal: p.goal, day: ymd(dayNo()) }; }, pick: function (no) { var p = pick(no); return { game: p.g.s, goal: p.goal, day: ymd(no) }; }, dayNo: dayNo };
  function start() {
    if (GAME) { goalNote(); if (GAME === 'hajiki-elevator') watchHajiki(); return; }
    renderTop(); setInterval(renderTop, 6e4);
    addEventListener('pageshow', function (e) { if (e.persisted) renderTop(); });       // ゲームから「戻る」で帰ってきた時も、スタンプを出す
    document.addEventListener('visibilitychange', function () { if (!document.hidden) renderTop(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
