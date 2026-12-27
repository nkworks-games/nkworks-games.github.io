/* N.K. Works 共通：ランキング（文書「お金がかからないランキングの付け方」のゲーム側の部品）
 * ・見る時は、置き場のファイル（/rank/ゲームID.json）だけを読む。受付係は呼ばない
 * ・送るのは、ファイルに書いてある「送っていい線」をこえた時だけ。名前は、言葉を2つ選ぶか、日本語の画面では文字で打つ（ひらがな・カタカナ6文字まで。使えない言葉は受付係が断る）
 * ・名前を決めると、もうのっている記録の名前も変わる。打った名前は、記録の s に入る（n＝えらんだ言葉の番号は、いつも入っている）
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
 *   NKRank.onChange = () => {}     … 自分の順位が変わった時・確認が終わった時（結果画面の文を書き直す）
 *   返事の中身：mine＝いまの自分の順位 { r, v, k }。same で out: true の時は、抜かれて、いまの表にはいない（mine は前に送った時の物）。line は、のるのに要る線
 *   NKRank.pending(mine)           … 「確認中」（送った記録を、自動処理がまだ再生して確かめていない）なら true。順位を出す所には、この間「確認中」と書きそえる。確かめ終わるまで（ふつう1〜2分）は本人の画面にしか出ない順位で、合わなければ消えるため
 *                                    終わると、渡した mine の中身がその場で変わり（k＝1、r＝いまの順位。表からいなくなった時は off＝'gone'（合わずに消された）か 'out'（抜かれた））、onChange が呼ばれる
 *   submit の onsend: () => {}     … 線をこえていて、本当に送り始める時に呼ぶ（「送信中」を出すため）。false を返すと送らずにやめる（st: 'stop'）
 *   init の foot: (ゲームID, 表) => ({ a, b, btn, go }) … 表の画面の下に、自分の記録を1行出す（a＝左の文、b＝右の文、btn と go＝ボタンの文と押した時）。出さない時は null。表の goneA・goneT＝確認で合わずに消された自分の記録 { v, at }（歴代・今日）。foot のないゲームでは、部品がその1行を出す
 * 本人の端末には、受付係の返事を控えておく（確かめ終わるまでは控えを見せる。開き直しても自分の記録が消えて見えない）。公開の表に出るのは、確かめ終わった記録だけ
 * 置き場のファイルは、同じ名前だと、配る側（GitHub）で10分間、古いまま返る（?m= を付けても同じ）。そこで、自動処理が分ごとに名前を変えた写し（/rank/ゲームID/分の番号.json）を20分先の分まで置き、いまの分の物を読む。ほかの人の画面には、1〜3分でのる
 */
