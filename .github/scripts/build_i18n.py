# 英語・韓国語・中国語（簡体字・繁体字）のトップとゲーム一覧（/en/ /ko/ /zh/ /tw/ と /en/games/ など）を作る。
#   python3 .github/scripts/build_i18n.py          … 8ページを作り直す
#   python3 .github/scripts/build_i18n.py --check  … 作り直したうえで、翻訳の抜けなどがあれば終了コード1で知らせる
# もとにするもの：
#   ・日本語の index.html と games/index.html（ゲームの並び順・ジャンル・公開日・広告のタグ）
#   ・.github/scripts/i18n.json（ゲーム名と一言説明の翻訳、画面の言葉）
#   ・各ゲームの index.html（CONFIG の LANGS ＝ そのゲームが遊べる言語）
# 日本語のページ（index.html / games/index.html）は書きかえない。
import html, json, os, re, sys

# ===== [SEC:CONFIG] =====
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SITE = 'https://nkworks-games.com'
LANGS = ['en', 'ko', 'zh', 'tw']                 # 作る言語（フォルダ名）。ゲーム側の言語コードと同じ（zh＝簡体字、tw＝繁体字）
HREFLANG = {'ja': 'ja', 'en': 'en', 'ko': 'ko', 'zh': 'zh-Hans', 'tw': 'zh-Hant'}
ALT = {'tw': 'zh', 'zh': 'tw'}                   # その言語がないゲームで、代わりに使う言語（繁体字がなければ簡体字で遊べる）
X_DEFAULT = 'en'                                 # どの言語にも合わない人に見せる版
NAMES = {'ja': '日本語', 'en': 'English', 'ko': '한국어', 'zh': '简体中文', 'tw': '繁體中文'}   # 切り替えボタンの表示
AD_AFTER_GENRE = 1                               # 一覧ページ：何番目のジャンルのあとに広告を入れるか（日本語版と同じ）
LAST_GENRE = 'g-shindan'                         # このジャンルは、各言語のトップの「遊べるゲーム」でも最後にまとめる
MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

CHECK = '--check' in sys.argv
problems = []


def read(*p):
    with open(os.path.join(ROOT, *p), encoding='utf-8') as f:
        return f.read()


def esc(s):
    return html.escape(str(s), quote=True)


# ===== [SEC:日本語ページを読む] =====
top = read('index.html')
lst = read('games', 'index.html')
T = json.loads(read('.github', 'scripts', 'i18n.json'))

genres = []                                      # [(id, [slug, ...])]  トップの並び順のまま
ja_title = {}
for m in re.finditer(r'<h3 class="genre-h" id="(g-[a-z0-9-]+)">.*?</h3>.*?<ul class="grid g2">(.*?)</ul>', top, re.S):
    slugs = []
    for c in re.finditer(r'class="card" href="/games/([a-z0-9-]+)/">.*?<b>(.*?)</b>', m.group(2), re.S):
        slugs.append(c.group(1))
        ja_title[c.group(1)] = c.group(2)
    genres.append((m.group(1), slugs))
order = [s for _, ss in genres for s in ss]
last = {s for gid, ss in genres if gid == LAST_GENRE for s in ss}
if len(order) < 10:
    sys.exit('日本語のトップからゲームの一覧が読めないので、作り直さない')

date = {}                                        # slug -> (年, 月, 日)  一覧ページの「○年○月○日 公開」
for c in re.finditer(r'class="card" href="/games/([a-z0-9-]+)/">(.*?)</a>', lst, re.S):
    d = re.search(r'(\d{4})年(\d{1,2})月(\d{1,2})日', c.group(2))
    if d:
        date[c.group(1)] = tuple(int(x) for x in d.groups())


def pick(pattern, text, what):
    m = re.search(pattern, text, re.S)
    if not m:
        sys.exit('日本語のページから「' + what + '」が見つからないので、作り直さない')
    return m.group(0)


# 広告・人数の計測のタグは、日本語ページのものをそのまま使う（番号を変えた時に、ここを直さなくてすむように）
ADS_HEAD = pick(r'<script>\s*\(function\(\)\{ if \(/\(\^\|\\\.\)nkworks-games\\\.com\$/.*?</script>', top, '広告の読みこみ')
ADSENSE_META = pick(r'<meta name="google-adsense-account"[^>]*>', top, 'AdSense の meta')
AD_MID = pick(r'<div class="ad-box mid">.*?</div>', top, '一覧の途中の広告')
ANALYTICS = pick(r'<!-- Cloudflare Web Analytics -->.*?<!-- End Cloudflare Web Analytics -->', top, '人数の計測')
STICKY = pick(r'<div class="nk-ad" data-nk-ad="sticky"></div>', top, '下に出しっぱなしの広告')
MAIL = re.search(r'mailto:([^"]+)"', top).group(1)
YEAR = re.search(r'&copy; (\d{4})', top).group(1)


