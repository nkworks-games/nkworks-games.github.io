# 結果画面の「次に遊ぶ」に並べるゲームの表（/assets/nk-next.json）と、小さい縦長の絵（/assets/next/〇〇.webp）を作る。
#   python3 .github/scripts/build_next.py          … 表と、まだない絵・古くなった絵を作る
#   python3 .github/scripts/build_next.py --all    … 絵を全部作り直す（切り取り方を変えた時）
# もとにするもの：
#   ・日本語のトップ index.html（ゲームの並び順・ジャンル・名前・「まずはこの5本」）と games/index.html（公開日）
#   ・.github/scripts/i18n.json（英語・韓国語・中国語の名前）、各ゲームの CONFIG の LANGS（遊べる言語）
#   ・games/〇〇/play.jpg（遊んでいる場面）。別の画像を使う・切り取る高さを変えるゲームは、下の PIC に書く
# 絵を作る道具（Pillow）がない時は、表だけ作る（絵は play.jpg をそのまま使う）。
import html, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'next')
SIZE = (252, 336)                 # 絵の大きさ（画面では 92×124 くらい。スマホの細かい画面でもぼけないように約3倍）
TOP = 0.095                       # 上から何割を切り落とすか（ホーム・やり直すボタンの段をさける）
# slug -> (使う画像, 上から何割を切り落とすか)。書いていないゲームは play.jpg と TOP
PIC = {
    'kotoba-nenrei': ('result', 0.07), 'myouji': ('title', 0.08), 'profile-kakimasu': ('write', 0.2), 'toki-matching': ('title', 0.04),
    'unmei-no-machi': ('title', 0.04), 'sasarete-tamaruka': ('rush', 0), 'kita-docchi': ('ask', 0.08), 'omachi-kudasai': ('blue', 0.08),
    'kokumindo': ('end', 0.05), 'edo-mibun-gacha': ('cut', 0.06),
}


def read(*p):
    with open(os.path.join(ROOT, *p), encoding='utf-8') as f:
        return f.read()


top, lst = read('index.html'), read('games', 'index.html')
T = json.loads(read('.github', 'scripts', 'i18n.json'))['games']
date = {}
for c in re.finditer(r'class="card" href="/games/([a-z0-9-]+)/">(.*?)</a>', lst, re.S):
    d = re.search(r'(\d{4})年(\d{1,2})月(\d{1,2})日', c.group(2))
    if d:
        date[c.group(1)] = '%04d%02d%02d' % tuple(int(x) for x in d.groups())
CARD = r'class="card" href="/games/([a-z0-9-]+)/">.*?<b>(.*?)</b>'
m = re.search(r'まずはこの5本.*?<ul class="grid g2">(.*?)</ul>', top, re.S)
hot = [c.group(1) for c in re.finditer(CARD, m.group(1), re.S)] if m else []
games = []
for g in re.finditer(r'<h3 class="genre-h" id="g-([a-z0-9-]+)">.*?</h3>.*?<ul class="grid g2">(.*?)</ul>', top, re.S):
    for c in re.finditer(CARD, g.group(2), re.S):
        games.append((c.group(1), g.group(1), html.unescape(re.sub(r'<[^>]+>', '', c.group(2)))))
if len(games) < 10:
    sys.exit('日本語のトップからゲームの一覧が読めないので、作り直さない')

try:
    from PIL import Image
except ImportError:
    Image = None
    print('Pillow がないので、絵は作らない（表だけ作る）')


def picture(slug):
    """絵を作る。できた（もうある）なら True"""
    name, cut = PIC.get(slug, ('play', TOP))
    src = os.path.join(ROOT, 'games', slug, name + '.jpg')
    dst = os.path.join(OUT, slug + '.webp')
    if Image and os.path.isfile(src) and ('--all' in sys.argv or not os.path.isfile(dst)):
        im = Image.open(src).convert('RGB')
        w, h = im.size
        ch = round(w * SIZE[1] / SIZE[0])
        y = min(round(h * cut), h - ch)
        if y < 0:                                  # 横長の画像：まんなかを縦長に切り取る
            cw = round(h * SIZE[0] / SIZE[1])
            im = im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
        else:
            im = im.crop((0, y, w, y + ch))
        os.makedirs(OUT, exist_ok=True)
        im.resize(SIZE, Image.LANCZOS).save(dst, 'WEBP', quality=72, method=6)
    return os.path.isfile(dst)


rows = []
for slug, genre, ja in games:
    page = os.path.join(ROOT, slug, 'index.html')
    src = read(slug, 'index.html') if os.path.isfile(page) else ''
    l = re.search(r"\bLANGS\s*:\s*\[([^\]]*)\]", src)
    langs = T.get(slug, {}).get('langs') or (re.findall(r"['\"]([a-z]{2})['\"]", l.group(1)) if l else ['ja'])
    t = {'ja': ja}
    for k in ('en', 'ko', 'zh'):
        if k in langs and T.get(slug, {}).get(k):
            t[k] = T[slug][k][0]
    r = {'s': slug, 'g': genre, 't': t}
    if slug in date:
        r['d'] = date[slug]
    if 'getUserMedia' in src:
        r['cam'] = 1                               # カメラを使うゲーム（はじめの方には並べない）
    if not picture(slug):                          # 小さい絵がない → もとの画像をそのまま使う
        for n in ('play', 'title', 'thumb'):
            if os.path.isfile(os.path.join(ROOT, 'games', slug, n + '.jpg')):
                r['i'] = n
                break
    rows.append(r)
with open(os.path.join(ROOT, 'assets', 'nk-next.json'), 'w', encoding='utf-8') as f:
    f.write('{"hot":' + json.dumps(hot) + ',"games":[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]}\n')
print('次に遊ぶ：%d本（カメラ %d本・小さい絵なし %d本）' % (len(rows), sum('cam' in r for r in rows), sum('i' in r for r in rows)))
