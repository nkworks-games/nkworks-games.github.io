# nkworks-games.github.io
N.K. Works site root (app-ads.txt)

## 人数の計測（Cloudflare Web Analytics）
新しいページ（ゲーム・説明ページなど）を作ったら、`</body>` の直前に次の1行を入れる。入れないページは人数が数えられない（nkworks-games.com は DNS only なので、Cloudflare が自動では入れてくれない）。

```html
<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "747b6a03970a41c9aae7804501eb411a"}'></script><!-- End Cloudflare Web Analytics -->
```

## サイトに来た回数を見るページ（/now/。自分だけが見る）
`now/index.html` が画面、`.github/now-worker/index.js` が数字を読む係（Cloudflare Workers の `nkw-now`、入口は `/api/now/*`）。上の計測の数字を、開いている間だけ30秒ごとに読む。数えるのは Cloudflare なので、サイトに何人来ても `nkw-now` の使用回数は増えない（1人来るたびに Workers を呼ぶ形にすると、1日10万回の無料枠を超えて、同じ枠のランキングも止まる）。
- 秘密は2つとも Cloudflare の設定（Workers & Pages → nkw-now → Settings → Variables and Secrets）にだけ入れる。`CF_TOKEN`＝数字を見るだけの鍵（Account Analytics の Read）、`VIEW_KEY`＝ページを開く合言葉（8文字以上）。ここには書かない
- `VIEW_KEY` を変えると、前に開いた端末は全部、合言葉の入れ直しになる
- `/now/` には、人数の計測の1行と広告を入れない（自分が見た分を数えないため）。ゲームの名前は `/games/` から読むので、新作を足しても直さなくていい
- `nkw-now` を直した時は、main に push しても反映されない。Cloudflare に置き直す

## 友達とのオンライン対戦（受付係 `nkw-match`）
`.github/match-worker/index.js` が受付係（Cloudflare Workers の `nkw-match`。入口は `/api/match/*`）。部屋1つにつき部屋係（Durable Object の `Room`）が1つ動き、置いた石を確かめて相手に送る。今は巨大リバーシだけが使う（ゲーム側は `kyodai-reversi/index.html` の `[SEC:NET]`）。
- **お金がかからない決まり**：Workers は無料プランのまま使う（上限をこえると止まるだけで、請求されない）。部屋係は SQLite 型（`new_sqlite_classes`）だけ。1手ごとに表（storage）へ書かない（無料で書けるのは1日10万行）
- 受付係の1日10万回の枠は、ランキング（`nkw-rank`）と同じ。対戦で使うのは、つなぐ時だけ（1人1回。つなぎ直すと1回ふえる）
- 置ける場所の決まりは、ゲームの `[SEC:RULES]` と受付係の `[SEC:RULES]` の2か所にある。変える時は両方を同じに直す
- `nkw-match` を直した時は、main に push しても反映されない。Cloudflare に置き直す（置き直すと、つながっている人は一度切れるが、自動でつなぎ直して続きから遊べる）

## 新しいゲームを足す時（ジャンル分け）
トップ（`index.html`）とゲーム一覧（`games/index.html`）は、ジャンルごとに分かれている。新作のカードは、合うジャンルの `<ul>` の先頭に足し、そのジャンルの「○本」と「全○本」を直す（両方のページ）。
ジャンル（この順にならべる）：アクション・スポーツ／日常のあるある／食べもの／日本・地図・大きさ／描いて遊ぶ／当てます・診断

**当てます・診断は、いつも最後に置く**（2026-12-29 から。サイトを開いてすぐの所には、ゲームらしい作品を出す）。トップの「まずはこの5本」にも、当てます系は入れない。

紹介ページ（`games/〇〇/index.html`）の `</body>` の直前には、トップと同じ「画面の下にいつも出るバナー」の2行（`<div class="nk-ad" data-nk-ad="sticky"></div>` と `<script src="/assets/nk-ads.js" defer></script>`）を入れる。

## 英語・韓国語・中国語のページ（/en/ /ko/ /zh/ /tw/）
トップとゲーム一覧には、英語・韓国語・中国語（簡体字＝zh、繁体字＝tw）の版がある。`en/` `ko/` `zh/` `tw/` の中の HTML は **手で直さない**（下のスクリプトが日本語のページから作り直す）。