# ===== [SEC:遊べる言語] =====
def game_langs(slug):
    over = T['games'].get(slug, {}).get('langs')
    if over:
        return set(over)
    p = os.path.join(ROOT, slug, 'index.html')
    if not os.path.isfile(p):                    # 別の置き場所にあるゲーム：i18n.json に "langs" が無ければ日本語だけ
        return {'ja'}
    m = re.search(r"\bLANGS\s*:\s*\[([^\]]*)\]", read(slug, 'index.html'))
    return set(re.findall(r"['\"]([a-z]{2})['\"]", m.group(1))) if m else {'ja'}


playable = {s: game_langs(s) for s in order}


def glang(slug, lang):
    """そのページの言語で開く時にゲームへ渡す言語コード。遊べなければ None"""
    if lang in playable[slug]:
        return lang
    if ALT.get(lang) in playable[slug]:
        return ALT[lang]
    return None


def text(slug, lang):
    """(名前, 説明, 翻訳があるか)"""
    g = T['games'].get(slug, {})
    t = g.get(lang)
    if t and t[0]:
        return t[0], (t[1] if len(t) > 1 else ''), True
    t = g.get(ALT.get(lang))                    # 繁体字がまだ無ければ簡体字の文で出す（日本語のままよりは読める）
    if t and t[0]:
        problems.append('翻訳がない：' + slug + '（' + lang + '）→ ' + ALT[lang] + ' の文で代用中。.github/scripts/i18n.json の games に足す')
        return t[0], (t[1] if len(t) > 1 else ''), True
    problems.append('翻訳がない：' + slug + '（' + lang + '）→ .github/scripts/i18n.json の games に足す')
    return ja_title.get(slug, slug), '', False


def fmt_date(d, lang):
    y, mo, dd = d
    if lang == 'en':
        return '%s %d, %d' % (MONTHS[mo - 1], dd, y)
    if lang == 'ko':
        return '%d년 %d월 %d일' % (y, mo, dd)
    return '%d年%d月%d日' % (y, mo, dd)


# ===== [SEC:部品] =====
A = '<a data-google-vignette="false" '


def play_url(slug, lang):
    g = glang(slug, lang)
    return '/%s/' % slug + ('?lang=' + g if g else '')


def card(slug, lang, ui, badge):
    name, desc, ok = text(slug, lang)
    g = glang(slug, lang)
    b = '<b>%s</b>' % esc(name) if ok else '<b lang="ja">%s</b>' % name
    s = '<span>%s</span>' % esc(desc) if desc else ''
    e = ''
    if badge:
        e = ('<em class="lg ok">%s</em>' % esc(ui['badge_ok' if g == lang else 'badge_alt'])) if g else '<em class="lg">%s</em>' % esc(ui['badge_ja'])
    return ('<li>' + A + 'class="card" href="%s"><div class="th"><img src="/games/%s/thumb.jpg" alt="" loading="lazy" width="600" height="315"></div>'
            '<div class="tx">%s%s%s</div></a></li>') % (play_url(slug, lang), slug, b, s, e)


def url(lang, page):
    """page: '' = トップ, 'games/' = 一覧"""
    return ('/' if lang == 'ja' else '/%s/' % lang) + page


def head(lang, ui, page, title, desc):
    alts = ''.join('<link rel="alternate" hreflang="%s" href="%s%s">\n' % (HREFLANG[l], SITE, url(l, page)) for l in ['ja'] + LANGS)
    alts += '<link rel="alternate" hreflang="x-default" href="%s%s">\n' % (SITE, url(X_DEFAULT, page))
    me = SITE + url(lang, page)
    return '''<!doctype html>
<html lang="%s">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#fbf7ed" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1b1a17" media="(prefers-color-scheme: dark)">
<title>%s</title>
<meta name="description" content="%s">
%s
<link rel="canonical" href="%s">
%s<meta property="og:type" content="website">
<meta property="og:site_name" content="N.K. Works">
<meta property="og:title" content="%s">
<meta property="og:description" content="%s">
<meta property="og:url" content="%s">
<meta property="og:image" content="%s/assets/ogp.png">
<meta property="og:locale" content="%s">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/assets/site.css">
%s
</head>
<body>
''' % (ui['html_lang'], esc(title), esc(desc), ADSENSE_META, me, alts, esc(title), esc(desc), me, SITE, ui['og_locale'], ADS_HEAD)


