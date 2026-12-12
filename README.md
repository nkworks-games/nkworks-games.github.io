# nkworks-games.github.io
N.K. Works site root (app-ads.txt)

## 人数の計測（Cloudflare Web Analytics）
新しいページ（ゲーム・説明ページなど）を作ったら、`</body>` の直前に次の1行を入れる。入れないページは人数が数えられない（nkworks-games.com は DNS only なので、Cloudflare が自動では入れてくれない）。

```html
<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "747b6a03970a41c9aae7804501eb411a"}'></script><!-- End Cloudflare Web Analytics -->
```

## 新しいゲームを足す時（ジャンル分け）
トップ（`index.html`）とゲーム一覧（`games/index.html`）は、ジャンルごとに分かれている。新作のカードは、合うジャンルの `<ul>` の先頭に足し、そのジャンルの「○本」と「全○本」を直す（両方のページ）。
ジャンル：当てます・診断／日常のあるある／食べもの／日本・地図・大きさ／アクション・スポーツ／描いて遊ぶ

紹介ページ（`games/〇〇/index.html`）の `</body>` の直前には、トップと同じ「画面の下にいつも出るバナー」の2行（`<div class="nk-ad" data-nk-ad="sticky"></div>` と `<script src="/assets/nk-ads.js" defer></script>`）を入れる。

## 英語・韓国語・中国語のページ（/en/ /ko/ /zh/ /tw/）
トップとゲーム一覧には、英語・韓国語・中国語（簡体字＝zh、繁体字＝tw）の版がある。`en/` `ko/` `zh/` `tw/` の中の HTML は **手で直さない**（下のスクリプトが日本語のページから作り直す）。

- 作り直す：`python3 .github/scripts/build_i18n.py`（`--check` を付けると、翻訳の抜けがある時に知らせる）
- 新しいゲームを足す時：日本語のトップと `games/index.html` にカードを足したあと、`.github/scripts/i18n.json` の `games` に英語・韓国語・簡体字・繁体字の「名前」と「一言説明」を足して、作り直す。ゲームの中で決めた各言語のタイトルと同じ名前にする
- どの言語で遊べるかは、各ゲームの `CONFIG` の `LANGS: ['ja', 'en', 'ko', 'zh']` から自動で読む。古いゲームに言語を足した時も、作り直すだけで「その言語で遊べるゲーム」に入る。繁体字（tw）がないゲームは、繁体字のページでは簡体字（zh）で開く
- main に push すると、GitHub Actions（`i18n-pages`）も同じスクリプトで作り直す（作り直しを忘れた時の予備。翻訳がないゲームは日本語の名前のまま並ぶ）
- 言語の切り替え（ヘッダーの `.langs`）と「한국어로 보기」のような帯は `/assets/lang.js`。選んだ言語は `localStorage` の `nkw_lang`（ゲームの言語切り替えと共通）に覚える
- 日本語のトップと一覧を開いた人は、スマホ・ブラウザの言語に合わせて自動でその言語の版へ移る（`<head>` の1行の `<script>`。日本語の人と検索ロボットは移さない）。この `<script>` と `hreflang` の6行は消さない。海外からのアクセスは韓国、台湾・香港が多い（2026-12 時点）