- 作り直す：`python3 .github/scripts/build_i18n.py`（`--check` を付けると、翻訳の抜けがある時に知らせる）
- 新しいゲームを足す時：日本語のトップと `games/index.html` にカードを足したあと、`.github/scripts/i18n.json` の `games` に英語・韓国語・簡体字・繁体字の「名前」と「一言説明」を足して、作り直す。ゲームの中で決めた各言語のタイトルと同じ名前にする
- どの言語で遊べるかは、各ゲームの `CONFIG` の `LANGS: ['ja', 'en', 'ko', 'zh']` から自動で読む。古いゲームに言語を足した時も、作り直すだけで「その言語で遊べるゲーム」に入る。繁体字（tw）がないゲームは、繁体字のページでは簡体字（zh）で開く
- main に push すると、GitHub Actions（`i18n-pages`）も同じスクリプトで作り直す（作り直しを忘れた時の予備。翻訳がないゲームは日本語の名前のまま並ぶ）
- 言語の切り替え（ヘッダーの `.langs`）と「한국어로 보기」のような帯は `/assets/lang.js`。選んだ言語は `localStorage` の `nkw_lang`（ゲームの言語切り替えと共通）に覚える
- 日本語のトップと一覧を開いた人は、スマホ・ブラウザの言語に合わせて自動でその言語の版へ移る（`<head>` の1行の `<script>`。日本語の人と検索ロボットは移さない）。この `<script>` と `hreflang` の6行は消さない。海外からのアクセスは韓国、台湾・香港が多い（2026-12 時点）

## たけちかの今日の一本（毎日0時に変わるゲームと目標・スタンプ帳）
中身は `/assets/nk-daily.js` だけ。ゲームの順番・目標の数字・称号は、ファイルの上の `LIST` と `TITLES` を直す。ゲームを足す手順も、同じファイルの先頭に書いてある。
確認する時は、URL に `?nkday=20261220` のように付けると、その日として動く（本物のスタンプとは別に記録する）。

## 結果画面の「次に遊ぶ」（2027-01-02 から。遊んでいる場面の縦長の絵が横に並ぶ棚）
中身は `/assets/nk-next.js` だけ。大きさ・本数・いつも小さい棚にするゲームは、ファイルの上の `CONFIG` を直す。出し方の決まりも、同じファイルの先頭に書いてある。
- **新しいゲームを足す時、ここの作業はいらない**。トップの一覧にカードを足して `games/〇〇/play.jpg`（遊んでいる場面。540×960）を置けば、main に push した時に GitHub Actions（`i18n-pages`）が `python3 .github/scripts/build_next.py` を動かして、表（`assets/nk-next.json`）と絵（`assets/next/〇〇.webp`）を作る
- 絵を別の場面にしたい時は、`build_next.py` の `PIC` に書いて `python3 .github/scripts/build_next.py --all`（文字ばかりの画面は、小さくすると読めないので、絵のある場面にする）
- **新作の結果画面は、はじめから棚の場所をあけて作る**：「もう1回」・シェアのボタンのすぐ下に `<div data-nk-next></div>` を置く。高さ172pxくらい（低くても112px）あくように、結果の文字とボタンを上にまとめる。置けない時は何もしなくてよい（空きを測って、棚か小さい棚を自動で選ぶ）
- 結果画面が見つからないゲーム（`data-nk-ad="result"` も `nk-ad-gate.js` もない）は、`</body>` の前に `<script src="/assets/nk-next.js" data-result="#結果画面のid" defer></script>` を足す
- 棚は上下に動かさない（出てくる動きは横だけ）。下の広告に一瞬でも重なると、`nk-ad-guard.js` が広告を取りのぞくため
- 確認する時は、URL に `?nknext&nkadtest` を付けると、手元でも棚と仮の広告が出る

## 作者のXのフォローボタン
`/assets/nk-next.js` が結果画面に出す（「次に遊ぶ」と同じファイル）。Xのアカウント名を変えた時は、このファイルの `CONFIG.FOLLOW` と、ゲームごとに書いてある `vyaPudzd1E54661`（`grep -rl vyaPudzd1E54661 .`）を全部直す。

## また来た人を数える
`/assets/nk-visit.js` が、前と別の日に開いた時だけ `/count/again/`（8日以上あいたら `/count/again-long/`）を見えない枠で開く。Cloudflare の Page views で、Path を `/count/` にして見る。`/count/` の中は消さない。

