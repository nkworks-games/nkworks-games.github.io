/* N.K. Works 共通：ランキング（文書「お金がかからないランキングの付け方」のゲーム側の部品）
 * ・見る時は、置き場のファイル（/rank/ゲームID.json）だけを読む。受付係は呼ばない
 * ・送るのは、ファイルに書いてある「送っていい線」をこえた時だけ。名前は言葉を2つ選ぶだけ（文字は打たせない）
 * ・nkworks-games.com の上で、埋め込み（iframe）でない時だけ動く。ファイルも受付係も8秒返事がなければ、ランキングだけかくす
 * 使い方：
 *   NKRank.init({ game: 'kono-kori', order: 'high', fmt: (v) => (v / 100).toFixed(2) + '%', portal: false })
 *                                    （seek: true をつけると、表を開いた時に自分の行まで送る）
 *   NKRank.enabled                 … 使える時だけ true
 *   await NKRank.submit({ v, c })  … { st: 'sent' | 'below' | 'same' | 'off' | 'nofile' | 'fail' | 'busy' | 'day', mine }（nofile＝置き場が読めない→かくす／fail・busy＝受付がお休み／day＝0時をすぎてお題が変わった）
 *   NKRank.open('today' | 'all')   … ランキングの画面
 *   お題が2種類あるゲーム（毎日変わるお題＋いつもの物など）は、init に tabs を渡す：
 *     tabs: [{ k: 'day', game: 'kono-kori-day', list: 'today', name: { ja: '今日の氷', … }, note: { ja: '…', … }, first: 7000（毎日の始まりの線） }, { k: 'std', game: 'kono-kori', list: 'all', name: { … } }]
 *     送る時は submit({ v, c, game: 'kono-kori-day', day: 20261222 })、開く時は open('day')。day は、毎日変わるお題の日（受付係が今日かどうか確かめる）
 *   await NKRank.board(ゲームID)   … ファイルの中身（today・all・yday＝昨日の1位と切り方）
 *   await NKRank.ticket()          … 遊び始める前にもらう整理券 { t, seed, at }（もらえない時は null）。seed を乱数の種にして遊び、終わったら submit({ v, c, tk: t }) で送る。
 *                                    種は受付係も券から同じように作るので、楽な出方をえらべない。券は1回きり・5分で切れる
 *   NKRank.onChange = () => {}     … 自分の順位が変わった時（結果画面の文を書き直す）
 * 本人の端末には、受付係の返事を控えておく（ファイルより新しい間は控えを見せる。開き直しても自分の記録が消えて見えない）
 */
