/* N.K. Works 共通：結果画面で「次に遊ぶ」の棚（遊んでいる場面の縦長の絵が横に並ぶ）を出す。絵を押すと、そのゲームがすぐ始まる
 * （2026-12-14：同じジャンルの1本をすすめるカード → わかりにくいので「🎮 ほかのゲームも遊ぶ ›」ボタン → 2027-01-02：絵が並ぶ棚に作り直し）
 * 【出し方は3つ】画面ごとに自動で選ぶ
 *   A 棚：結果画面の下（広告のすぐ上）に棚を出す。結果のカードは、棚の分だけ上へ寄せる（下に余白を足す）。
 *         文字・ボタン・カードに少しでもかかる時や、上のボタンの段まで届く時は、ふつうの棚 → 低い棚 → B の順にあきらめる
 *   B 小さい棚：左上（ホーム・やり直しの段の下）に、絵3枚の小さいボタン「次に遊ぶ ›」を出す。押すと、A と同じ棚が下から開く（×で閉じる）
 *   C 流れの中：下へ長くスクロールする結果画面では、いちばん下に棚を入れる（B も出す）。
 *         <div data-nk-next></div> を結果画面に置いたゲームは、そこに棚を入れる（A・B は出さない。新作はこれがおすすめ）
 *   後ろの3Dや絵が見どころの結果画面（棚を出すと主役がかくれる）は、下の CONFIG.MINI に書くと、いつも B になる
 * 【並べる順】まだ遊んでいないゲームを先に。同じジャンル → おすすめ（トップの「まずはこの5本」）→ 新作、の順に1本ずつ混ぜる。
 *   結果画面を見るたびに3本ずつずらすので、くり返し遊ぶ人には毎回ちがう絵が出る。カメラを使うゲームと遊んだことがあるゲームは後ろ。
 *   その言語で遊べないゲームは出さない。遊んだゲームはこの端末だけに覚える（localStorage の nkw_played）
 * 【もとの表】/assets/nk-next.json と絵 /assets/next/〇〇.webp。手で直さない（.github/scripts/build_next.py が、トップの一覧から作る。main に push すると自動で作り直す）
 * ・×を押すと、このページを開いている間はもう出さない。結果画面を閉じたら（もう一度・タイトルへ）引っこめて、次の結果画面でまた出す
 * ・出したあとも0.3秒ごとに見張り、ボタン・リンクに重なったら（結果画面が動いてきた時など）引っこめる・ずらす（押しまちがいを起こさないため）
 * 読み込み：nk-ads.js・nk-ad-gate.js が自動で読み込む（結果画面は [data-nk-ad="result"] の入った画面と、nk-ad-gate.js の data-result）。
 *   それ以外のゲームは <script src="/assets/nk-next.js" data-result="#結果画面" defer></script>（カンマで区切って複数書ける）
 * ・nkworks-games.com で開いた時だけ出す。確認用：URL に ?nkadtest か ?nknext を付けると、どこで開いても出す
 * ・iframe の中（Playgama・itch.io などの配信サイト版）では出さない
 * 【作者をフォロー】（2026-12-17 追加）結果画面に「𝕏 作者をフォロー（新作をお知らせ）」を出す。Xのアカウント名を変えた時は、下の CONFIG.FOLLOW を直す
 * ・結果画面に <div data-nk-follow></div> があるゲームは、そこに1行のボタンを入れる（人の多いゲーム用。色は文字の色に合わせる）
 * ・ないゲームは、左上に小さいボタンを出す。文字やボタンにかかる時は出さない
 * ・自分でフォローボタンを持っているゲーム（intent/follow のリンクがある）では何もしない
 * ・小さいボタンは、ページを開いてから1回目の結果画面だけ。×で14日、押したら60日は出さない（localStorage の nkw_follow_off）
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
    SHELF_AFTER: 800,          // A 棚：結果画面が見えてから、棚がすべり出すまで（ミリ秒）。場所は結果画面が出た時に先にあけておく
    SHOW_AFTER: 1200,          // B 小さい棚：出すまで（ミリ秒）。先に結果を見てもらい、画面が出てくる動きも終わるのを待つ
    DATA: '/assets/nk-next.json', IMG: '/assets/next/',
    COUNT: 10,                 // 並べる本数
    STEP: 3,                   // 結果画面を見るたびに、何本ずつずらすか
    SIZES: [{ k: '', h: 172 }, { k: 'nk-low', h: 112 }],   // 棚の高さ（px）。ふつう → 低い（見出しを左に置く）
    MIN_W: 250,                // 棚の幅がこれより せまくなる時は、棚を出さない
    AD: 70,                    // 下の広告（320×50）をよける高さ。棚と広告の間は12px
    HEAD: 50,                  // 上のボタンの段（ホーム・やり直し）の高さ。結果の文字をここより上へは寄せない
    MINI: { 'biangbiang-rta': 1, 'shinpin-sofa': 1, 'kankyaku-surfin': 1, 'sentakuki-runner': 1, 'shoji-buchinuki': 1, 'kono-kori': 1, 'bonno-kienai': 1, 'pechipechi-hamburg': 1, 'chu': 1 },   // いつも B（小さい棚）にするゲーム
    TOPS: [46, 104, 162],      // 出す高さの候補（画面の上からpx）。ホーム・やり直しボタンの段のすぐ下 → 1段下 → 2段下
    LIST: { ja: '/games/', en: '/en/games/', ko: '/ko/games/', zh: '/zh/games/' },   // 押した時の行き先（ゲーム一覧）
    FOLLOW: 'https://x.com/intent/follow?screen_name=vyaPudzd1E54661',   // 作者のXをフォローする画面
    FOLLOW_AFTER: 900,         // 「ほかのゲーム」ボタンが出てから、フォローのボタンを出すまで（ミリ秒）
    FOLLOW_TOPS: [46, 88, 104, 130, 146, 172, 188, 214, 230]   // フォローのボタンの高さの候補（画面の上からpx）
  };
  var TXT = {   // go＝ふつうの大きさ、sm＝空きが足りない時の小さいボタン
    ja: { go: 'ほかのゲームも遊ぶ', sm: 'ほかのゲーム', nx: '次に遊ぶ', all: 'ゲーム一覧', close: '閉じる', fgo: '新作のお知らせをうける', fsm: '新作のお知らせ', ft: '作者をフォロー', fs: '新作が出たらXで知らせます', fb: 'フォロー' },
    en: { go: 'Play more games', sm: 'More games', nx: 'Play next', all: 'All games', close: 'Close', fgo: 'Get new games on X', fsm: 'New games', ft: 'Follow the creator', fs: 'New games announced on X', fb: 'Follow' },
    ko: { go: '다른 게임도 하기', sm: '다른 게임', nx: '다음 게임', all: '게임 목록', close: '닫기', fgo: '신작 소식 받기', fsm: '신작 소식', ft: '제작자 팔로우', fs: '새 게임이 나오면 X로 알려 드려요', fb: '팔로우' },
    zh: { go: '玩更多游戏', sm: '更多游戏', nx: '接着玩', all: '游戏列表', close: '关闭', fgo: '获取新游戏通知', fsm: '新游戏通知', ft: '关注作者', fs: '新游戏会在X上通知', fb: '关注' }
  };
  function lang() {
    var l = (document.documentElement.lang || 'ja').toLowerCase();
    return l.indexOf('zh') === 0 ? 'zh' : l.indexOf('ko') === 0 ? 'ko' : l.indexOf('en') === 0 ? 'en' : 'ja';
  }

  // ===== [SEC:UI] =====
  var FONT = 'font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP","Apple SD Gothic Neo","Noto Sans KR","PingFang SC","Noto Sans SC",sans-serif;';
  var css = document.createElement('style');
  css.textContent =
    '.nk-shelf :where(div,a,b,i,span,button,img),.nk-next :where(a,b,i,span,button,img){margin:0;border:0;min-width:0;min-height:0;max-width:none;box-sizing:border-box;float:none;text-shadow:none;text-transform:none;letter-spacing:normal;animation:none;filter:none}' +
    /* A・C 棚（すべり出す動きは横だけ。上下に動かすと、下の広告に一瞬重なって nk-ad-guard.js が広告を取りのぞいてしまう） */
    '.nk-shelf{position:fixed;left:8px;right:8px;max-width:560px;margin:0 auto;bottom:calc(max(8px,env(safe-area-inset-bottom)) + var(--nk-b,0px));z-index:8900;box-sizing:border-box;' +
    'background:#1b1e28;color:#fff;border-radius:16px;padding:0 0 10px;box-shadow:0 4px 18px rgba(0,0,0,.35);text-align:left;letter-spacing:normal;line-height:1.3;opacity:0;transform:translateX(56px);pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;' + FONT + '}' +
    '.nk-shelf.nk-in{opacity:1;transform:none;pointer-events:auto;transition:transform .38s cubic-bezier(.2,.9,.3,1.1),opacity .2s}' +
    '.nk-shelf.nk-out{opacity:0;transform:translateX(40px);pointer-events:none;transition:transform .2s ease-in,opacity .2s}' +
    '@media (prefers-reduced-motion:reduce){.nk-shelf.nk-in,.nk-shelf.nk-out{transition:none;transform:none}}' +
    '.nk-shelf .nk-h{display:flex;align-items:center;height:34px;padding:0 0 0 12px;margin:0}' +
    '.nk-shelf .nk-h b{flex:1;min-width:0;font-size:14.5px;font-weight:800;color:#fff}' +
    '.nk-shelf .nk-h a{flex:none;display:flex;align-items:center;height:34px;padding:0 8px;color:#fff;opacity:.86;text-decoration:none;font-size:12.5px;font-weight:700}' +
    '.nk-shelf .nk-h button{flex:none;width:38px;height:34px;padding:0;margin:0;border:0;background:none;color:#fff;opacity:.6;font-size:17px;line-height:1;cursor:pointer;box-shadow:none;border-radius:0;min-width:0;min-height:0}' +
    '.nk-shelf .nk-r{display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;padding:0 12px;scroll-padding:0 12px;scroll-snap-type:x proximity;scrollbar-width:none;touch-action:pan-x;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}' +
    '.nk-shelf .nk-r::-webkit-scrollbar{display:none}' +
    '.nk-shelf .nk-c{flex:none;position:relative;display:block;width:94px;height:126px;border-radius:10px;overflow:hidden;background:#39404f;color:#fff;text-decoration:none;scroll-snap-align:start;touch-action:pan-x;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}' +
    '.nk-shelf .nk-c img{display:block;width:100%;height:100%;max-width:none;object-fit:cover;margin:0;border:0;border-radius:0;pointer-events:none}' +
    '.nk-shelf .nk-c span{position:absolute;left:0;right:0;bottom:0;padding:22px 7px 6px;font-size:11.5px;font-weight:800;line-height:1.28;color:#fff;background:linear-gradient(transparent,rgba(10,12,18,.72) 45%,rgba(10,12,18,.92));word-break:normal;overflow-wrap:anywhere}' +
    '.nk-shelf .nk-c i{font-style:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}' +
    '.nk-shelf .nk-c:active{transform:scale(.96)}' +
    '.nk-shelf a:focus-visible,.nk-shelf button:focus-visible{outline:3px solid #ffd54a;outline-offset:-3px}' +
    '.nk-shelf.nk-low{display:flex;padding:8px 0}.nk-shelf.nk-low .nk-h{flex:none;flex-direction:column;justify-content:space-between;align-items:center;width:52px;height:96px;padding:0}' +
    '.nk-shelf.nk-low .nk-h b{flex:none;width:3.1em;margin-top:9px;font-size:13px;line-height:1.35;text-align:center;word-break:auto-phrase}.nk-shelf.nk-low .nk-h a{display:none}.nk-shelf.nk-low .nk-h button{width:44px;height:36px}' +
    '.nk-shelf.nk-low .nk-r{flex:1;min-width:0;padding:0 10px 0 0;border-radius:10px 0 0 10px}' +
    '.nk-shelf.nk-low .nk-c{width:80px;height:96px}.nk-shelf.nk-low .nk-c i{-webkit-line-clamp:2}.nk-shelf.nk-low .nk-c span{font-size:11px;padding:18px 6px 5px}.nk-shelf.nk-low .nk-c img{object-position:50% 40%}' +
    '.nk-shelf .nk-c.nk-all{display:flex;align-items:center;justify-content:center;text-align:center;font-size:12.5px;font-weight:800;line-height:1.35;padding:6px;box-sizing:border-box;background:#2b3040}' +
    '.nk-shelf.nk-flow{position:static;left:auto;right:auto;width:100%;opacity:1;transform:none;pointer-events:auto;margin:16px auto 6px;box-shadow:none;flex:none;min-width:0}' +
    '.nk-shelf.nk-flow .nk-x{display:none}' +
    /* B 小さい棚（フォローの小さいボタンも同じ形） */
    '.nk-next{position:fixed;left:0;top:calc(max(8px,env(safe-area-inset-top)) + var(--nk-next-top,46px));z-index:8900;display:flex;align-items:stretch;' +
    'max-width:calc(100vw - 16px);background:#fff;color:#1d1d1f;border-radius:0 999px 999px 0;box-shadow:0 3px 12px rgba(0,0,0,.3);' + FONT +
    'transform:translateX(-110%);-webkit-tap-highlight-color:transparent}' +
    '.nk-next.nk-in{animation:nk-next-in .55s cubic-bezier(.2,.9,.3,1.15) forwards}' +
    '.nk-next.nk-out{transform:translateX(-110%)!important;transition:transform .25s ease-in;animation:none}' +
    '@keyframes nk-next-in{0%{transform:translateX(-110%)}60%{transform:translateX(5px)}80%{transform:translateX(-2px)}100%{transform:translateX(0)}}' +
    '@media (prefers-reduced-motion:reduce){.nk-next.nk-in{animation:none;transform:none}}' +
    '.nk-next .nk-g{display:flex;align-items:center;gap:6px;margin:0;padding:0 6px 0 12px;min-height:36px;border:0;background:none;box-shadow:none;border-radius:0;color:inherit;text-decoration:none;font:800 14px/1.2 inherit;font-family:inherit;font-size:14px;font-weight:800;line-height:1.2;white-space:nowrap;cursor:pointer}' +
    '.nk-next .nk-g i{font-style:normal;font-size:17px;line-height:1}' +
    '.nk-next .nk-g b{font-weight:900;font-size:18px;color:#e0306a;margin-left:2px;line-height:1}' +
    '.nk-next .nk-x{flex:none;width:30px;margin:0;border:0;border-left:1px solid #eee;background:none;box-shadow:none;color:#999;font-size:15px;line-height:1;padding:0 4px 0 0;cursor:pointer;border-radius:0 999px 999px 0}' +
    '.nk-next.nk-sm .nk-g{font-size:12px;min-height:30px;padding:0 4px 0 9px;gap:4px}' +
    '.nk-next.nk-sm .nk-g i{font-size:14px}' +
    '.nk-next.nk-sm .nk-g b{font-size:15px}' +
    '.nk-next.nk-sm .nk-x{width:24px;font-size:13px}' +
    '.nk-next.nk-mini{border-radius:0 14px 14px 0;background:#1b1e28;color:#fff}' +
    '.nk-next.nk-mini .nk-g{min-height:56px;padding:0 6px 0 7px;gap:8px}.nk-next.nk-mini .nk-g b{color:#ffd54a}' +
    '.nk-next.nk-mini .nk-x{border-left-color:rgba(255,255,255,.14);color:#b9bdc9;border-radius:0 14px 14px 0}' +
    '.nk-next .nk-t{display:flex}.nk-next .nk-t img{display:block;width:36px;height:46px;max-width:none;object-fit:cover;border-radius:6px;margin:0;box-shadow:0 0 0 2px #1b1e28;position:relative}.nk-next .nk-t img+img{margin-left:-9px}' +
    '.nk-next.nk-mini.nk-sm .nk-g{min-height:40px;gap:6px;padding-left:5px}.nk-next.nk-mini.nk-sm .nk-t img{width:24px;height:32px;border-radius:4px}.nk-next.nk-mini.nk-sm .nk-t img+img{margin-left:-7px}' +
    '.nk-next.nk-fl .nk-g i{font-size:13px;width:22px;height:22px;border-radius:50%;background:#14110f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900}' +
    '.nk-next.nk-fl.nk-sm .nk-g i{width:18px;height:18px;font-size:11px}' +
    '.nk-follow{display:flex;align-items:center;gap:10px;margin:10px 0 0;padding:8px 10px 8px 12px;border-radius:14px;border:1.5px solid currentColor;color:inherit;text-decoration:none;text-align:left;line-height:1.35;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent;box-sizing:border-box;' + FONT + '}' +
    '.nk-follow i{flex:none;font-style:normal;width:30px;height:30px;border-radius:50%;background:#14110f;color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 0 0 1px rgba(255,255,255,.35)}' +
    '.nk-follow span{flex:1;min-width:0}.nk-follow b{display:block;font-size:14.5px;font-weight:800}.nk-follow small{display:block;font-size:11.5px;color:inherit;opacity:.78}' +
    '.nk-follow em{flex:none;font-style:normal;font-weight:800;font-size:13px;background:#14110f;color:#fff;border-radius:999px;padding:7px 13px;box-shadow:0 0 0 1px rgba(255,255,255,.35)}' +
    '.nk-next.nk-ms{visibility:hidden!important;pointer-events:none!important;animation:none!important;transform:none!important;transition:none!important}';
  document.head.appendChild(css);

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function stop(e0) {   // ゲーム側のタップ・なぞりの処理に、棚の上の指を渡さない（棚を横に流せるように、touchmove も止める）
    ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'mousemove', 'touchstart', 'touchmove', 'touchend', 'click', 'wheel', 'keydown'].forEach(function (ev) {
      e0.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
    });
  }

  // ===== [SEC:DATA] =====
  var data = null, asking = false;
  function load() {
    if (data || asking) return; asking = true;
    fetch(CONFIG.DATA).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { if (j && j.games && j.games.length) data = j; })
      .catch(function () { }).then(function () { asking = false; });
  }
  function getObj(k) { try { var o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function markPlayed() { var o = getObj('nkw_played'); o[SLUG] = Math.floor(Date.now() / 864e5); try { localStorage.setItem('nkw_played', JSON.stringify(o)); } catch (e) { } }
  function round(up) {   // このタブで結果画面を見た回数（ゲームを移っても続きから）
    var n = 0; try { n = Number(sessionStorage.getItem('nkw_next_n') || 0); if (up) sessionStorage.setItem('nkw_next_n', String(n + 1)); } catch (e) { }
    return n;
  }
  var nth = 0;
  function pick(l) {   // 並べるゲームを選ぶ
    if (!data) return [];
    var P = getObj('nkw_played'), me = null, fresh = [], old = [];
    data.games.forEach(function (g) { if (g.s === SLUG) me = g; });
    data.games.forEach(function (g) { if (g !== me && g.t[l]) (P[g.s] || (g.cam && !(me && me.cam)) ? old : fresh).push(g); });
    var genre = me ? me.g : '', quiz = genre === 'shindan';
    var by = {}; fresh.forEach(function (g) { by[g.s] = g; });
    var same = fresh.filter(function (g) { return g.g === genre; });
    var hot = (data.hot || []).map(function (s) { return by[s]; }).filter(Boolean);
    var news = fresh.filter(function (g) { return quiz || g.g !== 'shindan'; }).sort(function (a, b) { return Number(b.d || 0) - Number(a.d || 0); });
    var out = [], used = {}, ls = [same, hot, news, fresh], left = true;
    while (left) {
      left = false;
      ls.forEach(function (q, k) {
        if (k === 3 && left) return;   // 残り（当てます・診断など）は最後に
        while (q.length) { var g = q.shift(); if (!used[g.s]) { used[g.s] = 1; out.push(g); left = true; break; } }
      });
    }
    var off = out.length ? (nth * CONFIG.STEP) % out.length : 0;
    old.sort(function (a, b) { return (P[a.s] || 0) - (P[b.s] || 0); });   // 前に遊んだのが古い順
    return out.slice(off).concat(out.slice(0, off), old).slice(0, CONFIG.COUNT);
  }
  function pic(g, lazy) {
    var im = el('img'); im.alt = ''; im.draggable = false; im.decoding = 'async'; if (lazy) im.loading = 'lazy';
    im.src = g.i ? '/games/' + g.s + '/' + g.i + '.jpg' : CONFIG.IMG + g.s + '.webp';
    return im;
  }

  // ===== [SEC:SHELF] =====
  var btn = null, shelf = null, opened = false, closed = false, flows = [], host = null, hostPad = null, mode = '';
  function makeShelf(l, size) {
    var tx = TXT[l] || TXT.ja, gs = pick(l); if (!gs.length) return null;
    var box = el('div', 'nk-shelf' + (size ? ' ' + size : '')), hd = el('div', 'nk-h'), row = el('div', 'nk-r');
    box.setAttribute('role', 'navigation'); box.setAttribute('aria-label', tx.nx); box.setAttribute('data-l', l);
    var all = el('a', '', tx.all + ' ›'); all.href = CONFIG.LIST[l] || CONFIG.LIST.ja;
    var x = el('button', 'nk-x', '×'); x.type = 'button'; x.setAttribute('aria-label', tx.close);
    x.addEventListener('click', function () { if (opened) { closeShelf(); return; } closed = true; hide(); });
    hd.appendChild(el('b', '', tx.nx)); hd.appendChild(all); hd.appendChild(x);
    gs.forEach(function (g, i) {
      var a = el('a', 'nk-c'), s = el('span');
      a.href = '/' + g.s + '/' + (l === 'ja' ? '' : '?lang=' + l); a.setAttribute('aria-label', g.t[l]); a.draggable = false;
      s.appendChild(el('i', '', g.t[l])); a.appendChild(pic(g, i > 4)); a.appendChild(s); row.appendChild(a);
    });
    row.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });   // パソコン：ホイールで横に流す
    var more = el('a', 'nk-c nk-all', tx.all + ' ›'); more.href = all.href; row.appendChild(more);   // いちばん右：ゲーム一覧
    box.appendChild(hd); box.appendChild(row); stop(box);
    [].forEach.call(box.querySelectorAll('a'), function (a) { a.setAttribute('data-google-vignette', 'false'); });   // 次のゲームへすぐ入れるように、移る時の全画面広告は出さない（ゲーム一覧のリンクと同じ）
    return box;
  }
  function baseGap(R) {   // 画面の下の広告をよける高さ（広告がない画面では0）
    var z = document.querySelector('script[src*="nk-ad-gate.js"]'), zone = z && document.querySelector(z.getAttribute('data-zone') || '#ad-banner');
    if (zone) {
      // 広告が入る前は、箱の高さが0のことがある（出身地など）。その時は、画面の下に320×50が入るものとしてよける
      var r = zone.getBoundingClientRect();
      if (r.height > 20 && r.top > innerHeight * 0.6) return Math.max(0, innerHeight - r.top + 12 - Math.max(8, safeBottom()));
      return r.bottom > 0 && r.bottom < innerHeight * 0.4 ? 0 : CONFIG.AD - 8;
    }
    var ads = [].slice.call(document.querySelectorAll('.nk-ad-live,[data-nk-place="result"]')).concat(R ? [].slice.call(R.querySelectorAll('[data-nk-ad="result"]')) : []);
    for (var i = 0; i < ads.length; i++) {
      if (ads[i].classList.contains('nk-ad-top')) continue;
      var ar = ads[i].getBoundingClientRect();
      if (!(ar.height > 20 && ar.bottom < innerHeight - 60)) return CONFIG.AD - 8;   // カードの中に広告が出るゲームでは、画面の下は空いている
    }
    return 0;
  }
  function topAd(R) {   // 上に広告を出すゲーム：その下のはし（なければ0）
    var t = R.querySelector('.nk-ad-top[data-nk-ad="result"]'), r = t && t.getBoundingClientRect();
    return r && r.height > 20 ? r.bottom + 6 : 0;
  }
  function putShelf(l, size, gap, at) {
    var box = makeShelf(l, size); if (!box) return false;
    box.style.setProperty('--nk-b', gap + 'px');
    if (at) { box.style.left = at.x + 'px'; box.style.right = 'auto'; box.style.width = at.w + 'px'; }
    document.body.appendChild(box); void box.offsetWidth; box.classList.add('nk-in'); shelf = box;
    return true;
  }
  function openShelf() {   // 小さい棚を押した → 棚を下から開く
    if (shelf) return;
    opened = true;
    if (!putShelf(lang(), '', baseGap(host))) { opened = false; location.href = CONFIG.LIST[lang()] || CONFIG.LIST.ja; return; }
    if (btn) btn.style.display = 'none';
  }
  function closeShelf() { opened = false; out(shelf); shelf = null; if (btn) btn.style.display = ''; }
  function out(c) { if (c) { c.classList.remove('nk-in'); c.classList.add('nk-out'); setTimeout(function () { c.remove(); }, 300); } }

  // 結果画面の中身が、どこからどこまであるか。出てくる動き（CSS のアニメーション）の途中でも正しく測れるように、
  // 動きを一瞬だけ「終わった所」に進めて測り、すぐ元に戻す（画面には映らない）
  function settled(R, f) {
    var an = []; try { an = R.getAnimations({ subtree: true }); } catch (e) { }
    var back = [];
    an.forEach(function (a) { try { var end = a.effect.getComputedTiming().endTime; if (isFinite(end) && a.currentTime !== null && a.currentTime < end) { back.push([a, a.currentTime]); a.currentTime = end; } } catch (e) { } });
    try { return f(); } finally { back.forEach(function (q) { try { q[0].currentTime = q[1]; } catch (e) { } }); }
  }
  function lay(e) { return e.getBoundingClientRect(); }
  var CLEAR = /^(transparent|rgba\(\d+, \d+, \d+, 0(\.[0-3]\d*)?\))$/;   // ほとんど透明な色
  function face(e) { var cs = getComputedStyle(e); return cs.backgroundImage !== 'none' || !CLEAR.test(cs.backgroundColor) || parseFloat(cs.borderTopWidth) > 0; }   // 色・絵・ふちのある箱か
  function covered(R) {   // 結果のカードの下になっている、外の文字の数
    var q = lay(R), n = 0, tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), nd, rg = document.createRange();
    while ((nd = tw.nextNode())) {
      if (!nd.nodeValue.trim() || R.contains(nd) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(nd.parentElement.tagName)) continue;
      rg.selectNodeContents(nd); if (hit(rg.getBoundingClientRect(), q.left, q.top, q.right, q.bottom) && seenEl(nd.parentElement)) n++;
    }
    return n;
  }
  function scrolls(e) { return /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 6; }
  function content(R) { return settled(R, function () { return content0(R); }); }
  function content0(R) {   // → { a:[見えている物の場所], long: 下へ長くスクロールする箱 }
    var a = [], long = null, W = innerWidth, H = innerHeight;
    (function walk(e, root) {
      for (var i = 0; i < e.children.length; i++) {
        var c = e.children[i];
        if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|BR)$/.test(c.tagName) || c.matches('.nk-ad,.nk-shelf,.nk-next,.nk-ad-band,[data-nk-ad],#nkw-left,#nkw-right,#nkw-confirm')) continue;
        if (!c.getClientRects().length) continue;
        var cs = getComputedStyle(c); if (cs.visibility === 'hidden') continue;
        if (c instanceof SVGElement) { a.push(c.getBoundingClientRect()); continue; }
        var r = lay(c), big = r.width >= W * 0.9 && r.height >= H * 0.8;
        if (cs.overflowY !== 'visible' && !big && r.height > 30) { a.push(r); if (scrolls(c) && !long) long = c; continue; }   // 中で切れる箱は、箱の大きさで見る
        if (scrolls(c) && !long) long = c;
        var txt = false; for (var n = c.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) { txt = true; break; }
        var fc = /^(IMG|CANVAS|VIDEO|BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(c.tagName) || face(c);
        if (r.width > 1 && r.height > 1 && !big && (txt || fc)) a.push(r);
        walk(c);
      }
    })(R);
    if (scrolls(R)) long = R;
    var q = lay(R);
    if (!(q.width >= W * 0.9 && q.height >= H * 0.8) && face(R)) a.push(q);
    return { a: a, long: long };
  }
  function setPad(R, ps) {   // 結果画面を棚の分だけ上へ寄せる（前の値は覚えておいて、unPad で戻す）
    hostPad = ps.map(function (q) { return [q[0], R.style.getPropertyValue(q[0]), R.style.getPropertyPriority(q[0])]; });
    ps.forEach(function (q) { R.style.setProperty(q[0], q[1], 'important'); });
  }
  function unPad() {
    if (host && hostPad) hostPad.forEach(function (q) { if (q[1]) host.style.setProperty(q[0], q[1], q[2]); else host.style.removeProperty(q[0]); });
    hostPad = null;
  }
  // この高さの棚を出しても、何にもかからないか。入るなら { x, w }（左はしと幅）、入らなければ null
  function fits(R, size, gap, minTop) {
    var H = innerHeight, sb = Math.max(8, safeBottom()), y1 = H - sb - gap, y0 = y1 - size.h, w = Math.min(560, innerWidth - 16), x0 = (innerWidth - w) / 2, x1 = x0 + w, i, r;
    // 結果画面の外のボタン（音・操作のボタンなど）が角にある時は、その分だけ棚をせまくする
    var els = document.querySelectorAll(BTN);
    for (i = 0; i < els.length; i++) {
      r = els[i].getBoundingClientRect();
      if (R.contains(els[i]) || !hit(r, x0, y0 - 4, x1, y1) || !seenEl(els[i])) continue;
      if (r.left > innerWidth / 2) x1 = Math.min(x1, r.left - 8); else if (r.right < innerWidth / 2) x0 = Math.max(x0, r.right + 8); else return null;
    }
    if (x1 - x0 < CONFIG.MIN_W) return null;
    var c = content(R); if ((c.long && c.long !== R) || !c.a.length) return null;   // 余白を足したせいで少しスクロールできるだけなら、全部見えていればよい
    for (i = 0; i < c.a.length; i++) {
      r = c.a[i];
      if (r.right > x0 && r.left < x1 && r.bottom > y0 - 4 && r.top < y1) return null;
      if (r.top < minTop && r.bottom > 0) return null;
    }
    return { x: Math.round(x0), w: Math.round(x1 - x0) };
  }
  // A：結果画面が出たらすぐ、棚の場所をあける（あとから動くと押しまちがえるので、先に動かす）
  function reserve(R) {
    host = R; hostPad = null;
    var r = lay(R), gap = baseGap(R), before = content(R), top = Infinity, bottom = 0, sb = Math.max(8, safeBottom());
    if (before.long || !before.a.length) return null;
    before.a.forEach(function (q) { top = Math.min(top, q.top); bottom = Math.max(bottom, q.bottom); });
    var head = Math.max(Math.max(8, safeTop()) + CONFIG.HEAD - 8, topAd(R)), minTop = Math.min(top - 1, head);
    var full = r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.8;   // 画面いっぱいの結果画面か、まんなかに出るカードか
    for (var i = 0; i < CONFIG.SIZES.length; i++) {
      var z = CONFIG.SIZES[i], res = { size: z, gap: gap, minTop: minTop }, y0 = innerHeight - sb - gap - z.h;
      if ((res.at = fits(R, z, gap, minTop))) return res;            // そのままで空いている
      if (full) {
        var px = Math.round(r.bottom - y0 + 6);
        setPad(R, [['padding-bottom', px + 'px']]); if ((res.at = fits(R, z, gap, minTop))) return res;
        unPad();
        setPad(R, [['padding-bottom', px + 'px'], ['padding-top', Math.max(0, Math.round(head + 2 - r.top)) + 'px']]); if ((res.at = fits(R, z, gap, minTop))) return res;
        unPad();
      } else if (face(R) && !R.querySelector('.nk-ad') && bottom - y0 + 5 <= top - head) {        // カードごと上へずらす（カードの外の文字に、新しくかぶらない時だけ。中に広告があるカードは、広告まで動くのでずらさない）
        var n0 = covered(R);
        setPad(R, [['translate', '0 ' + -Math.ceil(bottom - y0 + 5) + 'px']]); if ((res.at = fits(R, z, gap, minTop)) && covered(R) <= n0) return res;
        unPad();
      }
    }
    return null;
  }
  // C：下へ長い結果画面・場所が決まっているゲーム
  function putFlow(R) {
    var l = lang(), at = document.querySelectorAll('[data-nk-next]'), i, b;
    for (i = 0; i < at.length; i++) if (shown(at[i].parentElement)) { if ((b = makeShelf(l, ''))) { b.classList.add('nk-flow'); at[i].appendChild(b); flows.push(b); } }
    if (at.length) return flows.length ? 'slot' : '';
    var sc = content(R).long; if (!sc) return '';
    for (i = 0; i < 2; i++) {   // 横ならびの箱には足せないので、中のいちばん大きい箱へ
      var cs = getComputedStyle(sc);
      if (!/flex|grid/.test(cs.display) || (/flex/.test(cs.display) && /column/.test(cs.flexDirection))) break;
      var bigc = null; [].forEach.call(sc.children, function (c) { if (c.offsetHeight > (bigc ? bigc.offsetHeight : 40) && !c.matches('.nk-ad')) bigc = c; });
      if (!bigc || i === 1) return ''; sc = bigc;
    }
    if (sc.clientWidth < 240 || !(b = makeShelf(l, ''))) return '';
    b.classList.add('nk-flow'); sc.appendChild(b); flows.push(b);
    return 'flow';
  }

  // B：小さい棚
  function make(l, txt, icon, go) {   // 左上からひょこっと出る小さいボタン（B とフォローで共通）
    var box = el('div', 'nk-next'), a = go || el('button', 'nk-g'), t = el('span', '', txt[0]);
    a.classList.add('nk-g'); if (a.tagName === 'BUTTON') a.type = 'button';
    a.appendChild(icon); icon.setAttribute('aria-hidden', 'true'); t.setAttribute('data-go', txt[0]); t.setAttribute('data-sm', txt[1]); a.appendChild(t);
    var ar = el('b', '', '›'); ar.setAttribute('aria-hidden', 'true'); a.appendChild(ar);
    var x = el('button', 'nk-x', '×'); x.type = 'button'; x.setAttribute('aria-label', (TXT[l] || TXT.ja).close);
    box.appendChild(a); box.appendChild(x); stop(box);
    return box;
  }
  function showMini() {
    var l = lang(), tx = TXT[l] || TXT.ja, gs = pick(l).slice(0, 3), box;
    if (gs.length) { var th = el('span', 'nk-t'); gs.forEach(function (g) { th.appendChild(pic(g)); }); box = make(l, [tx.nx, tx.nx], th); box.classList.add('nk-mini'); box.querySelector('.nk-g').setAttribute('aria-label', tx.nx); box.querySelector('.nk-g').addEventListener('click', openShelf); }
    else { var a = el('a'); a.href = CONFIG.LIST[l] || CONFIG.LIST.ja; a.setAttribute('data-google-vignette', 'false'); box = make(l, [tx.go, tx.sm], el('i', '', '🎮'), a); }   // 表が読めない時は、一覧へのボタン
    box.querySelector('.nk-x').addEventListener('click', function () { closed = true; hide(); });
    // 大きさをはかって、文字・ボタンにかからない高さを選ぶ
    box.classList.add('nk-ms');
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
    box.classList.remove('nk-ms');
    void box.offsetWidth;
    box.classList.add('nk-in');
    btn = box;
  }
  function size(box, sm) {
    var t = box.querySelector('[data-go]');
    box.classList.toggle('nk-sm', sm);
    t.textContent = t.getAttribute(sm ? 'data-sm' : 'data-go');
  }
  function hide(now) {
    clearTimeout(flT);
    [btn, flw, shelf].forEach(function (c) { if (c) { if (now) c.remove(); else out(c); } });
    flows.forEach(function (c) { c.remove(); });
    if (!closed) unPad(); // ×で閉じた時は、結果画面を動かさない（押しまちがえないように、場所はそのまま）
    btn = null; flw = null; shelf = null; flows = []; opened = false; mode = '';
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
    var l = lang(), tx = TXT[l] || TXT.ja, a = el('a', 'nk-fl-a'); a.href = CONFIG.FOLLOW; a.target = '_blank'; a.rel = 'noopener'; a.setAttribute('aria-label', tx.ft);
    var box = make(l, [tx.fgo, tx.fsm], el('i', '', '𝕏'), a); box.classList.add('nk-fl', 'nk-ms');
    a.addEventListener('click', function () { flMute(60); });
    box.querySelector('.nk-x').addEventListener('click', function () { flMute(14); if (flw) { flw.remove(); flw = null; } });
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
        box.classList.remove('nk-ms'); void box.offsetWidth; box.classList.add('nk-in');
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
    if (!e || e.closest('.nk-next,.nk-shelf,.nk-ad,.nk-ad-band,.nk-ad-pre')) return false;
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
  function safeBottom() {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;bottom:0;height:env(safe-area-inset-bottom);visibility:hidden';
    document.body.appendChild(d); var v = d.offsetHeight; d.remove(); return v;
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
    if (shelf && !opened) {   // 棚にボタンがかかってきた → 小さい棚に変える（横にすべる動きの途中でもまちがえないように、左右は置き場所で見る）
      var q = shelf.getBoundingClientRect(), ql = shelf.offsetLeft;
      if (onButton(ql, q.top + 2, ql + shelf.offsetWidth, q.bottom - 2)) { shelf.remove(); shelf = null; mode = 'mini'; memo(true); showMini(); }
      return;
    }
    if (opened) return;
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
  function onResult() {   // いま見えている結果画面（なければ null）
    var rs = document.querySelectorAll('[data-nk-ad="result"]');
    for (var i = 0; i < rs.length; i++) {
      var h = rs[i].parentElement;
      if (h && h !== document.body && shown(h)) return h;
    }
    var sel = extraSel();
    if (sel) {
      var list; try { list = document.querySelectorAll(sel); } catch (e) { list = []; }
      for (var j = 0; j < list.length; j++) if (shown(list[j])) return list[j];
    }
    return null;
  }
  // このゲーム・この画面の大きさでは棚が入らなかった、と覚えておく（次の結果画面で、ためしに動かすのをやめる）
  function memo(set) {
    var k = 'nkw_next_mini_' + SLUG + '_' + innerWidth + 'x' + Math.round(innerHeight / 60);
    if (set && TEST) console.warn('nk-next: 棚が入らない');
    try { if (set) sessionStorage.setItem(k, '1'); return sessionStorage.getItem(k) === '1'; } catch (e) { return false; }
  }
  var since = 0, plan = null, step = 0;   // step：0＝結果画面ではない 1＝場所をあけて待っている 2＝出した
  function safe(f) { try { return f(); } catch (e) { if (TEST) console.warn('nk-next:', e && e.message); return null; } }
  function tick() {
    slot();
    var R = onResult();
    if (!R) { if (step) { hide(); unPad(); plan = null; host = null; } since = 0; step = 0; wasOn = false; return; }
    if (step && R !== host) { hide(true); step = 0; }   // 結果画面が別の画面に切りかわった
    if (!step) {
      step = 1; since = Date.now(); host = R; hostPad = null; plan = null; load(); markPlayed(); nth = round(true);
      if (!closed && !CONFIG.MINI[SLUG] && !document.querySelector('[data-nk-next]') && !memo()) plan = safe(function () { return reserve(R); });
      return;
    }
    if (step === 2) { keepClear(); return; }
    var t = Date.now() - since;
    if (!data && asking && t < 4000) return;
    if (plan && t >= CONFIG.SHELF_AFTER) {
      plan.at = safe(function () { return fits(R, plan.size, plan.gap, plan.minTop); });
      if (!plan.at) { unPad(); plan = safe(function () { return reserve(R); }); }   // 結果の中身がふえた → 測り直す
      if (!plan) memo(true);
      else if (!closed) { if (putShelf(lang(), plan.size.k, plan.gap, plan.at)) mode = plan.size.k || 'shelf'; else unPad(); }
      if (mode || closed) { step = 2; wasOn = true; follow(); return; }
      plan = null;
    }
    if (t < CONFIG.SHOW_AFTER) return;
    step = 2; wasOn = true;
    if (!closed) {
      safe(function () { mode = putFlow(R); });
      if (mode !== 'slot') { safe(showMini); mode = mode || 'mini'; }
    }
    follow();
  }
  function follow() { flT = setTimeout(function () { safe(showFollow); }, CONFIG.FOLLOW_AFTER); }
  var wasOn = false;
  setInterval(tick, 150);
  setTimeout(load, 5000);   // 結果画面ですぐ出せるように、遊んでいる間に表（約13KB）だけ読んでおく
  // 横向きにした・言語を切りかえた時は、出し直す
  var lastW = innerWidth;
  window.addEventListener('resize', function () { if (innerWidth === lastW) return; lastW = innerWidth; if (step) { hide(true); unPad(); step = 0; } });
  new MutationObserver(function () { if (step === 2 && !closed) { hide(true); unPad(); step = 0; } }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  // 確認用（自動テストから呼ぶ）
  window.__nkNextState = function () {
    return { mode: mode, closed: closed, onResult: !!onResult(), n: shelf ? shelf.querySelectorAll('.nk-c').length : 0, flow: flows.length, pad: host && hostPad ? host.style.paddingBottom : '', mini: btn ? btn.style.getPropertyValue('--nk-next-top') + (btn.classList.contains('nk-sm') ? ' sm' : '') : '',
      follow: document.querySelector('[data-nk-follow] .nk-follow') ? 'slot' : flw ? flw.style.getPropertyValue('--nk-next-top') : hasOwnFollow() ? 'own' : '' };
  };
})();