## あなたの名字、当てます。の当たり具合（本物の人で何％当たったか）
日本版だけ、`myouji/index.html` の `[SEC:JP-COUNT]` が、1台の端末につき1回、結果に合う空のページ `/count/myouji-〇〇/` を見えない枠で開く（2026-12-27 から。名字・答えは送らない）。Cloudflare の Page views で、Path を `/count/myouji` にして見る。
- `1-hit`＝1回目で当たり、`1-miss`＝1回目は外れ、`2-hit`・`3-hit`＝2・3回目で当たり、`end-yomi`・`end-kanji`・`end-miss`＝最後まで読みだけ・漢字だけ・両方外れ
- 1回目で当たる割合＝`1-hit` ÷（`1-hit` ＋ `1-miss`）。3回目までに当たる割合＝（`1-hit` ＋ `2-hit` ＋ `3-hit`）÷（`1-hit` ＋ `1-miss`）
- `1-miss` の人は、最後にもう1つ数える。`2-hit` 〜 `end-miss` の合計が `1-miss` より少ない分は、途中でやめた人
- 当て方を変えた時は、変えた日の前と後で比べる
- 本番のページで動きを確かめる時は、`__TEST__.reset()` から始める（自動チェックの分は数えない）
- 記録：2026-12-27 0:54〜3:10 の版は、7,257人で 1回目 62.7%、3回目まで 77.1%（途中でやめた人も外れに入れた割合）。2026-12-27 3:15 ごろから、「口の形」「しりとり」の質問を足し、まちがいの見こみ（`JP_ENGINE` の `MISS_〇〇`）を本物の人に合わせて決め直した版

## この氷、どこで切る？の「今日の氷」（毎日0時に形が変わる）
`kono-kori/index.html` の `[SEC:DAYS]` に、366日分の形が1日1つずつ並んでいる。1つ目の日は `DAY0`、最後まで行ったら最初に戻る。
- **並びを変えない・消さない・数を変えない**（変えると、その日のランキングの確かめが合わなくなり、記録が消える）。形を入れかえる時は、まだ来ていない日だけにする
- 正解の％は氷ごと（見つけてある切り方の1.5下）。達人まで本当に届くことを、ゲームと同じ物理で確かめてある
- 物理（`[SEC:DETMATH]`・`[SEC:CONFIG]`・`[SEC:DAYS]`・`[SEC:PHYS]`）は、ランキングの確かめ役（`nkworks-games/rank` の `games/kono-kori.mjs`・`kono-kori-day.mjs`）が本番のページから直接読んで使う。区切りの名前と順番を変えない
- ランキングは2つ：今日の氷＝`kono-kori-day`（今日だけ）、定番＝`kono-kori`（歴代だけ）

## 勇者が、家に入ってきました。のランキング（置く前に必ず確かめる）
`yuusha-ie/index.html` を直した時は、置く前に `nkworks-games/rank` で `node scripts/check-yuusha.mjs 場所/index.html` を動かす。ランキングの確かめ役（`games/yuusha-ie.mjs`）が、公開中のページをそのまま読んで遊び直しているため。
- 「全部OK」なら、そのまま置ける（文・見た目・音・ボタンだけの直しは、OKのままになる）
- 「ちがう」が出たら、遊びの中身（`CONFIG`・`SCRIPT`・当たり判定・乱数を使う順番）が変わっている。前の記録とくらべられないので、`CONFIG.RANK.VER` を1つ増やし、見本を `--save` で作り直す

## 障子ぶち抜き のランキング・挑戦状・動画（置く前に必ず確かめる）
`shoji-buchinuki/index.html` を直した時は、置く前に `nkworks-games/rank` で `node scripts/check-shoji.mjs 場所/index.html` を動かす。ランキングの確かめ役（`games/shoji-buchinuki.mjs`・`shoji-buchinuki-day.mjs`）が、公開中のページの `CONFIG`〜`LOG` の区切り（`CONFIG`・`DETMATH`・`SHOJI_CORE`・`RUN`・`LOG`）をそのまま読んで、送られた指の動きで走り直しているため。
- 「全部OK」なら、そのまま置ける（文・見た目・音・ボタンだけの直しは、OKのままになる）
- 「ちがう」が出たら、障子の並び・速さ・当たり判定・時間のゆるめ方が変わっている。前の記録とくらべられないので、`CONFIG.RANK.VER` を1つ増やし、表をゼロから始めるか決めて、見本を `--save` で作り直す。**前に送られた挑戦状のリンクも使えなくなる**（版がちがうと、ふつうの題名が出る）
- この区切りの中では `Math.sin` などを使わない（`DETMATH` の `dsin` を使う）。乱数は `rng` だけ
- `daySeed` を変えると、その日の「今日の障子」の並びが変わり、記録が合わなくなる
- リプレイ動画は、画面を録画せず、書きとめた動きから同じ走りをもう一度走らせて作る（`[SEC:MOVIE]`）。MP4 を組み立てる所はナット削りと同じ

