/* N.K. Works 共通：結果画面で「🎮 ほかのゲームも遊ぶ ›」ボタンを、左上（ホーム・やり直しの段のすぐ下）からひょこっと出す
 * ・押すとゲーム一覧（その言語の一覧）を開く（同じタブ）
 * ・結果画面の間はずっと出しておく。×を押すと、このページを開いている間はもう出さない
 * ・結果画面を閉じたら（もう一度・タイトルへ）引っこめる。次の結果画面でまた出す
 * ・出す前に左上の空きを調べる：結果の文字・ボタン・画像にかからない高さ（すぐ下 → 1段下 → 2段下）を選ぶ。
 *   空きがない時は、少し小さいボタン（🎮 ほかのゲーム ›）でも同じように探す。
 *   それでもかかる時は、かぶる文字がいちばん目立たない所にする（大きい文字＝点数・称号などほど、かぶると重く数える）。
 *   ボタン・リンクにかかる所には出さない
 * ・出したあとも0.3秒ごとに見張り、ボタン・リンクに重なったら（結果画面が動いてきた時など）、空いている高さへずらす。
 *   どこも空いていなければ、その結果画面では引っこめる（押しまちがいを起こさないため）
 * 読み込み：nk-ads.js・nk-ad-gate.js が自動で読み込む（結果画面は [data-nk-ad="result"] の入った画面と、nk-ad-gate.js の data-result）。
 *   それ以外のゲームは <script src="/assets/nk-next.js" data-result="#結果画面" defer></script>（カンマで区切って複数書ける）
 * ・nkworks-games.com で開いた時だけ出す。確認用：URL に ?nkadtest か ?nknext を付けると、どこで開いても出す
 * ・iframe の中（Playgama・itch.io などの配信サイト版）では出さない
 * 【作者をフォロー】（2026-12-17 追加）結果画面に「𝕏 作者をフォロー（新作をお知らせ）」を出す。Xのアカウント名を変えた時は、下の CONFIG.FOLLOW を直す
 * ・結果画面に <div data-nk-follow></div> があるゲームは、そこに1行のボタンを入れる（人の多いゲーム用。色は文字の色に合わせる）
 * ・ないゲームは、「ほかのゲーム」ボタンの下に、同じ形の小さいボタンを出す。文字やボタンにかかる時は出さない
 * ・自分でフォローボタンを持っているゲーム（intent/follow のリンクがある）では何もしない
 * ・小さいボタンは、ページを開いてから1回目の結果画面だけ。×で14日、押したら60日は出さない（localStorage の nkw_follow_off）
 * （2026-12-14：最初は同じジャンルのゲーム1本をすすめるカードだったが、「わかりにくい」ので文字のボタンに作り直した）
 */