def lang_links(lang, page):
    """言語の切り替え（日本語ページにも同じものを入れる）。<div class="lang-row"> で包むと、スクロールしても画面の上に付いてくる"""
    out = '<div class="langs" role="navigation" aria-label="Language"><span aria-hidden="true">🌐</span>'
    for l in ['ja'] + LANGS:
        cur = ' aria-current="true"' if l == lang else ''
        out += A + 'href="%s" hreflang="%s" lang="%s" data-lang="%s"%s>%s</a>' % (url(l, page), HREFLANG[l], HREFLANG[l], l, cur, NAMES[l])
    return out + '</div>'


def header(lang, ui, page):
    cur = ' aria-current="page"' if page else ''
    return ('<header class="site-h"><div class="wrap">\n' + A + 'class="logo" href="%s">N.K. Works</a>\n'
            '<nav class="nav">' + A + 'href="%s"%s>%s</a></nav>\n</div></header>\n'
            '<div class="lang-row"><div class="wrap">\n%s\n</div></div>\n') % (
                url(lang, ''), url(lang, 'games/'), cur, esc(ui['nav_games']), lang_links(lang, page))


def footer(lang, ui, sticky):
    return ('<footer class="site-f"><div class="wrap">\n<p>' + A + 'href="%s">%s</a> · ' + A + 'href="%s">%s</a> · '
            + A + 'href="/about.html" hreflang="ja">%s</a> · ' + A + 'href="/privacy-policy.html" hreflang="ja">%s</a></p>\n'
            '<p>%s: ' + A + 'href="mailto:%s">%s</a></p><p>&copy; %s N.K. Works</p>\n</div></footer>\n%s\n%s'
            '<script src="/assets/lang.js" defer></script>\n</body>\n</html>\n') % (
                url(lang, ''), esc(ui['home']), url(lang, 'games/'), esc(ui['list_h']), esc(ui['f_about']), esc(ui['f_privacy']),
                esc(ui['f_contact']), MAIL, MAIL, YEAR, ANALYTICS,
                (STICKY + '<!-- 画面の下にいつも出るバナー（/assets/nk-ads.js） -->\n<script src="/assets/nk-ads.js" defer></script>\n') if sticky else '')


def ad_mid(ui):
    return AD_MID.replace('<p class="lbl">広告</p>', '<p class="lbl">%s</p>' % esc(ui['ad'])) + '\n'


def genre_nav(lang, ui, base):
    out = '<nav class="genre-nav" aria-label="%s">' % esc(ui['genres_label'])
    for gid, slugs in genres:
        out += A + 'href="%s#%s">%s<small>%d</small></a>' % (base, gid, esc(T['genres'][gid][lang][0]), len(slugs))
    return out + '</nav>\n'


# ===== [SEC:トップ] =====
def build_top(lang):
    ui = T['ui'][lang]
    n = len(order)
    can = [s for s in order if glang(s, lang)]
    can.sort(key=lambda s: date.get(s, (0, 0, 0)), reverse=True)     # 新しい順（同じ日は日本語版の並び順）
    p = len(can)
    f = dict(n=n, p=p, m=n - p)
    o = head(lang, ui, '', ui['site_title'], ui['site_desc'].format(**f)) + header(lang, ui, '')
    o += '<main><div class="wrap">\n<h1 class="tagline"><span class="nb">%s</span><small>%s</small></h1>\n' % (esc(ui['tagline']), esc(ui['tagline_sub']))
    if can:
        s = can[0]                                                   # いちばん新しい、この言語で遊べるゲーム
        name, desc, _ = text(s, lang)
        meta = esc(ui['new']) + (' · ' + fmt_date(date[s], lang) if s in date else '')
        o += ('<section class="feature" aria-label="%s">\n' + A + 'class="fi" href="%s"><span class="badge">NEW</span>'
              '<img src="/games/%s/thumb.jpg" alt="%s" width="600" height="315" fetchpriority="high"></a>\n<div class="fb">\n'
              '<p class="feat-meta">%s</p>\n<h2 class="feat-title">%s</h2>\n<p class="d">%s</p>\n'
              '<div class="play-row one">' + A + 'class="btn" href="%s">%s</a></div>\n</div>\n</section>\n') % (
                  esc(ui['new']), play_url(s, lang), s, esc(name), meta, esc(name), esc(desc), play_url(s, lang), esc(ui['play']))
        o += '<h2 id="playable">%s<small>%s</small></h2><ul class="grid g2">%s</ul>\n' % (
            esc(ui['playable_h']), esc(ui['count'].format(n=p)), ''.join(card(s, lang, ui, False) for s in sorted(can, key=lambda s: s in last)))   # 当てます・診断は最後
        o += ad_mid(ui)
    o += '<h2 id="genre">%s</h2><p class="genre-d">%s</p>\n' % (esc(ui['all_h'].format(**f)), esc(ui['all_lead'].format(**f)))
    o += genre_nav(lang, ui, url(lang, 'games/'))
    o += '<p>' + A + 'class="btn sub" href="%s">%s</a></p>\n' % (url(lang, 'games/'), esc(ui['all_btn']))
    o += '<h2>%s</h2>\n<p>%s</p>\n' % (esc(ui['about_h']), esc(ui['about_p']))
    o += '<h2>%s</h2><ul class="list">' % esc(ui['apps_h'])
    for a in T['apps']:
        tag, name, desc = a[lang]
        o += '<li>' + A + 'href="%s"><em>%s</em><b>%s</b><span>%s</span></a></li>' % (a['href'], esc(tag), esc(name), esc(desc))
    o += '</ul>\n</div></main>\n' + footer(lang, ui, True)
    return o