## 観客の波でサーフィン のランキング・動画（置く前に必ず確かめる）
`kankyaku-surfin/index.html` を直した時は、置く前に `nkworks-games/rank` で `node scripts/check-kankyaku.mjs 場所/index.html` を動かす。ランキングの確かめ役（`games/kankyaku-surfin.mjs`）が、公開中のページの `CONFIG`〜`LOG` の区切り（`CONFIG`・`DETMATH`・`CORE`・`RUN`・`LOG`）をそのまま読んで、送られた指の動きで乗り直しているため。
- 「全部OK」なら、そのまま置ける（文・見た目・音・ボタンだけの直しは、OKのままになる）
- 「ちがう」が出たら、席の並び・波の高さ・当たり判定が変わっている。前の記録とくらべられないので、`CONFIG.RANK.VER` を1つ増やし、表をゼロから始めるか決めて、見本を `--save` で作り直す
- この区切りの中では `Math.sin`・`exp`・`log`・`pow`・`hypot` を使わない（`DETMATH` の `dexp`・`dlog` を使う）。乱数は `rng` だけ
- ランキングは「はじめの4分で運ばれた人数」。整理券が5分で切れるため（くわしくは `rank` の README）
- シェアの動画は、画面を録画せず、書きとめた動きから同じ回をもう一度計算して作る（`[SEC:MOVIE]`）
- `r/〇〇/`（観客の一言12種＋自分の言葉・4言語）は、リンクの画像を変えるためだけのページ。開いた人は、すぐゲームへ移る
- 言葉の候補（シェア画面のボタン）は日付で変わる。「あけおめ・ことよろ・年の数字」は1月1日〜10日だけ、12月26日〜31日は「ありがとう」だけ（`picks`）

## その腕、諸説あります。（2027-01-01 にサイトから取り下げ）
ゲーム（`/sono-ude/`）と紹介ページ（`/games/sono-ude/`）は消してある。戻す時は、消す直前の版から `git checkout 2c862e5 -- sono-ude games/sono-ude` で出し、トップ・一覧・`i18n.json`・`sitemap.xml` に足し直す（足し方は #261 と同じ。リンクの絵のページ `r/`・`p/` の決まりは、#261 の README にある）。

## もう一歩、前へ。（2027-01-01 にサイトから取り下げ）
ゲーム（`/mou-ippo/`）と紹介ページ（`/games/mou-ippo/`）は消してある。戻す時は、消す直前の版から `git checkout 3cee5dc -- mou-ippo games/mou-ippo` で出し、トップ・一覧・`i18n.json`・`sitemap.xml` に足し直す（足し方は #252 と同じ）。ランキングの表（`nkw-rank` の `mou-ippo`・`mou-ippo-ushiro`）と確かめ役は残してあり、決まりは `nkworks-games/rank` の README にある。

## ナット削り のランキング（置く前に必ず確かめる）
`nut-kezuri/index.html` を直した時は、置く前に `nkworks-games/rank` で `node scripts/check-nut.mjs 場所/index.html` を動かす。ランキングの確かめ役（`games/nut-kezuri.mjs`・`nut-kezuri-hoso.mjs`）が、公開中のページの `CONFIG` と `DETMATH`〜`LOG` の区切りをそのまま読んで、送られた押し方で削り直しているため。
- 「全部OK」なら、そのまま置ける（文・見た目・音・ボタンだけの直しは、OKのままになる）
- 「ちがう」が出たら、削れ方が変わっている。前の記録とくらべられないので、`CONFIG.RANK.VER` を1つ増やし、表をゼロから始めるか決めて、見本を `--save` で作り直す
- 区切り（`CONFIG`・`I18N`・`DETMATH`・`SIM`・`LOG`・`SHAPE`）の名前と順番は変えない
- `r/〇〇/`（指輪の名前ごと・4言語）と `g/`（贈り物）は、リンクの画像を変えるためだけのページ。開いた人は、すぐゲームへ移る