(function () {
  'use strict';
  if (window.__nkNext) return; window.__nkNext = true;
  var LIVE = /(^|\.)nkworks-games\.com$/.test(location.hostname);
  var TEST = /[?&](nkadtest|nknext)\b/.test(location.search);
  var inFrame = false; try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
  if ((!LIVE && !TEST) || inFrame) return;
  var SLUG = (location.pathname.split('/')[1] || '').toLowerCase();
  if (/^(|games|en|ko|zh|tw|blog)$/.test(SLUG)) return;   // トップ・一覧・紹介ページなどはゲームではない
  if (!document.querySelector('script[src*="nk-visit.js"]')) { var nv = document.createElement('script'); nv.src = '/assets/nk-visit.js'; nv.defer = true; document.head.appendChild(nv); }   // 「また来た人」を数える

  // ===== [SEC:CONFIG] =====
  var CONFIG = {
    SHOW_AFTER: 1200,          // 結果画面が見えてから出すまで（ミリ秒）。先に結果を見てもらい、画面が出てくる動きも終わるのを待つ
    TOPS: [46, 104, 162],      // 出す高さの候補（画面の上からpx）。ホーム・やり直しボタンの段のすぐ下 → 1段下 → 2段下
    LIST: { ja: '/games/', en: '/en/games/', ko: '/ko/games/', zh: '/zh/games/' },   // 押した時の行き先（ゲーム一覧）
    FOLLOW: 'https://x.com/intent/follow?screen_name=vyaPudzd1E54661',   // 作者のXをフォローする画面
    FOLLOW_AFTER: 900,         // 「ほかのゲーム」ボタンが出てから、フォローのボタンを出すまで（ミリ秒）
    FOLLOW_TOPS: [46, 88, 104, 130, 146, 172, 188, 214, 230]   // フォローのボタンの高さの候補（画面の上からpx）
  };
  var TXT = {   // go＝ふつうの大きさ、sm＝空きが足りない時の小さいボタン
    ja: { go: 'ほかのゲームも遊ぶ', sm: 'ほかのゲーム', close: '閉じる', fgo: '新作のお知らせをうける', fsm: '新作のお知らせ', ft: '作者をフォロー', fs: '新作が出たらXで知らせます', fb: 'フォロー' },
    en: { go: 'Play more games', sm: 'More games', close: 'Close', fgo: 'Get new games on X', fsm: 'New games', ft: 'Follow the creator', fs: 'New games announced on X', fb: 'Follow' },
    ko: { go: '다른 게임도 하기', sm: '다른 게임', close: '닫기', fgo: '신작 소식 받기', fsm: '신작 소식', ft: '제작자 팔로우', fs: '새 게임이 나오면 X로 알려 드려요', fb: '팔로우' },
    zh: { go: '玩更多游戏', sm: '更多游戏', close: '关闭', fgo: '获取新游戏通知', fsm: '新游戏通知', ft: '关注作者', fs: '新游戏会在X上通知', fb: '关注' }
  };
  function lang() {
    var l = (document.documentElement.lang || 'ja').toLowerCase();
    return l.indexOf('zh') === 0 ? 'zh' : l.indexOf('ko') === 0 ? 'ko' : l.indexOf('en') === 0 ? 'en' : 'ja';
  }

  // ===== [SEC:UI] =====
  var css = document.createElement('style');
  css.textContent =
    '.nk-next{position:fixed;left:0;top:calc(max(8px,env(safe-area-inset-top)) + var(--nk-next-top,46px));z-index:8900;display:flex;align-items:stretch;' +
    'max-width:calc(100vw - 16px);background:#fff;color:#1d1d1f;border-radius:0 999px 999px 0;box-shadow:0 3px 12px rgba(0,0,0,.3);' +
    'font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP","Apple SD Gothic Neo","Noto Sans KR","PingFang SC","Noto Sans SC",sans-serif;' +
    'transform:translateX(-110%);-webkit-tap-highlight-color:transparent}' +
    '.nk-next.in{animation:nk-next-in .55s cubic-bezier(.2,.9,.3,1.15) forwards}' +
    '.nk-next.out{transform:translateX(-110%)!important;transition:transform .25s ease-in;animation:none}' +
    '@keyframes nk-next-in{0%{transform:translateX(-110%)}60%{transform:translateX(5px)}80%{transform:translateX(-2px)}100%{transform:translateX(0)}}' +
    '@media (prefers-reduced-motion:reduce){.nk-next.in{animation:none;transform:none}}' +
    '.nk-next a{display:flex;align-items:center;gap:6px;padding:0 6px 0 12px;min-height:36px;color:inherit;text-decoration:none;font-size:14px;font-weight:800;line-height:1.2;white-space:nowrap}' +
    '.nk-next a i{font-style:normal;font-size:17px;line-height:1}' +
    '.nk-next a b{font-weight:900;font-size:18px;color:#e0306a;margin-left:2px;line-height:1}' +
    '.nk-next .x{flex:none;width:30px;border:0;border-left:1px solid #eee;background:none;color:#999;font-size:15px;line-height:1;padding:0 4px 0 0;cursor:pointer;border-radius:0 999px 999px 0}' +
    '.nk-next.sm a{font-size:12px;min-height:30px;padding:0 4px 0 9px;gap:4px}' +
    '.nk-next.sm a i{font-size:14px}' +
    '.nk-next.sm a b{font-size:15px}' +
    '.nk-next.sm .x{width:24px;font-size:13px}' +
    '.nk-next.fl a i{font-size:13px;width:22px;height:22px;border-radius:50%;background:#14110f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900}' +
    '.nk-next.fl.sm a i{width:18px;height:18px;font-size:11px}' +
    '.nk-follow{display:flex;align-items:center;gap:10px;margin:10px 0 0;padding:8px 10px 8px 12px;border-radius:14px;border:1.5px solid currentColor;color:inherit;text-decoration:none;text-align:left;line-height:1.35;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent;box-sizing:border-box;' +
    'font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP","Apple SD Gothic Neo","Noto Sans KR","PingFang SC","Noto Sans SC",sans-serif}' +
    '.nk-follow i{flex:none;font-style:normal;width:30px;height:30px;border-radius:50%;background:#14110f;color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 0 0 1px rgba(255,255,255,.35)}' +
    '.nk-follow span{flex:1;min-width:0}.nk-follow b{display:block;font-size:14.5px;font-weight:800}.nk-follow small{display:block;font-size:11.5px;color:inherit;opacity:.78}' +
    '.nk-follow em{flex:none;font-style:normal;font-weight:800;font-size:13px;background:#14110f;color:#fff;border-radius:999px;padding:7px 13px;box-shadow:0 0 0 1px rgba(255,255,255,.35)}' +
    '.nk-next.measure{visibility:hidden!important;pointer-events:none!important;animation:none!important;transform:none!important;transition:none!important}';
  document.head.appendChild(css);

  var btn = null, closed = false;
  function stop(el) {
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'wheel', 'keydown'].forEach(function (ev) {
      el.addEventListener(ev, function (e) { e.stopPropagation(); });
    });
  }
  function make(l) {
    var tx = TXT[l] || TXT.ja;
    var box = document.createElement('div');
    box.className = 'nk-next';
    var a = document.createElement('a');
    a.href = CONFIG.LIST[l] || CONFIG.LIST.ja;
    a.setAttribute('data-google-vignette', 'false');   // 一覧へ移る時に全画面広告は出さない（ゲーム一覧のリンクと同じ）
    a.setAttribute('aria-label', tx.go);
    var ic = document.createElement('i'); ic.textContent = '🎮'; ic.setAttribute('aria-hidden', 'true');
    var t = document.createElement('span'); t.textContent = tx.go; t.setAttribute('data-go', tx.go); t.setAttribute('data-sm', tx.sm);
    var ar = document.createElement('b'); ar.textContent = '›'; ar.setAttribute('aria-hidden', 'true');
    a.appendChild(ic); a.appendChild(t); a.appendChild(ar);
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', tx.close);
    x.addEventListener('click', function () { if (box.classList.contains('fl')) return; closed = true; hide(); });
    box.appendChild(a); box.appendChild(x);
    stop(box);
    return box;
  }
  function show() {
    hide(true);
    var box = make(lang());
    // 大きさをはかって、文字・ボタンにかからない高さを選ぶ
    box.classList.add('measure');
    document.body.appendChild(box);
    var best = null, bestN = Infinity;
    for (var z = 0; z < 2 && bestN > 0; z++) {   // z=0 ふつうの大きさ → z=1 小さいボタン
      size(box, z === 1);
      var r = box.getBoundingClientRect();
      for (var i = 0; i < CONFIG.TOPS.length; i++) {
        var n = busy(CONFIG.TOPS[i], r.width, r.height);
        if (n < bestN) { best = { top: CONFIG.TOPS[i], sm: z === 1 }; bestN = n; }
        if (n === 0) break;
      }
    }
    if (best === null) { box.remove(); return; }   // どこもボタンにかかる → この結果画面では出さない
    size(box, best.sm);
    box.style.setProperty('--nk-next-top', best.top + 'px');
    box.classList.remove('measure');
    void box.offsetWidth;
    box.classList.add('in');
    btn = box;
  }
  function size(box, sm) {
    var t = box.querySelector('span');
    box.classList.toggle('sm', sm);
    t.textContent = t.getAttribute(sm ? 'data-sm' : 'data-go');
  }
  function hide(now) {
    clearTimeout(flT);
    [btn, flw].forEach(function (c) {
      if (!c) return;
      if (now) { c.remove(); return; }
      c.classList.remove('in'); c.classList.add('out');
      setTimeout(function () { c.remove(); }, 300);
    });
    btn = null; flw = null;
  }

  // ===== [SEC:FOLLOW] =====
  var flw = null, flT = 0, flDone = false, OFF = 'nkw_follow_off';
  function flOff() { try { return Date.now() < Number(localStorage.getItem(OFF) || 0); } catch (e) { return false; } }
  function flMute(days) { try { localStorage.setItem(OFF, String(Date.now() + days * 864e5)); } catch (e) { } }
  function hasOwnFollow() { return !!document.querySelector('a[href*="intent/follow"]:not(.nk-follow):not(.nk-fl-a)'); }
  function slot() {   // 結果画面の中に入れる1行のボタン（言語を切りかえた時は文を直す）
    var l = lang(), tx = TXT[l] || TXT.ja, hs = document.querySelectorAll('[data-nk-follow]');
    for (var i = 0; i < hs.length; i++) {
      if (hs[i].getAttribute('data-l') === l) continue;
      hs[i].setAttribute('data-l', l); hs[i].textContent = '';
      var a = document.createElement('a'); a.className = 'nk-follow'; a.href = CONFIG.FOLLOW; a.target = '_blank'; a.rel = 'noopener';
      var ic = document.createElement('i'); ic.textContent = '𝕏'; ic.setAttribute('aria-hidden', 'true');
      var sp = document.createElement('span'), b = document.createElement('b'), sm = document.createElement('small'), em = document.createElement('em');
      b.textContent = tx.ft; sm.textContent = tx.fs; em.textContent = tx.fb;
      sp.appendChild(b); sp.appendChild(sm); a.appendChild(ic); a.appendChild(sp); a.appendChild(em); hs[i].appendChild(a);
    }
    return hs.length > 0;
  }
  function showFollow() {
    if (flw || flDone || flOff() || !wasOn || document.querySelector('[data-nk-follow]') || hasOwnFollow()) return;
    var l = lang(), tx = TXT[l] || TXT.ja, box = make(l);
    box.classList.add('fl', 'measure');
    var a = box.querySelector('a'), t = a.querySelector('span');
    a.className = 'nk-fl-a'; a.href = CONFIG.FOLLOW; a.target = '_blank'; a.rel = 'noopener'; a.setAttribute('aria-label', tx.ft);
    a.querySelector('i').textContent = '𝕏'; t.setAttribute('data-go', tx.fgo); t.setAttribute('data-sm', tx.fsm);
    a.addEventListener('click', function () { flMute(60); });
    box.querySelector('.x').addEventListener('click', function () { flMute(14); if (flw) { flw.remove(); flw = null; } });
    document.body.appendChild(box);
    var up = btn ? btn.getBoundingClientRect() : null, st = Math.max(8, safeTop());
    for (var z = 0; z < 2; z++) {
      size(box, z === 1);
      var r = box.getBoundingClientRect();
      for (var i = 0; i < CONFIG.FOLLOW_TOPS.length; i++) {
        var y = st + CONFIG.FOLLOW_TOPS[i];
        if (up && y < up.bottom + 4 && y + r.height > up.top - 4) continue;   // 「ほかのゲーム」ボタンとは重ねない
        if (busy(CONFIG.FOLLOW_TOPS[i], r.width, r.height) > 0) continue;     // 文字・画像・ボタンにかかる所には出さない
        box.style.setProperty('--nk-next-top', CONFIG.FOLLOW_TOPS[i] + 'px');
        box.classList.remove('measure'); void box.offsetWidth; box.classList.add('in');
        flw = box; flDone = true; return;
      }
    }
    box.remove();
  }

  // ===== [SEC:SPACE] =====
  // 左上の空き調べ。その四角に、見えている文字・画像がどれだけかかるか（0＝空き。ボタン・リンクにかかる時は Infinity）。背景・canvas は空きとみなす
  // 文字は「かぶる広さ×文字の大きさ」で数える（点数・称号などの大きい文字にかぶるのを一番さける）
  // （押せない設定の文字もあるので、場所を直接はかる）
  var BTN = 'button,a[href],input,select,textarea,label,summary,[role=button],[data-act]';
  function hit(r, x0, y0, x1, y1) { return r.width > 0 && r.height > 0 && r.right > x0 && r.left < x1 && r.bottom > y0 && r.top < y1; }
  function seenEl(e) {
    if (!e || e.closest('.nk-next,.nk-ad,.nk-ad-band,.nk-ad-pre')) return false;
    for (var p = e; p && p !== document.documentElement; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.1) return false;
    }
    return true;
  }
  function safeTop() {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:env(safe-area-inset-top);visibility:hidden';
    document.body.appendChild(d); var v = d.getBoundingClientRect().top; d.remove(); return v;
  }
  function onButton(x0, y0, x1, y1) {
    var els = document.querySelectorAll(BTN);
    for (var i = 0; i < els.length; i++) if (hit(els[i].getBoundingClientRect(), x0, y0, x1, y1) && seenEl(els[i])) return true;
    return false;
  }
  function busy(top, w, h) {
    // まわりに少し余白をとる（大きい文字は字の形が行の枠からはみ出すため）
    var x0 = 0, y0 = Math.max(8, safeTop()) + top - 4, x1 = w + 8, y1 = y0 + h + 12;
    if (onButton(x0, y0, x1, y1)) return Infinity;
    var n = 0, els = document.querySelectorAll('img');
    for (var i = 0; i < els.length; i++) { var q = els[i].getBoundingClientRect(); if (hit(q, x0, y0, x1, y1) && seenEl(els[i])) n += area(q, x0, y0, x1, y1) * 2; }
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), nd, rg = document.createRange();
    while ((nd = tw.nextNode())) {
      if (!nd.nodeValue.trim()) continue;
      var pe = nd.parentElement; if (!pe || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(pe.tagName)) continue;
      rg.selectNodeContents(nd);
      var rs = rg.getClientRects(), a = 0;
      for (var k = 0; k < rs.length; k++) if (hit(rs[k], x0, y0, x1, y1)) a += area(rs[k], x0, y0, x1, y1);
      if (a > 0 && seenEl(pe)) { var fs = parseFloat(getComputedStyle(pe).fontSize) || 14; n += a * Math.pow(fs / 14, 2); }
    }
    return n;
  }
  function area(r, x0, y0, x1, y1) { return Math.max(0, Math.min(r.right, x1) - Math.max(r.left, x0)) * Math.max(0, Math.min(r.bottom, y1) - Math.max(r.top, y0)); }
  // 出したあとの見張り：ボタン・リンクに重なったら、ボタンにかからない高さへずらす。なければ引っこめる（文字は調べない＝軽い）
  function keepClear() {
    if (flw) { var fr = flw.getBoundingClientRect(); if (onButton(fr.left, fr.top, fr.right, fr.bottom)) { flw.remove(); flw = null; } }
    if (!btn) return;
    var r = btn.getBoundingClientRect();
    if (!onButton(r.left, r.top, r.right, r.bottom)) return;
    var st = Math.max(8, safeTop());
    for (var i = 0; i < CONFIG.TOPS.length; i++) {
      var y = st + CONFIG.TOPS[i];
      if (!onButton(0, y - 4, r.width + 8, y + r.height + 8)) { btn.style.setProperty('--nk-next-top', CONFIG.TOPS[i] + 'px'); return; }
    }
    hide();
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
  var since = 0, wasOn = false;
  function tick() {
    slot();
    var on = onResult();
    if (!on) { since = 0; if (wasOn) hide(); wasOn = false; return; }
    if (btn || flw) keepClear();
    if (!since) since = Date.now();
    if (wasOn || closed || Date.now() - since < CONFIG.SHOW_AFTER) return;
    wasOn = true;
    try { show(); } catch (e) { if (TEST) console.warn('nk-next:', e && e.message); }
    flT = setTimeout(function () { try { showFollow(); } catch (e) { if (TEST) console.warn('nk-follow:', e && e.message); } }, CONFIG.FOLLOW_AFTER);
  }
  setInterval(tick, 300);
  // 確認用（自動テストから呼ぶ）
  window.__nkNextState = function () { return { card: btn ? 'list' : '', top: btn ? btn.style.getPropertyValue('--nk-next-top') : '', href: btn ? btn.querySelector('a').getAttribute('href') : '', closed: closed, onResult: onResult(), follow: document.querySelector('[data-nk-follow] .nk-follow') ? 'slot' : flw ? flw.style.getPropertyValue('--nk-next-top') : hasOwnFollow() ? 'own' : '' }; };
})();
