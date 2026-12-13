/* N.K. Works 共通：結果画面で「次はこれ」カードを、左上（ホーム・やり直しの段の下）からひょこっと出す
 * ・同じジャンルのほかのゲームを1つすすめる。押すとそのゲームを直接開く（同じタブ）
 * ・出てきて3秒たつと、絵だけの小さいつまみになって引っこむ（結果の文字をずっとかくさない）。つまみを押しても開く
 * ・出す前に左上の空きを調べる：結果の文字・ボタンにかからない高さ（ボタンの段のすぐ下、なければ1段下）を選ぶ。
 *   どこもカード全体が入らない時は、最初から小さいつまみだけで出す（称号・点数などの見出しをかくさない）
 * ・出したあとも0.3秒ごとに見張り、ボタン・リンクに重なったら（結果画面が動いてきた時など）、空いている高さのつまみにずらす。
 *   どこも空いていなければ、その結果画面では引っこめる（押しまちがいを起こさないため）
 * ・×を押すと、このページを開いている間はもう出さない
 * ・結果画面を閉じたら（もう一度・タイトルへ）引っこめる。次の結果画面では、別のゲームをすすめる
 * 読み込み：nk-ads.js・nk-ad-gate.js が自動で読み込む（結果画面は [data-nk-ad="result"] の入った画面と、nk-ad-gate.js の data-result）。
 *   それ以外のゲームは <script src="/assets/nk-next.js" data-result="#結果画面" defer></script>（カンマで区切って複数書ける）
 * ・nkworks-games.com で開いた時だけ出す。確認用：URL に ?nkadtest か ?nknext を付けると、どこで開いても出す
 * ・iframe の中（Playgama・itch.io などの配信サイト版）では出さない
 * ・すすめるゲーム：今の言語のゲーム一覧（/games/・/en/games/・/ko/games/・/zh/games/）を読み、
 *   今のゲームと同じジャンルから、まだ遊んでいないもの（このブラウザで開いたことがないもの）と新しいものを優先して選ぶ。
 *   一覧に新作を足せば、自動でここにも出る（別の表を直す必要はない）
 */