(function () {
  'use strict';
  if (window.NKRank) return;
  var SITE = 'nkworks-games.com', SITEKEY = '0x4AAAAAAG68loGZvmF8oTOY', TIMEOUT = 8000;
  // ===== [SEC:WORDS] =====  名前の言葉（番号で送るので、4言語で同じ順番にそろえる。受付係の NAME_A・NAME_B と同じ数）
  var A = {
    ja: ['はらぺこ', 'ねむたい', 'ひんやり', 'きらきら', 'のんびり', 'せっかちな', 'まじめな', 'ふわふわ', 'ゆかいな', 'こっそり', 'でっかい', 'ちいさな', 'さすらいの', 'ほかほか', 'つよきな', 'よわきな', 'ごきげん', 'なぞの', 'かしこい', 'くいしんぼう', 'さわやか', 'ねぼけた', 'てきぱき', 'ぴかぴか', 'ぽかぽか', 'ひみつの', 'けなげな', 'みならい', 'ベテラン', 'でんせつの', 'しずかな', 'にぎやか', 'まよえる', 'ひらめく', 'さむがり', 'あつがり', 'おしゃれな', 'まんぷく', 'ふしぎな', 'いさましい'],
    en: ['Hungry', 'Sleepy', 'Chilly', 'Sparkly', 'Laid-back', 'Hasty', 'Serious', 'Fluffy', 'Jolly', 'Sneaky', 'Giant', 'Tiny', 'Wandering', 'Toasty', 'Bold', 'Timid', 'Cheerful', 'Mysterious', 'Clever', 'Greedy', 'Breezy', 'Groggy', 'Speedy', 'Shiny', 'Sunny', 'Secret', 'Plucky', 'Rookie', 'Veteran', 'Legendary', 'Quiet', 'Lively', 'Lost', 'Inspired', 'Shivering', 'Overheated', 'Stylish', 'Stuffed', 'Curious', 'Brave'],
    ko: ['배고픈', '졸린', '시원한', '반짝이는', '느긋한', '성급한', '성실한', '폭신한', '유쾌한', '몰래몰래', '커다란', '조그만', '떠돌이', '따끈한', '당찬', '소심한', '신난', '수수께끼의', '똑똑한', '먹보', '상쾌한', '잠이 덜 깬', '척척', '반들반들', '따사로운', '비밀의', '기특한', '견습', '베테랑', '전설의', '조용한', '시끌벅적', '길 잃은', '번뜩이는', '추위 타는', '더위 타는', '멋쟁이', '배부른', '신기한', '용감한'],
    zh: ['饿肚子的', '困困的', '凉凉的', '闪闪的', '悠闲的', '急性子的', '认真的', '软绵绵的', '快乐的', '偷偷的', '巨大的', '小小的', '流浪的', '热乎乎的', '强势的', '胆小的', '心情好的', '神秘的', '聪明的', '贪吃的', '清爽的', '迷糊的', '麻利的', '亮晶晶的', '暖洋洋的', '秘密的', '坚强的', '见习', '老练的', '传说中的', '安静的', '热闹的', '迷路的', '灵光一闪的', '怕冷的', '怕热的', '时髦的', '吃饱的', '奇妙的', '勇敢的'],
  };
  var B = {
    ja: ['たぬき', 'ペンギン', 'しろくま', 'うさぎ', 'ねこ', 'いぬ', 'パンダ', 'カワウソ', 'アザラシ', 'フクロウ', 'ハムスター', 'カピバラ', 'きつね', 'りす', 'くじら', 'いるか', 'ひよこ', 'かめ', 'ラッコ', 'コアラ', 'ゴリラ', 'ライオン', 'トラ', 'ぞう', 'キリン', 'ひつじ', 'アルパカ', 'もぐら', 'かえる', 'たこ', 'くらげ', 'ゆきだるま', 'おにぎり', 'だいふく', 'ロボット', 'にんじゃ', 'まほうつかい', 'たんてい', 'しょくにん', 'こおりやさん'],
    en: ['Tanuki', 'Penguin', 'Polar Bear', 'Bunny', 'Cat', 'Pup', 'Panda', 'Otter', 'Seal', 'Owl', 'Hamster', 'Capybara', 'Fox', 'Squirrel', 'Whale', 'Dolphin', 'Chick', 'Turtle', 'Sea Otter', 'Koala', 'Gorilla', 'Lion', 'Tiger', 'Elephant', 'Giraffe', 'Sheep', 'Alpaca', 'Mole', 'Frog', 'Octopus', 'Jellyfish', 'Snowman', 'Rice Ball', 'Mochi', 'Robot', 'Ninja', 'Wizard', 'Detective', 'Craftsman', 'Ice Seller'],
    ko: ['너구리', '펭귄', '북극곰', '토끼', '고양이', '강아지', '판다', '수달', '물범', '부엉이', '햄스터', '카피바라', '여우', '다람쥐', '고래', '돌고래', '병아리', '거북이', '해달', '코알라', '고릴라', '사자', '호랑이', '코끼리', '기린', '양', '알파카', '두더지', '개구리', '문어', '해파리', '눈사람', '주먹밥', '찹쌀떡', '로봇', '닌자', '마법사', '탐정', '장인', '얼음 장수'],
    zh: ['狸猫', '企鹅', '北极熊', '兔子', '猫咪', '小狗', '熊猫', '水獭', '海豹', '猫头鹰', '仓鼠', '水豚', '狐狸', '松鼠', '鲸鱼', '海豚', '小鸡', '乌龟', '海獭', '考拉', '大猩猩', '狮子', '老虎', '大象', '长颈鹿', '绵羊', '羊驼', '鼹鼠', '青蛙', '章鱼', '水母', '雪人', '饭团', '大福', '机器人', '忍者', '魔法师', '侦探', '匠人', '卖冰人'],
  };
  // ===== [SEC:TEXT] =====
  var TX = {
    ja: { title: 'ランキング', today: '今日', all: '歴代', you: 'あなた', name: '名前', change: '変える', ok: '決める', dice: 'おまかせ', close: '閉じる', empty: 'まだだれもいません。最初の1人になろう', fail: 'ランキングを読みこめませんでした', wait: '確認中', note: 'ほかの人の画面には、数分でのります', next: '次にランキングにのった時から、この名前になります', rank: '{r}位' },
    en: { title: 'Ranking', today: 'Today', all: 'All-time', you: 'You', name: 'Name', change: 'Change', ok: 'Done', dice: 'Random', close: 'Close', empty: 'No one yet. Be the first!', fail: "Couldn't load the ranking", wait: 'checking', note: 'Shows up for everyone within a few minutes', next: 'Your next ranked score will use this name', rank: '#{r}' },
    ko: { title: '랭킹', today: '오늘', all: '역대', you: '나', name: '이름', change: '바꾸기', ok: '결정', dice: '랜덤', close: '닫기', empty: '아직 아무도 없어요. 첫 번째가 되어 보세요', fail: '랭킹을 불러오지 못했어요', wait: '확인 중', note: '다른 사람 화면에는 몇 분 안에 올라가요', next: '다음에 랭킹에 오를 때부터 이 이름이 돼요', rank: '{r}위' },
    zh: { title: '排行榜', today: '今天', all: '历代', you: '你', name: '名字', change: '更改', ok: '确定', dice: '随机', close: '关闭', empty: '还没有人上榜。来当第一个吧', fail: '排行榜读取失败', wait: '确认中', note: '几分钟内其他人也能看到', next: '下次上榜时起使用这个名字', rank: '第{r}名' },
  };
  var NA = A.ja.length, NB = B.ja.length;
  var cfg = null, cache = {}, cacheAt = {}, tab = 'today', root = null, tsP = null, wid = null;
  var lang = function () { var l = (document.documentElement.lang || 'ja').toLowerCase(); return l.indexOf('zh') === 0 ? 'zh' : TX[l.slice(0, 2)] ? l.slice(0, 2) : 'en'; };
  var t = function (k, v) { var s = TX[lang()][k]; return v ? s.replace('{r}', v.r) : s; };
  var ls = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できなくても遊べる */ } };
  function nameOf(n) { var l = lang(), a = A[l][n[0]] || A.ja[0], b = B[l][n[1]] || B.ja[0]; return l === 'ja' || l === 'zh' ? a + b : a + ' ' + b; }
  function myName() { var n = null; try { n = JSON.parse(ls('nkw_rank_name')); } catch (e) { n = null; } if (!n || n.length !== 2 || !(n[0] >= 0 && n[0] < NA && n[1] >= 0 && n[1] < NB)) { n = [Math.floor(Math.random() * NA), Math.floor(Math.random() * NB)]; lsSet('nkw_rank_name', JSON.stringify(n)); } return n; }
  function device() { var d = ls('nkw_rank_dev'); if (!/^[a-z0-9]{20}$/.test(d || '')) { var a = new Uint8Array(20), s = 'abcdefghijklmnopqrstuvwxyz0123456789'; crypto.getRandomValues(a); d = ''; for (var i = 0; i < 20; i++) d += s[a[i] % 36]; lsSet('nkw_rank_dev', d); } return d; }
  var myHashP = null;
  function myHash() { if (!myHashP) myHashP = crypto.subtle.digest('SHA-256', new TextEncoder().encode('nkw-rank:' + device())).then(function (h) { return Array.prototype.slice.call(new Uint8Array(h), 0, 5).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); return myHashP; }
  function withTimeout(p, ms) { return new Promise(function (res, rej) { var k = setTimeout(function () { rej(new Error('timeout')); }, ms); p.then(function (v) { clearTimeout(k); res(v); }, function (e) { clearTimeout(k); rej(e); }); }); }
  function ownKey(g) { return 'nkw_rank_own:' + g; }
  function own(g) { try { return JSON.parse(ls(ownKey(g))); } catch (e) { return null; } }
  function jstDay() { var d = new Date(Date.now() + 324e5); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); } // 日本時間の今日（例 20261222）
  // 受付係に「線にとどかない」と言われたら、その線を覚えて、その日はとどかない記録を送らない（線のファイルは最大10分古いので、覚えないと遊ぶたびに送ってしまう）
  function lineKey(g) { return 'nkw_rank_line:' + g; }
  function lineSaw(g) { try { var o = JSON.parse(ls(lineKey(g))); return o && o.day === jstDay() ? o.line : null; } catch (e) { return null; } }
  function lineSet(g, v) { if (typeof v !== 'number') return; var o = lineSaw(g); if (o === null || better(v, o)) lsSet(lineKey(g), JSON.stringify({ day: jstDay(), line: v })); }
  function tabOf(k) { return cfg.tabs.filter(function (x) { return x.k === k; })[0] || cfg.tabs[0]; }
  function listOf(g) { return cfg.tabs.filter(function (x) { return x.game === g; })[0].list; } // そのゲームで、順位を見せる方の表

  // ===== [SEC:BOARD] =====  置き場のファイルを読む（1分ごとに変わる番号を付ける）。控えの方が新しければ控えを使う
  function board(g, force) {
    if (!api.enabled) return Promise.resolve(null);
    g = g || cfg.game;
    if (!force && cache[g] && Date.now() - cacheAt[g] < 30000) return Promise.resolve(cache[g]);
    var url = '/rank/' + g + '.json?m=' + Math.floor(Date.now() / 60000);
    return withTimeout(fetch(url).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }), TIMEOUT).then(function (f) {
      var o = own(g);
      var b = { day: f.day, line: f.line, updated: f.updated, today: f.today || [], all: f.all || [], yday: f.yday || null, mineT: null, mineA: null };
      if (f.day < jstDay()) { b.day = jstDay(); b.today = []; var fl = cfg.tabs.filter(function (x) { return x.game === g; })[0].first; b.line = fl !== undefined ? fl : cfg.order === 'low' ? Infinity : -Infinity; b.yday = null; } // 0時をすぎて、ファイルがまだ昨日の分の時：今日は空から。線は、始まりの線（tabs の first）。なければ受付係が決める
      if (o && o.at > f.updated) { if (o.day === b.day) b.today = o.today.list; b.all = o.all.list; b.mineT = o.day === b.day ? o.today.mine : null; b.mineA = o.all.mine; }
      cache[g] = b; cacheAt[g] = Date.now(); return b;
    }).catch(function () { return null; });
  }
  function better(a, b) { return cfg.order === 'low' ? a < b : a > b; }

  // ===== [SEC:SEND] =====  線をこえた時だけ、人間確認の券をつけて受付係へ送る
  function loadTs() {
    if (!tsP) tsP = new Promise(function (res, rej) { window.__nkrTsLoad = function () { res(window.turnstile); }; var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__nkrTsLoad'; s.async = true; s.onerror = function () { tsP = null; rej(new Error('ts load')); }; document.head.appendChild(s); });
    return tsP;
  }
  function token(ms) {
    return withTimeout(loadTs().then(function (ts) {
      return new Promise(function (res, rej) {
        var box = document.getElementById('nkr-ts');
        if (!box) { box = document.createElement('div'); box.id = 'nkr-ts'; box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;left:-9999px;bottom:0;width:300px;height:70px;overflow:hidden'; document.body.appendChild(box); }
        if (wid !== null) { try { ts.remove(wid); } catch (e) { /* 前の分がなくてもよい */ } }
        wid = ts.render(box, { sitekey: SITEKEY, action: 'rank', callback: res, 'error-callback': function () { rej(new Error('ts')); }, 'timeout-callback': function () { rej(new Error('ts')); } });
      });
    }), ms || TIMEOUT);
  }
  function ticket() { // 整理券：人間確認の券を先に取り、その券から乱数の種を作る
    if (!api.enabled) return Promise.resolve(null);
    return token(15000).then(function (tk) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode('nkw-seed:' + tk)).then(function (h) { return { t: tk, seed: new DataView(h).getUint32(0), at: Date.now() }; }); }).catch(function () { return null; });
  }
  function submit(rec) {
    if (!api.enabled) return Promise.resolve({ st: 'off' });
    var g = rec.game || cfg.game, L = listOf(g);
    return board(g, true).then(function (b) {
      if (!b) return { st: 'nofile' }; // 置き場が返事をしない時は、ランキングだけかくす
      if (rec.day && rec.day !== b.day) return { st: 'day' }; // お題の日が変わっている
      var o = own(g), om = o && (L === 'all' ? o.all.mine : o.day === b.day ? o.today.mine : null); if (om && !better(rec.v, om.v)) return { st: 'same', mine: om }; // 自分の記録より低い：送らずに、自分の順位を見せる（線より先に見る。午前は線が高めなので）
      var sl = lineSaw(g); if (better(b.line, rec.v) || (sl !== null && better(sl, rec.v))) return { st: 'below' };
      return (rec.tk ? Promise.resolve(rec.tk) : token()).then(function (tk) {
        return withTimeout(fetch('/api/rank/submit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-nk-rank': '1' }, body: JSON.stringify({ g: g, v: rec.v, c: rec.c, n: myName(), d: device(), t: tk, day: rec.day || undefined }) }), TIMEOUT);
      }).then(function (r) {
        if (r.status === 503) return { st: 'busy' };
        return r.json().then(function (j) {
          lineSet(g, j.line);
          if (j.ok) { lsSet(ownKey(g), JSON.stringify({ at: Date.now(), day: j.day, today: j.today, all: j.all })); cache[g] = null; if (api.onChange) api.onChange(); return { st: 'sent', mine: (L === 'all' ? j.all : j.today).mine, mineAll: j.all.mine }; }
          return { st: j.why === 'line' ? 'below' : j.why === 'day' ? 'day' : 'fail' };
        }, function () { return { st: 'fail' }; }); // 門番の確認ページ（JSONでない）が返った時
      }).catch(function () { return { st: 'fail' }; });
    });
  }

  // ===== [SEC:VIEW] =====  ランキングの画面
  var CSS = '#nkr{position:fixed;inset:0;z-index:9300;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font:15px/1.4 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}#nkr[hidden]{display:none}' +
    '#nkr .p{width:min(92vw,400px);max-height:min(86vh,640px);display:flex;flex-direction:column;background:#10202a;color:#eaf6fb;border:1px solid rgba(223,243,251,.25);border-radius:16px;overflow:hidden}' +
    '#nkr .h{display:flex;align-items:center;padding:12px 14px 6px}#nkr .h b{flex:1;font-size:18px}#nkr button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}#nkr .x{font-size:22px;width:36px;height:36px;border-radius:18px;background:rgba(255,255,255,.08)}' +
    '#nkr .tb{display:flex;gap:6px;padding:4px 14px 8px}#nkr .tb button{flex:1;height:34px;border-radius:17px;border:1px solid rgba(223,243,251,.3)}#nkr .tb button.on{background:#f0bd74;color:#2a1a05;border-color:#f0bd74;font-weight:700}' +
    '#nkr .l{flex:1;overflow:auto;padding:0 10px;-webkit-overflow-scrolling:touch;min-height:120px}#nkr .r{display:flex;align-items:center;gap:8px;padding:7px 6px;border-bottom:1px solid rgba(223,243,251,.1)}#nkr .r i{font-style:normal;width:46px;text-align:right;opacity:.8;font-variant-numeric:tabular-nums}#nkr .r span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#nkr .r em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums}' +
    '#nkr .r.me{background:rgba(240,189,116,.18);border-radius:8px}#nkr .r.top1 i{color:#f0bd74;font-weight:700}#nkr .e{padding:28px 8px;text-align:center;opacity:.8}#nkr .r .yo{flex:none;font-size:11px;padding:1px 7px;border-radius:9px;background:#f0bd74;color:#2a1a05}' +
    '#nkr .f{padding:8px 14px 12px;border-top:1px solid rgba(223,243,251,.15);font-size:13px}#nkr .f .nm{display:flex;align-items:center;gap:8px}#nkr .f .nm span{flex:1}#nkr .f .ch{padding:5px 12px;border-radius:14px;border:1px solid rgba(223,243,251,.35)}#nkr .f .nt{opacity:.65;font-size:11px;margin-top:4px}' +
    '#nkr .ed{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}#nkr .ed select{flex:1 1 40%;min-width:0;font:inherit;padding:6px;border-radius:8px;background:#0a161d;color:#eaf6fb;border:1px solid rgba(223,243,251,.3)}#nkr .ed button{padding:6px 12px;border-radius:14px;border:1px solid rgba(223,243,251,.35)}#nkr .ed .go{background:#f0bd74;color:#2a1a05;border-color:#f0bd74;font-weight:700}#nkr .ed .nt{flex:1 1 100%}';
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
  function ensure() {
    if (root) return root;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = el('div'); root.id = 'nkr'; root.hidden = true; root.setAttribute('role', 'dialog');
    ['pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'wheel', 'keydown'].forEach(function (ev) { root.addEventListener(ev, function (e) { e.stopPropagation(); }); });
    root.addEventListener('click', function (e) { if (e.target === root) close(); });
    document.body.appendChild(root); return root;
  }
  function close() { if (root) root.hidden = true; }
  function render(b, h) {
    var r = ensure(); r.innerHTML = ''; var p = el('div', 'p'); r.appendChild(p);
    var hd = el('div', 'h'); hd.appendChild(el('b', '', t('title'))); var x = el('button', 'x', '×'); x.setAttribute('aria-label', t('close')); x.onclick = close; hd.appendChild(x); p.appendChild(hd);
    var tb = el('div', 'tb'); cfg.tabs.forEach(function (x) { var bt = el('button', x.k === tab ? 'on' : '', x.name ? x.name[lang()] || x.name.en : t(x.k)); bt.onclick = function () { tab = x.k; load(); }; tb.appendChild(bt); }); p.appendChild(tb);
    var l = el('div', 'l'); p.appendChild(l);
    if (!b) l.appendChild(el('div', 'e', t('fail')));
    else {
      var T = tabOf(tab).list === 'today', list = T ? b.today : b.all, mine = T ? b.mineT : b.mineA, seen = false;
      if (!list.length) l.appendChild(el('div', 'e', b.wait ? '…' : t('empty')));
      list.forEach(function (e) {
        var me = e.me || e.h === h; if (me) seen = true;
        var row = el('div', 'r' + (me ? ' me' : '') + (e.r === 1 ? ' top1' : '')); row.appendChild(el('i', '', t('rank', e))); row.appendChild(el('span', '', nameOf(e.n))); if (me) row.appendChild(el('b', 'yo', t('you'))); row.appendChild(el('em', '', cfg.fmt(e.v))); l.appendChild(row);
      });
      if (!seen && mine) { var row = el('div', 'r me'); row.appendChild(el('i', '', t('rank', mine))); row.appendChild(el('span', '', nameOf(myName()))); row.appendChild(el('b', 'yo', t('you') + (mine.k ? '' : '・' + t('wait')))); row.appendChild(el('em', '', cfg.fmt(mine.v))); l.appendChild(row); }
    }
    var f = el('div', 'f'), nmr = el('div', 'nm'); nmr.appendChild(el('span', '', t('name') + '：' + nameOf(myName()))); var ch = el('button', 'ch', t('change')); nmr.appendChild(ch); f.appendChild(nmr);
    ch.onclick = function () {
      if (f.querySelector('.ed')) return; var ed = el('div', 'ed'), n = myName(), s1 = el('select'), s2 = el('select'), l2 = lang();
      A[l2].forEach(function (w, i) { s1.add(new Option(w, i)); }); B[l2].forEach(function (w, i) { s2.add(new Option(w, i)); }); s1.value = n[0]; s2.value = n[1];
      var dice = el('button', '', '🎲 ' + t('dice')); dice.onclick = function () { s1.value = Math.floor(Math.random() * NA); s2.value = Math.floor(Math.random() * NB); };
      var go = el('button', 'go', t('ok')); go.onclick = function () { lsSet('nkw_rank_name', JSON.stringify([+s1.value, +s2.value])); render(b, h); };
      ed.appendChild(s1); ed.appendChild(s2); ed.appendChild(dice); ed.appendChild(go); ed.appendChild(el('div', 'nt', t('next'))); f.appendChild(ed);
    };
    var nt = tabOf(tab).note; if (nt) f.appendChild(el('div', 'nt', nt[lang()] || nt.en));
    f.appendChild(el('div', 'nt', t('note'))); p.appendChild(f);
    var mr = cfg.seek && l.querySelector('.me'); if (mr) l.scrollTop = mr.getBoundingClientRect().top - l.getBoundingClientRect().top - l.clientHeight / 2 + 20; // seek: true のゲームは、自分の行が見える所から始める
  }
  function load() { // いまのタブの表を読んで出す（読んでいる間は、控えがあればそれを出す）
    var k = tab, g = tabOf(k).game, c = cache[g]; render(c || { today: [], all: [], wait: 1 }, null);
    Promise.all([board(g), myHash()]).then(function (v) { if (!root.hidden && tab === k) render(v[0], v[1]); });
  }
  function open(k) { if (!api.enabled) return; tab = tabOf(k || tab).k; ensure().hidden = false; load(); }

  var api = {
    enabled: false, onChange: null,
    init: function (c) {
      cfg = { seek: !!c.seek, game: c.game, order: c.order || 'high', fmt: c.fmt || function (v) { return String(v); } };
      cfg.tabs = c.tabs || [{ k: 'today', game: c.game, list: 'today' }, { k: 'all', game: c.game, list: 'all' }];
      var top = true; try { top = window.top === window.self; } catch (e) { top = false; }
      api.enabled = location.hostname === SITE && top && !c.portal && !!window.fetch && !!(window.crypto && crypto.subtle);
      return api.enabled;
    },
    board: board, submit: submit, ticket: ticket, open: open, close: close, name: function () { return nameOf(myName()); }, nameOf: nameOf,
  };
  window.NKRank = api;
})();
