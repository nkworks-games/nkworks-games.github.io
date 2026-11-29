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