(function () {
  'use strict';
  if (window.NKRank) return;
  var SITE = 'nkworks-games.com', SITEKEY = '0x4AAAAAAG68loGZvmF8oTOY', TIMEOUT = 8000, TOKEN_MS = 25000; // TOKEN_MS＝人間確認を待つ長さ。3Dのゲームを動かしながらだと、8秒では間に合わないスマホがある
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
    ja: { title: 'ランキング', today: '今日', all: '歴代', you: 'あなた', name: '名前', change: '変える', ok: '決める', dice: 'おまかせ', close: '閉じる', empty: 'まだだれもいません。最初の1人になろう', fail: 'ランキングを読みこめませんでした', wait: '確認中', note: 'ほかの人の画面には、数分でのります', wnote: '確認中：記録を自動で確かめています。終わると、ほかの人の画面にものります（1〜3分）', gone: '{v}は確認が通らず、のっていません', next: 'のっている記録の名前も、数分で変わります', type: '文字で打つ', pick: '言葉から選ぶ', ph: 'ひらがな・カタカナ6文字まで', real: '本名は書かないでください', chk: '確かめています…', form: 'ひらがなかカタカナで、6文字までにしてください', ng: 'その言葉は、名前に使えません', many: '今日はもう変えられません。また明日どうぞ', stop: 'この端末では、名前を打てなくなっています', busy: 'いまは変えられません。少しあとで、もう一度どうぞ', rank: '{r}位' },
    en: { title: 'Ranking', today: 'Today', all: 'All-time', you: 'You', name: 'Name', change: 'Change', ok: 'Done', dice: 'Random', close: 'Close', empty: 'No one yet. Be the first!', fail: "Couldn't load the ranking", wait: 'checking', note: 'Shows up for everyone within a few minutes', wnote: 'Checking: verified automatically, then shown to everyone (1-3 min)', gone: "{v} didn't pass the check, so it isn't listed", next: 'Your ranked scores get this name within a few minutes', chk: 'Checking...', many: 'No more changes today. Try again tomorrow', busy: "Can't change it right now. Try again later", rank: '#{r}' },
    ko: { title: '랭킹', today: '오늘', all: '역대', you: '나', name: '이름', change: '바꾸기', ok: '결정', dice: '랜덤', close: '닫기', empty: '아직 아무도 없어요. 첫 번째가 되어 보세요', fail: '랭킹을 불러오지 못했어요', wait: '확인 중', note: '다른 사람 화면에는 몇 분 안에 올라가요', wnote: '확인 중: 기록을 자동으로 확인하고 있어요. 끝나면 다른 사람 화면에도 올라가요 (1~3분)', gone: '{v} 기록은 확인 결과와 맞지 않아서 올라가지 않았어요', next: '이미 오른 기록의 이름도 몇 분 안에 바뀌어요', chk: '확인하는 중…', many: '오늘은 더 바꿀 수 없어요. 내일 다시 해 주세요', busy: '지금은 바꿀 수 없어요. 잠시 후 다시 해 주세요', rank: '{r}위' },
    zh: { title: '排行榜', today: '今天', all: '历代', you: '你', name: '名字', change: '更改', ok: '确定', dice: '随机', close: '关闭', empty: '还没有人上榜。来当第一个吧', fail: '排行榜读取失败', wait: '确认中', note: '几分钟内其他人也能看到', wnote: '确认中：正在自动核对记录。完成后，其他人也能看到（1～3分钟）', gone: '{v}没有通过核对，所以没有上榜', next: '已上榜的记录，名字也会在几分钟内更新', chk: '确认中……', many: '今天不能再改了，明天再来吧', busy: '现在改不了，请稍后再试', rank: '第{r}名' },
  };
  var NA = A.ja.length, NB = B.ja.length;
  var cfg = null, cache = {}, cacheAt = {}, tab = 'today', root = null, tsP = null, wid = null;
  var lang = function () { var l = (document.documentElement.lang || 'ja').toLowerCase(); return l.indexOf('zh') === 0 ? 'zh' : TX[l.slice(0, 2)] ? l.slice(0, 2) : 'en'; };
  var t = function (k, v) { var s = TX[lang()][k]; return v ? s.replace(/\{(\w+)\}/g, function (m, x) { return x in v ? v[x] : m; }) : s; };
  var ls = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できなくても遊べる */ } };
  function nameOf(n) { if (n && n.s) return n.s; var l = lang(), a = A[l][n[0]] || A.ja[0], b = B[l][n[1]] || B.ja[0]; return l === 'ja' || l === 'zh' ? a + b : a + ' ' + b; }
  function myName() { var n = null; try { n = JSON.parse(ls('nkw_rank_name')); } catch (e) { n = null; } if (!n || n.length !== 2 || !(n[0] >= 0 && n[0] < NA && n[1] >= 0 && n[1] < NB)) { n = [Math.floor(Math.random() * NA), Math.floor(Math.random() * NB)]; lsSet('nkw_rank_name', JSON.stringify(n)); } return n; }
  // 打った名前（s が空なら、えらんだ言葉の名前）。at＝決めた時刻。置き場のファイルに反映されるまでの間、自分の行だけ先に新しい名前で見せる
  function nick() { try { var o = JSON.parse(ls('nkw_rank_nick')); if (o && typeof o.s === 'string') return { s: o.s.slice(0, 6), at: +o.at || 0 }; } catch (e) { /* まだない */ } return { s: '', at: 0 }; }
  function nickSet(s, at) { lsSet('nkw_rank_nick', JSON.stringify({ s: s, at: at })); }
  function shown() { return nick().s || nameOf(myName()); }
  function tag(list) { (list || []).forEach(function (e) { if (e && e.s && e.n) e.n.s = e.s; }); return list; } // 打った名前を n につけておく（nameOf(n) だけで、どのゲームでも正しい名前が出る）
  function ranked() { try { for (var i = 0; i < localStorage.length; i++) if (localStorage.key(i).indexOf('nkw_rank_own:') === 0) return true; } catch (e) { /* 読めない時は、のっていない事にする */ } return false; }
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
  var skew = null; // 配る側の時計とのずれ（ミリ秒）。返事についてくる時刻から出す（時計の進んだスマホが、まだ来ていない分のファイルを先に開いて、古いまま覚えさせるのを防ぐ）
  function get(url, fresh) { return withTimeout(fetch(url, fresh ? { cache: 'no-store' } : undefined).then(function (r) { var d = Date.parse(r.headers.get('date') || ''); if (fresh && d) skew = d - Date.now(); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }), TIMEOUT); }
  function file(g) { // 公開ファイル：はじめの1回は、いつもの名前の物で時計を合わせる。それが古ければ、いまの分の写しを読む。写しがなければ、いつもの名前の物を使う（20分以上だれの記録も変わっていない時は、写しがない）
    var plain = function () { return get('/rank/' + g + '.json?m=' + Math.floor(Date.now() / 60000), skew === null); }, slot = function () { return get('/rank/' + g + '/' + Math.floor((Date.now() + skew) / 60000) + '.json'); };
    if (skew !== null) return slot().catch(plain);
    return plain().then(function (f) { return skew === null || Date.now() + skew - f.updated < 90000 ? f : slot().then(function (n) { return n.updated > f.updated ? n : f; }, function () { return f; }); });
  }
  function board(g, force) {
    if (!api.enabled) return Promise.resolve(null);
    g = g || cfg.game;
    if (!force && cache[g] && Date.now() - cacheAt[g] < 30000) return Promise.resolve(cache[g]);
    return Promise.all([file(g), myHash()]).then(function (w) {
      var f = w[0], o = own(g), at = function (l) { for (var i = 0; i < l.length; i++) if (l[i].me || l[i].h === w[1]) return { r: l[i].r, v: l[i].v, k: 1 }; return null; }; // at＝その表での、自分の順位
      var b = { day: f.day, line: f.line, updated: f.updated, today: f.today || [], all: f.all || [], yday: f.yday || null, mineT: null, mineA: null, goneT: null, goneA: null };
      if (f.day < jstDay()) { b.day = jstDay(); b.today = []; var fl = cfg.tabs.filter(function (x) { return x.game === g; })[0].first; b.line = fl !== undefined ? fl : cfg.order === 'low' ? Infinity : -Infinity; b.yday = null; } // 0時をすぎて、ファイルがまだ昨日の分の時：今日は空から。線は、始まりの線（tabs の first）。なければ受付係が決める
      // 送った記録が確認中か：公開の表（確かめ済みの物だけ）に、もうのっていれば済んでいる。のっていなければ、自動処理が表を読み始めた時刻（updated）より後に送った物が、まだ確かめ前。chk が 0 のファイルは、そのゲームだけ確かめきれなかった回の物
      var wait = !o ? [] : [[o.day === b.day ? o.today.mine : null, b.today, 'goneT'], [o.all.mine, b.all, 'goneA']].filter(function (q) { return q[0] && !q[0].k; }), left = wait.filter(function (q) { var x = at(q[1]); return !x || better(q[0].v, x.v); });
      if (o && (left.length ? o.at + 500 > (f.chk === 0 ? f.updated - 36e5 : f.updated) : !wait.length && o.at > f.updated)) { if (o.day === b.day) b.today = o.today.list; b.all = o.all.list; b.mineT = o.day === b.day ? o.today.mine : null; b.mineA = o.all.mine; }
      else left.forEach(function (q) { if (q[1].length < 100 || better(q[0].v, q[1][99].v)) b[q[2]] = { v: q[0].v, at: o.at }; }); // 確かめ終わったのに、のっているはずの所にいない＝合わなかったので、消された
      b.nowT = b.mineT || at(b.today); b.nowA = b.mineA || at(b.all);
      tag(b.today); tag(b.all); if (b.yday) tag([b.yday]); cache[g] = b; cacheAt[g] = Date.now(); return b;
    }).catch(function () { return null; });
  }
  function better(a, b) { return cfg.order === 'low' ? a < b : a > b; }

  // ===== [SEC:CHECK] =====  確認中の記録があって、ゲームの画面か表に出している間だけ、1分に1回、公開の表を読み直す。終わったら、ゲームに渡した順位の中身を書きかえて知らせる
  var given = {}, eye = {}; // given＝ゲームに渡した順位 [mine, 今日の方の表か]、eye＝読み直しの予約が入っているゲーム
  function pending(m) { return !!m && m.k === 0 && !m.off; }
  function give(g, m, T) { if (!m) return null; m = { r: m.r, v: m.v, k: m.k }; if (pending(m)) { (given[g] = given[g] || []).push([m, T]); watch(g); } return m; }
  function watch(g) {
    if (eye[g]) return; eye[g] = 1; var n = 0;
    var book = function () { var ms = 60000 - (Date.now() + (skew || 0)) % 60000 + 3000 + Math.random() * 4000; if (n++ ? n > 10 : ms < 48000) ms += n > 10 ? 24e4 : 6e4; setTimeout(go, ms); }; // 公開の表は分ごとに名前が変わるので、分の変わり目の少し後に読む。自動処理が始まって終わるまで50秒ほどかかるので、近すぎる変わり目は1つ飛ばす。10回だめなら5分おきに
    var go = function () {
      if (document.hidden) { setTimeout(go, 9000); return; }
      board(g, true).then(function (b) {
        var did = false; if (b) given[g] = (given[g] || []).filter(function (q) { var m = q[0], now = q[1] ? b.nowT : b.nowA; if (pending(q[1] ? b.mineT : b.mineA)) return true; did = true; m.k = 1; if (now) m.r = now.r; else m.off = (q[1] ? b.goneT : b.goneA) ? 'gone' : 'out'; return false; });
        if (did && api.onChange) api.onChange(); var on = !b || pending(b.mineT) || pending(b.mineA); if (!on) redraw(true);
        if (on && n < 18) book(); else eye[g] = 0;
      });
    };
    book();
  }

  // ===== [SEC:SEND] =====  線をこえた時だけ、人間確認の券をつけて受付係へ送る
  function loadTs() {
    if (!tsP) tsP = new Promise(function (res, rej) { window.__nkrTsLoad = function () { res(window.turnstile); }; var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__nkrTsLoad'; s.async = true; s.onerror = function () { tsP = null; rej(new Error('ts load')); }; document.head.appendChild(s); });
    return tsP;
  }
  function turns() { var q = null; return function (fn) { var p = q ? q.then(fn, fn) : fn(), end = function () { if (q === p) q = null; }; q = p; p.then(end, end); return p; }; } // 1つずつ順番に行う列
  var oneTk = turns(), oneJob = turns(); // 券は1つずつ取る（途中で次を始めると、前の分がこわれる）。記録の送信と名前の変更も1つずつ（同時に届くと、新しい名前が記録に付かないことがある）
  function token(ms) { return oneTk(function () { return token1(ms); }); }
  function token1(ms) {
    var off = false;
    return withTimeout(loadTs().then(function (ts) {
      return new Promise(function (res) {
        if (off) return; // 待つのをやめた後なら、始めない
        var box = document.getElementById('nkr-ts');
        if (!box) { box = document.createElement('div'); box.id = 'nkr-ts'; box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;left:-9999px;bottom:0;width:300px;height:70px;overflow:hidden'; document.body.appendChild(box); }
        tsDrop();
        wid = ts.render(box, { sitekey: SITEKEY, action: 'rank', callback: res, 'error-callback': function () { return true; }, retry: 'auto', 'retry-interval': 3000, 'refresh-expired': 'never' }); // うまくいかない時は、部品が自分でやり直す（待つ長さは ms まで）。5分たっても取り直さない（1回使ったら、いらない）
      });
    }), ms || TOKEN_MS).catch(function (e) { off = true; tsDrop(); throw e; }); // 片付けないと、失敗を何千回もくり返し続ける
  }
  function tsDrop() { if (wid === null) return; try { window.turnstile.remove(wid); } catch (e) { /* もうなくてもよい */ } wid = null; }
  function ticket() { // 整理券：人間確認の券を先に取り、その券から乱数の種を作る
    if (!api.enabled) return Promise.resolve(null);
    return token(15000).then(function (tk) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode('nkw-seed:' + tk)).then(function (h) { return { t: tk, seed: new DataView(h).getUint32(0), at: Date.now() }; }); }).catch(function () { return null; });
  }
  function rename(n, s) { // 名前を受付係に伝える。{ ok, why }
    return oneJob(function () { return token(15000).then(function (tk) { return withTimeout(fetch('/api/rank/name', { method: 'POST', headers: { 'content-type': 'application/json', 'x-nk-rank': '1' }, body: JSON.stringify({ d: device(), n: n, s: s, t: tk }) }), TIMEOUT); }).then(function (r) { return r.json(); }); }).catch(function () { return { ok: false, why: 'busy' }; });
  }
  function submit(rec) {
    return api.enabled ? oneJob(function () { return submit1(rec); }) : Promise.resolve({ st: 'off' });
  }
  function submit1(rec) {
    var g = rec.game || cfg.game, L = listOf(g);
    return board(g, true).then(function (b) {
      if (!b) return { st: 'nofile' }; // 置き場が返事をしない時は、ランキングだけかくす
      if (rec.day && rec.day !== b.day) return { st: 'day' }; // お題の日が変わっている
      var o = own(g), om = o && (L === 'all' ? !b.goneA && o.all.mine : o.day === b.day && !b.goneT ? o.today.mine : null); var nw = L === 'all' ? b.nowA : b.nowT; if (om && !better(rec.v, om.v)) return { st: 'same', mine: give(g, nw || om, L !== 'all'), out: !nw, line: b.line }; // 自分の記録より低い：送らずに、自分の順位を見せる（線より先に見る。午前は線が高めなので）。前に送った時の順位は、抜かれると古くなるので、いまの表から出す
      var sl = lineSaw(g), ln = sl !== null && better(sl, b.line) ? sl : b.line; if (better(ln, rec.v)) return { st: 'below', line: ln };
      if (rec.onsend && rec.onsend() === false) return { st: 'stop' };
      return (rec.tk ? Promise.resolve(rec.tk) : token()).then(function (tk) {
        return withTimeout(fetch('/api/rank/submit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-nk-rank': '1' }, body: JSON.stringify({ g: g, v: rec.v, c: rec.c, n: myName(), d: device(), t: tk, day: rec.day || undefined }) }), TIMEOUT);
      }).then(function (r) {
        if (r.status === 503) return { st: 'busy' };
        var srv = Date.parse(r.headers.get('date') || ''); // 受付係の時計（スマホの時計がずれていても、ファイルとの新しさを正しくくらべるため）
        return r.json().then(function (j) {
          lineSet(g, j.line);
          if (j.ok) { var me = j.today.list.concat(j.all.list).filter(function (e) { return e.me; })[0]; if (me && (me.s || '') !== nick().s) nickSet(me.s || '', 0); lsSet(ownKey(g), JSON.stringify({ at: srv ? srv + 1000 : Date.now(), day: j.day, today: j.today, all: j.all })); cache[g] = null; if (api.onChange) api.onChange(); return { st: 'sent', mine: give(g, (L === 'all' ? j.all : j.today).mine, L !== 'all'), mineAll: give(g, j.all.mine, false) }; }
          return { st: j.why === 'line' ? 'below' : j.why === 'day' ? 'day' : 'fail', line: j.line };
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
    '#nkr .r.me{background:rgba(240,189,116,.18);border-radius:8px}#nkr .r.top1 i{color:#f0bd74;font-weight:700}#nkr .e{padding:28px 8px;text-align:center;opacity:.8}#nkr .r .yo{flex:none;font-size:11px;padding:1px 7px;border-radius:9px;background:#f0bd74;color:#2a1a05}#nkr .r .yo.w{white-space:pre;text-align:center;line-height:1.3;padding:2px 6px}@media (max-width:350px){#nkr .r .yo.w{font-size:10px;padding:2px 4px}}' +
    '#nkr .f{padding:8px 14px 12px;border-top:1px solid rgba(223,243,251,.15);font-size:13px}#nkr .f .nm{display:flex;align-items:center;gap:8px}#nkr .f .nm span{flex:1}#nkr .f .ch{padding:5px 12px;border-radius:14px;border:1px solid rgba(223,243,251,.35)}#nkr .f .nt{opacity:.65;font-size:11px;margin-top:4px}' +
    '#nkr .f .st{display:flex;align-items:center;gap:4px 10px;flex-wrap:wrap;margin:0 0 9px;padding:7px 10px;border-radius:9px;background:rgba(240,189,116,.18);line-height:1.35}#nkr .f .st span{flex:1 1 auto}#nkr .f .st b{font-variant-numeric:tabular-nums}#nkr .f .st button{padding:5px 12px;border-radius:14px;background:#f0bd74;color:#2a1a05;font-weight:700}@media (max-height:430px){#nkr .p.my .l{min-height:64px}}' +
    '#nkr .ed{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}#nkr .ed select{flex:1 1 40%;min-width:0;font:inherit;padding:6px;border-radius:8px;background:#0a161d;color:#eaf6fb;border:1px solid rgba(223,243,251,.3)}#nkr .ed button{padding:6px 12px;border-radius:14px;border:1px solid rgba(223,243,251,.35)}#nkr .ed .go{background:#f0bd74;color:#2a1a05;border-color:#f0bd74;font-weight:700}#nkr .ed .nt{flex:1 1 100%}' +
    '#nkr .ed input{flex:1 1 55%;min-width:0;box-sizing:border-box;font:inherit;font-size:16px;line-height:1.3;padding:6px 8px;border-radius:8px;background:#0a161d;color:#eaf6fb;border:1px solid rgba(223,243,251,.3);-webkit-appearance:none;appearance:none;-webkit-user-select:text;user-select:text;outline-offset:1px}#nkr .ed input::placeholder{color:inherit;opacity:.5;font-size:13px}#nkr .ed .er{color:#ffb3a0;opacity:1;font-size:12px}#nkr .ed .er:empty{display:none}#nkr .p.w .l{min-height:0}#nkr .ed [disabled]{opacity:.5}';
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
  function you(m) { var p = pending(m); return el('b', p ? 'yo w' : 'yo', t('you') + (p ? '\n' + t('wait') : '')); } // 自分の行の印。確認中は2段にする
  function render(b, h, keep) { // keep＝いま見ている所から動かさずに、書き直す
    var r = ensure(), was = keep && r.querySelector('.l') ? r.querySelector('.l').scrollTop : null; r.innerHTML = ''; var p = el('div', 'p'); r.appendChild(p);
    var hd = el('div', 'h'); hd.appendChild(el('b', '', t('title'))); var x = el('button', 'x', '×'); x.setAttribute('aria-label', t('close')); x.onclick = close; hd.appendChild(x); p.appendChild(hd);
    var tb = el('div', 'tb'); cfg.tabs.forEach(function (x) { var bt = el('button', x.k === tab ? 'on' : '', x.name ? x.name[lang()] || x.name.en : t(x.k)); bt.onclick = function () { tab = x.k; load(); }; tb.appendChild(bt); }); p.appendChild(tb);
    var l = el('div', 'l'), T = tabOf(tab).list === 'today', mine = b && (T ? b.mineT : b.mineA), lost = b && (T ? b.goneT : b.goneA); p.appendChild(l);
    if (!b) l.appendChild(el('div', 'e', t('fail')));
    else {
      var at = nick().at, early = at && (b.updated || 0) < at + 120000, list = T ? b.today : b.all, seen = false;
      if (!list.length) l.appendChild(el('div', 'e', b.wait ? '…' : t('empty')));
      list.forEach(function (e) {
        var me = e.me || e.h === h; if (me) { seen = true; if (!early && b.updated && (e.s || '') !== nick().s) nickSet(e.s || '', 0); } // 受付係の方で名前が消されていたら、こちらも合わせる
        var row = el('div', 'r' + (me ? ' me' : '') + (e.r === 1 ? ' top1' : '')); row.appendChild(el('i', '', t('rank', e))); row.appendChild(el('span', '', me && early ? shown() : nameOf(e.n))); if (me) row.appendChild(you(mine)); row.appendChild(el('em', '', cfg.fmt(e.v))); l.appendChild(row);
      });
      if (!seen && mine) { var row = el('div', 'r me'); row.appendChild(el('i', '', t('rank', mine))); row.appendChild(el('span', '', shown())); row.appendChild(you(mine)); row.appendChild(el('em', '', cfg.fmt(mine.v))); l.appendChild(row); }
    }
    var f = el('div', 'f'), nmr = el('div', 'nm'), my = !b || b.wait ? null : cfg.foot ? cfg.foot(tabOf(tab).game, b) : lost && Date.now() - lost.at < 864e5 ? { a: t('gone', { v: String(cfg.fmt(lost.v)).replace(/\n/g, ' ') }) } : null; if (my) { var sr = el('div', 'st'); sr.appendChild(el('span', '', my.a)); if (my.b) sr.appendChild(el('b', '', my.b)); if (my.btn) { var sb = el('button', '', my.btn); sb.onclick = my.go; sr.appendChild(sb); } f.appendChild(sr); p.classList.add('my'); }
    nmr.appendChild(el('span', '', t('name') + '：' + shown())); var ch = el('button', 'ch', t('change')); nmr.appendChild(ch); f.appendChild(nmr);
    ch.onclick = function () { if (!f.querySelector('.ed')) edit(f, b, h, lang() === 'ja' && !!TX.ja.type); };
    var nt = tabOf(tab).note; if (nt) f.appendChild(el('div', 'nt', nt[lang()] || nt.en));
    f.appendChild(el('div', 'nt', t(pending(mine) ? 'wnote' : 'note'))); if (pending(mine)) p.classList.add('my'); p.appendChild(f);
    var mr = cfg.seek && l.querySelector('.me'); if (was !== null) l.scrollTop = was; else if (mr) l.scrollTop = mr.getBoundingClientRect().top - l.getBoundingClientRect().top - l.clientHeight / 2 + 20; // seek: true のゲームは、自分の行が見える所から始める
  }
  // 名前を変える所。type＝文字で打つ形（日本語の画面だけ）、ほかは言葉を2つ選ぶ形
  function edit(f, b, h, type) {
    var old = f.querySelector('.ed'); if (old) old.remove(); var ed = el('div', 'ed'), er = el('div', 'nt er'), go = el('button', 'go', t('ok')), l2 = lang(), inp, s1, s2; f.insertBefore(ed, f.querySelector('.nm').nextSibling); f.parentNode.classList.add('w');
    var send = function (n, s) { // 受付係に伝えて、よければ変える
      go.disabled = true; er.textContent = t('chk'); rename(n, s).then(function (r) { if (r.ok) { lsSet('nkw_rank_name', JSON.stringify(n)); nickSet(s ? r.s : '', Date.now()); if (!root.hidden) render(cache[tabOf(tab).game] || b, h); if (api.onChange) api.onChange(); return; } go.disabled = false; er.textContent = t(r.why) || t('busy'); });
    };
    if (type) {
      inp = el('input'); inp.type = 'text'; inp.name = 'nkr-nick'; inp.value = nick().s; inp.placeholder = t('ph'); inp.lang = 'ja'; ['autocomplete', 'autocorrect', 'autocapitalize'].forEach(function (k) { inp.setAttribute(k, 'off'); }); inp.setAttribute('spellcheck', 'false'); inp.setAttribute('enterkeyhint', 'done'); inp.setAttribute('aria-label', t('name'));
      var q = el('select'); ed.appendChild(q); var c = getComputedStyle(q); inp.style.borderRadius = c.borderTopLeftRadius; inp.style.border = c.borderTopWidth + ' ' + c.borderTopStyle + ' ' + c.borderTopColor; inp.style.background = c.backgroundColor; inp.style.color = c.color; q.remove(); // 見た目は、そのゲームの「選ぶ所」に合わせる
      go.onclick = function () { var v = inp.value.normalize('NFKC').replace(/\s+/g, ''); inp.value = v; if (v.length > 6 || !/^[ぁ-ゔァ-ヴー]+$/.test(v) || !/[ぁ-ゔァ-ヴ]/.test(v)) { er.textContent = t('form'); return; } inp.blur(); send(myName(), v); };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !go.disabled) { e.preventDefault(); go.click(); } });
      var sy = window.scrollY; inp.addEventListener('blur', function () { setTimeout(function () { if (!/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) window.scrollTo(0, sy); }, 60); }); // キーボードが閉じた後、画面がずれたままになるのを直す
      ed.appendChild(er); ed.appendChild(inp); ed.appendChild(go); ed.appendChild(el('div', 'nt', t('real')));
    } else {
      s1 = el('select'); s2 = el('select'); var n0 = myName(); A[l2].forEach(function (w, i) { s1.add(new Option(w, i)); }); B[l2].forEach(function (w, i) { s2.add(new Option(w, i)); }); s1.value = n0[0]; s2.value = n0[1];
      var dice = el('button', '', '🎲 ' + t('dice')); dice.onclick = function () { s1.value = Math.floor(Math.random() * NA); s2.value = Math.floor(Math.random() * NB); };
      go.onclick = function () { var n = [+s1.value, +s2.value]; if (nick().s || ranked()) { send(n, ''); return; } lsSet('nkw_rank_name', JSON.stringify(n)); render(b, h); }; // まだ1つものっていない人は、覚えておくだけ（受付係は呼ばない）
      ed.appendChild(s1); ed.appendChild(s2); ed.appendChild(dice); ed.appendChild(go); ed.appendChild(er); ed.appendChild(el('div', 'nt', t('next')));
    }
    if (l2 === 'ja') { var sw = el('button', 'sw', t(type ? 'pick' : 'type')); sw.onclick = function () { edit(f, b, h, !type); }; ed.appendChild(sw); }
    if (inp) inp.focus();
  }
  function load(keep) { // いまのタブの表を読んで出す（読んでいる間は、控えがあればそれを出す）
    var k = tab, g = tabOf(k).game, c = cache[g]; if (keep !== true) render(c || { today: [], all: [], wait: 1 }, null);
    Promise.all([board(g), myHash()]).then(function (v) { if (v[0] && (pending(v[0].mineT) || pending(v[0].mineA))) watch(g); if (!root.hidden && tab === k && !(keep === true && root.querySelector('.ed'))) render(v[0], v[1], keep === true); });
  }
  function open(k) { if (!api.enabled) return; tab = tabOf(k || tab).k; ensure().hidden = false; load(); }
  function redraw(keep) { if (root && !root.hidden && !root.querySelector('.ed')) load(keep); } // 開いている間に、送り直しや確認が終わった時など（名前を変えている間は、じゃまをしない）。keep＝見ている所は動かさない

  var api = {
    enabled: false, onChange: null,
    init: function (c) {
      cfg = { seek: !!c.seek, foot: c.foot || null, game: c.game, order: c.order || 'high', fmt: c.fmt || function (v) { return String(v); } };
      cfg.tabs = c.tabs || [{ k: 'today', game: c.game, list: 'today' }, { k: 'all', game: c.game, list: 'all' }];
      var top = true; try { top = window.top === window.self; } catch (e) { top = false; }
      api.enabled = location.hostname === SITE && top && !c.portal && !!window.fetch && !!(window.crypto && crypto.subtle);
      return api.enabled;
    },
    board: board, submit: submit, pending: pending, ticket: ticket, open: open, redraw: redraw, close: close, name: shown, nameOf: nameOf,
  };
  window.NKRank = api;
})();