(function () {
  'use strict';
  if (window.__nkNext) return; window.__nkNext = true;
  var LIVE = /(^|\.)nkworks-games\.com$/.test(location.hostname);
  var TEST = /[?&](nkadtest|nknext)\b/.test(location.search);
  var inFrame = false; try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
  if ((!LIVE && !TEST) || inFrame) return;

  // ===== [SEC:CONFIG] =====
  var CONFIG = {
    SHOW_AFTER: 1200,    // 結果画面が見えてから出すまで（ミリ秒）。先に結果を見てもらい、画面が出てくる動きも終わるのを待つ
    MINI_AFTER: 3000,    // 出てから、小さいつまみになるまで（ミリ秒）
    TOPS: [46, 104],     // カード全体を出す高さの候補（画面の上からpx）。ホーム・やり直しボタンの段のすぐ下 → 1段下
    MINI_TOPS: [46, 104, 162],   // つまみだけで出す時の高さの候補
    LIST: { ja: '/games/', en: '/en/games/', ko: '/ko/games/', zh: '/zh/games/' },
    SEEN_MAX: 120        // 遊んだゲームとして覚えておく数
  };
  var TXT = {
    ja: { next: '次はこれ', close: '閉じる' },
    en: { next: 'Play next', close: 'Close' },
    ko: { next: '다음엔 이거', close: '닫기' },
    zh: { next: '下一个玩这个', close: '关闭' }
  };

  // ===== [SEC:DATA] =====
  var SLUG = (location.pathname.split('/')[1] || '').toLowerCase();
  if (/^(|games|en|ko|zh|tw|blog)$/.test(SLUG)) return;   // トップ・一覧・紹介ページなどはゲームではない
  function lang() {
    var l = (document.documentElement.lang || 'ja').toLowerCase();
    return l.indexOf('zh') === 0 ? 'zh' : l.indexOf('ko') === 0 ? 'ko' : l.indexOf('en') === 0 ? 'en' : 'ja';
  }
  // このブラウザで開いたゲームを覚える（すすめる時に、まだ遊んでいないものを優先するため）
  function seen() { try { return JSON.parse(localStorage.getItem('nk_seen') || '[]') || []; } catch (e) { return []; } }
  (function () {
    if (!SLUG) return;
    var s = seen().filter(function (x) { return x !== SLUG; });
    s.unshift(SLUG);
    try { localStorage.setItem('nk_seen', JSON.stringify(s.slice(0, CONFIG.SEEN_MAX))); } catch (e) { }
  })();
  var lists = {};   // 言語 → Promise（ジャンルごとのゲームの並び）
  function load(l) {
    if (lists[l]) return lists[l];
    lists[l] = fetch(CONFIG.LIST[l], { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('list ' + r.status);
      return r.text();
    }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var out = [];   // { slug, genre, title, img, ok }
      var hs = doc.querySelectorAll('h2[id^="g-"]');
      for (var i = 0; i < hs.length; i++) {
        var g = hs[i].id;
        for (var n = hs[i].nextElementSibling; n && !(n.tagName === 'H2' && /^g-/.test(n.id)); n = n.nextElementSibling) {
          var cards = n.querySelectorAll ? n.querySelectorAll('a.card') : [];
          for (var k = 0; k < cards.length; k++) {
            var a = cards[k], m = (a.getAttribute('href') || '').match(/^\/(?:games\/)?([a-z0-9-]+)\//i);
            if (!m) continue;
            var b = a.querySelector('b'), im = a.querySelector('img'), lg = a.querySelector('em.lg');
            out.push({ slug: m[1].toLowerCase(), genre: g, title: b ? b.textContent.trim() : '', img: im ? im.getAttribute('src') : '', ok: !lg || lg.classList.contains('ok') });
          }
        }
      }
      return out;
    }).catch(function (e) { delete lists[l]; throw e; });
    return lists[l];
  }
  var lastPick = '';
  function pick(all, l, jaAll) {
    var me = null, i;
    for (i = 0; i < all.length; i++) if (all[i].slug === SLUG) { me = all[i]; break; }
    // その言語の一覧に今のゲームが無い時は、日本語の一覧でジャンルを調べる
    if (!me && jaAll) for (i = 0; i < jaAll.length; i++) if (jaAll[i].slug === SLUG) { me = jaAll[i]; break; }
    var pool = all.filter(function (x) { return x.slug !== SLUG && x.title && (!me || x.genre === me.genre); });
    if (!pool.length) pool = all.filter(function (x) { return x.slug !== SLUG && x.title; });   // 一覧にまだ無いゲームなど
    if (l !== 'ja') { var ok = pool.filter(function (x) { return x.ok; }); if (ok.length) pool = ok; }   // その言語で遊べるものを優先
    if (pool.length > 1) pool = pool.filter(function (x) { return x.slug !== lastPick; });
    if (!pool.length) return null;
    var s = seen(), w = [], sum = 0;
    for (var j = 0; j < pool.length; j++) {
      // 一覧は新しい順。新しいほど・まだ遊んでいないほど出やすい
      var v = (1 / (1 + 0.35 * j)) * (s.indexOf(pool[j].slug) < 0 ? 3 : 1);
      w.push(v); sum += v;
    }
    var r = Math.random() * sum;
    for (var q = 0; q < pool.length; q++) { r -= w[q]; if (r <= 0) return pool[q]; }
    return pool[pool.length - 1];
  }

  // ===== [SEC:UI] =====
  var css = document.createElement('style');
  css.textContent =
    '.nk-next{position:fixed;left:0;top:calc(max(8px,env(safe-area-inset-top)) + var(--nk-next-top,46px));z-index:8900;display:flex;align-items:stretch;' +
    'max-width:calc(100vw - 16px);background:#fff;color:#1d1d1f;border-radius:0 14px 14px 0;box-shadow:0 4px 16px rgba(0,0,0,.28);' +
    'font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;transform:translateX(-110%);-webkit-tap-highlight-color:transparent}' +
    '.nk-next.in{animation:nk-next-in .55s cubic-bezier(.2,.9,.3,1.15) forwards}' +
    '.nk-next.out{transform:translateX(-110%)!important;transition:transform .25s ease-in;animation:none}' +
    '@keyframes nk-next-in{0%{transform:translateX(-110%)}60%{transform:translateX(5px)}80%{transform:translateX(-2px)}100%{transform:translateX(0)}}' +
    '@media (prefers-reduced-motion:reduce){.nk-next.in{animation:none;transform:none}}' +
    '.nk-next a{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 6px;color:inherit;text-decoration:none;min-height:48px}' +
    '.nk-next img{display:block;width:64px;height:44px;object-fit:cover;border-radius:6px;background:#eee;flex:none}' +
    '.nk-next .tx{display:flex;flex-direction:column;justify-content:center;max-width:150px;overflow:hidden;transition:max-width .35s ease,opacity .25s ease}' +
    '.nk-next .tx small{font-size:11px;font-weight:700;color:#e0306a;line-height:1.2;white-space:nowrap}' +
    '.nk-next .tx b{font-size:13px;line-height:1.25;font-weight:800;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.nk-next .ar{font-size:13px;font-weight:900;color:#e0306a;margin-left:-2px;flex:none}' +
    '.nk-next .x{flex:none;width:30px;border:0;border-left:1px solid #eee;background:none;color:#888;font-size:16px;line-height:1;padding:0;cursor:pointer;border-radius:0 14px 14px 0;transition:width .35s ease,opacity .25s ease}' +
    '.nk-next:not(.mini) .ar{display:none}' +
    '.nk-next.mini .tx{max-width:0;opacity:0}' +
    '.nk-next.mini .x{width:0;opacity:0;border:0;pointer-events:none}' +
    '.nk-next.mini a{padding-right:6px}' +
    '.nk-next.measure{visibility:hidden!important;pointer-events:none!important;animation:none!important;transform:none!important;transition:none!important}' +
    '.nk-next.measure *{transition:none!important}';
  document.head.appendChild(css);

  var card = null, miniT = 0, closed = false;
  // 左上の空き調べ：その四角に、見えている文字・ボタン・リンク・画像がかからないか（背景・canvas は空きとみなす）
  // （押せない設定の文字もあるので、場所を直接はかる）
  var CTRL = 'button,a[href],input,select,textarea,label,summary,[role=button],[data-act],img';
  function hit(r, x0, y0, x1, y1) { return r.width > 0 && r.height > 0 && r.right > x0 && r.left < x1 && r.bottom > y0 && r.top < y1; }
  function seenEl(e) {
    if (!e || e.closest('.nk-next,.nk-ad,.nk-ad-band,.nk-ad-pre')) return false;
    for (var p = e; p && p !== document.documentElement; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.1) return false;
    }
    return true;
  }
  function free(top, w, h) {
    var x0 = 0, y0 = Math.max(8, safeTop()) + top - 4, x1 = w + 8, y1 = y0 + h + 14;   // まわりに少し余白をとる（大きい文字は字の形が行の枠からはみ出すため）
    var els = document.querySelectorAll(CTRL);
    for (var i = 0; i < els.length; i++) if (hit(els[i].getBoundingClientRect(), x0, y0, x1, y1) && seenEl(els[i])) return false;
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, rg = document.createRange();
    while ((n = tw.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      var pe = n.parentElement; if (!pe || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(pe.tagName)) continue;
      rg.selectNodeContents(n);
      var rs = rg.getClientRects(), on = false;
      for (var k = 0; k < rs.length; k++) if (hit(rs[k], x0, y0, x1, y1)) { on = true; break; }
      if (on && seenEl(pe)) return false;
    }
    return true;
  }
  // ボタン・リンクだけと重なっていないか（出したあとの見張り用。文字は調べない＝軽い）
  var BTN = 'button,a[href],input,select,textarea,label,summary,[role=button],[data-act]';
  function onButton(x0, y0, x1, y1) {
    var els = document.querySelectorAll(BTN);
    for (var i = 0; i < els.length; i++) if (hit(els[i].getBoundingClientRect(), x0, y0, x1, y1) && seenEl(els[i])) return true;
    return false;
  }
  function keepClear() {
    if (!card) return;
    var r = card.getBoundingClientRect();
    if (!onButton(r.left, r.top, r.right, r.bottom)) return;
    // つまみにして、空いている高さを探す
    clearTimeout(miniT); card.classList.add('mini');
    var m = card.getBoundingClientRect(), st = Math.max(8, safeTop());
    for (var i = 0; i < CONFIG.MINI_TOPS.length; i++) {
      var y = st + CONFIG.MINI_TOPS[i];
      if (!onButton(0, y - 4, m.width + 8, y + m.height + 8)) { card.style.setProperty('--nk-next-top', CONFIG.MINI_TOPS[i] + 'px'); return; }
    }
    hide();
  }
  function safeTop() {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:env(safe-area-inset-top);visibility:hidden';
    document.body.appendChild(d); var v = d.getBoundingClientRect().top; d.remove(); return v;
  }
  function stop(el) {
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'wheel', 'keydown'].forEach(function (ev) {
      el.addEventListener(ev, function (e) { e.stopPropagation(); });
    });
  }
  function show(g, l) {
    hide(true);
    var tx = TXT[l] || TXT.ja;
    var url = '/' + g.slug + '/' + (l !== 'ja' ? '?lang=' + l : '');
    var box = document.createElement('div');
    box.className = 'nk-next';
    box.setAttribute('data-nk-next', g.slug);
    var a = document.createElement('a');
    a.href = url; a.setAttribute('data-google-vignette', 'false');
    var im = document.createElement('img'); im.src = g.img; im.alt = ''; im.decoding = 'async';
    var t = document.createElement('span'); t.className = 'tx';
    var sm = document.createElement('small'); sm.textContent = tx.next + ' ▶';
    var b = document.createElement('b'); b.textContent = g.title;
    t.appendChild(sm); t.appendChild(b);
    var ar = document.createElement('span'); ar.className = 'ar'; ar.textContent = '▶'; ar.setAttribute('aria-hidden', 'true');
    a.appendChild(im); a.appendChild(t); a.appendChild(ar);
    a.setAttribute('aria-label', tx.next + '：' + g.title);
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', tx.close);
    x.addEventListener('click', function () { closed = true; hide(); });
    box.appendChild(a); box.appendChild(x);
    stop(box);
    // 大きさをはかって、文字・ボタンにかからない高さを選ぶ（なければ小さいつまみだけで出す）
    box.classList.add('measure');
    document.body.appendChild(box);
    var fr = box.getBoundingClientRect();
    box.classList.add('mini'); var mr = box.getBoundingClientRect(); box.classList.remove('mini');
    var top = null, mini = false, i;
    for (i = 0; i < CONFIG.TOPS.length && top === null; i++) if (free(CONFIG.TOPS[i], fr.width, fr.height)) top = CONFIG.TOPS[i];
    if (top === null) {
      mini = true;
      for (i = 0; i < CONFIG.MINI_TOPS.length && top === null; i++) if (free(CONFIG.MINI_TOPS[i], mr.width, mr.height)) top = CONFIG.MINI_TOPS[i];
      if (top === null) top = CONFIG.MINI_TOPS[0];
    }
    box.style.setProperty('--nk-next-top', top + 'px');
    if (mini) box.classList.add('mini');
    box.classList.remove('measure');
    void box.offsetWidth;
    box.classList.add('in');
    card = box; lastPick = g.slug;
    if (!mini) miniT = setTimeout(function () { if (card === box) box.classList.add('mini'); }, CONFIG.MINI_AFTER);
  }
  function hide(now) {
    clearTimeout(miniT);
    var c = card; card = null;
    if (!c) return;
    if (now) { c.remove(); return; }
    c.classList.remove('in'); c.classList.add('out');
    setTimeout(function () { c.remove(); }, 300);
  }

  // ===== [SEC:WATCH] =====
  // 結果画面がいま見えているか（display:none・visibility:hidden・透明 は「見えていない」）
  function shown(el) {
    if (!el || !el.isConnected || !el.getClientRects().length) return false;
    if (getComputedStyle(el).visibility === 'hidden') return false;
    for (var p = el; p && p !== document.documentElement; p = p.parentElement) if (parseFloat(getComputedStyle(p).opacity) < 0.1) return false;
    return true;
  }
  function extraSel() {
    var out = [], ss = document.querySelectorAll('script[src*="nk-next.js"][data-result],script[src*="nk-ad-gate.js"][data-result]');
    for (var i = 0; i < ss.length; i++) out.push(ss[i].getAttribute('data-result'));
    return out.join(',');
  }
  function onResult() {
    var rs = document.querySelectorAll('[data-nk-ad="result"]');
    for (var i = 0; i < rs.length; i++) {
      var h = rs[i].parentElement;
      if (h && h !== document.body && shown(h)) return true;
    }
    var sel = extraSel();
    if (sel) {
      var list; try { list = document.querySelectorAll(sel); } catch (e) { list = []; }
      for (var j = 0; j < list.length; j++) if (shown(list[j])) return true;
    }
    return false;
  }
  var since = 0, busy = false, wasOn = false;
  function tick() {
    var on = onResult();
    if (!on) { since = 0; if (wasOn) hide(); wasOn = false; busy = false; return; }
    if (card) keepClear();
    if (!since) since = Date.now();
    if (wasOn || busy || closed || Date.now() - since < CONFIG.SHOW_AFTER) return;
    busy = true;
    var l = lang();
    Promise.all([load(l), l === 'ja' ? null : load('ja').catch(function () { return null; })]).then(function (lsts) {
      busy = false;
      if (!onResult() || closed || wasOn) return;
      var g = pick(lsts[0], l, lsts[1]);
      if (!g) return;
      wasOn = true;
      show(g, l);
    }).catch(function (e) { busy = false; wasOn = true; if (TEST) console.warn('nk-next:', e && e.message); });   // 一覧が読めない時などは、この結果画面では出さない
  }
  setInterval(tick, 300);
  // 確認用（自動テストから呼ぶ）
  window.__nkNextState = function () { return { card: card ? card.getAttribute('data-nk-next') : '', mini: !!(card && card.classList.contains('mini')), top: card ? card.style.getPropertyValue('--nk-next-top') : '', closed: closed, onResult: onResult() }; };
})();