# ===== [SEC:ゲーム一覧] =====
def build_list(lang):
    ui = T['ui'][lang]
    n = len(order)
    p = sum(1 for s in order if glang(s, lang))
    f = dict(n=n, p=p, m=n - p)
    o = head(lang, ui, 'games/', ui['list_title'], ui['list_desc'].format(**f)) + header(lang, ui, 'games/')
    o += '<main><div class="wrap">\n<p class="crumb">' + A + 'href="%s">%s</a> › %s</p>\n' % (url(lang, ''), esc(ui['home']), esc(ui['crumb_games']))
    o += '<h1>%s</h1><p class="lead">%s</p>\n' % (esc(ui['list_h']), esc(ui['list_lead'].format(**f)))
    o += genre_nav(lang, ui, '')
    for i, (gid, slugs) in enumerate(genres):
        g = T['genres'][gid][lang]
        ss = [s for s in slugs if glang(s, lang)] + [s for s in slugs if not glang(s, lang)]   # 遊べるものを先に
        o += '<h2 id="%s">%s<small>%s</small></h2><p class="genre-d">%s</p><ul class="grid g2">%s</ul>\n' % (
            gid, esc(g[0]), esc(ui['count'].format(n=len(slugs))), esc(g[1]), ''.join(card(s, lang, ui, True) for s in ss))
        if i + 1 == AD_AFTER_GENRE:
            o += ad_mid(ui)
    o += '</div></main>\n' + footer(lang, ui, False)
    return o


# ===== [SEC:書き出し] =====
def write(path, s):
    p = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    old = open(p, encoding='utf-8').read() if os.path.isfile(p) else None
    if old != s:
        with open(p, 'w', encoding='utf-8') as f:
            f.write(s)
    print(('変更なし  ' if old == s else '書き出し  ') + path)


for gid, _ in genres:
    if gid not in T['genres']:
        sys.exit('ジャンル ' + gid + ' の翻訳が i18n.json の genres にない')
for lang in LANGS:
    write(lang + '/index.html', build_top(lang))
    write(lang + '/games/index.html', build_list(lang))

# ===== [SEC:確認] =====
for s in order:
    if not os.path.isfile(os.path.join(ROOT, 'games', s, 'thumb.jpg')):
        problems.append('サムネがない：games/' + s + '/thumb.jpg')
for s in T['games']:
    if s not in order:
        problems.append('i18n.json にあるが、日本語のトップに載っていない：' + s)
for page, src in (('', top), ('games/', lst)):       # 日本語ページにも、言語の目印と切り替えが入っているか
    name = (page or '') + 'index.html'
    for l in ['ja'] + LANGS:
        if 'hreflang="%s" href="%s%s"' % (HREFLANG[l], SITE, url(l, page)) not in src:
            problems.append(name + ' に <link rel="alternate" hreflang="%s"> がない' % HREFLANG[l])
    if '<div class="lang-row"><div class="wrap">\n' + lang_links('ja', page) not in src:
        problems.append(name + ' の言語の切り替え（.langs）が、今の言語の一覧と合っていない。正しい形：\n    ' + lang_links('ja', page))
    if '/assets/lang.js' not in src:
        problems.append(name + ' が /assets/lang.js を読みこんでいない')

n = len(order)
print('ゲーム %d本 ／ 遊べる本数：' % n + '、'.join('%s %d本' % (NAMES[l], sum(1 for s in order if glang(s, l))) for l in LANGS))
for p in sorted(set(problems)):
    print('⚠ ' + p)
if CHECK and problems:
    sys.exit(1)
