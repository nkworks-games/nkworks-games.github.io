# 時をこえて、マッチング。：Firestore のみんなの結果（tokiCounts の箱）を数えて、
# ゲームが読む「まとめファイル」（toki-matching/stats.json）を作る。
# GitHub Actions で30分ごとに動く。ゲームはこのファイルを読むので、Firebase を読む料金がかからない。
#   python3 toki_stats.py toki-matching/stats.json
import json, os, re, sys, urllib.error, urllib.request

OUT = sys.argv[1]
URL = os.environ.get('TK_URL') or 'https://firestore.googleapis.com/v1/projects/nkworks-games/databases/(default)/documents/tokiCounts?pageSize=100'

docs, token = [], None
try:
    while True:
        u = URL + ('&pageToken=' + token if token else '')
        with urllib.request.urlopen(u, timeout=60) as r:
            d = json.load(r)
        docs += d.get('documents', [])
        token = d.get('nextPageToken')
        if not token:
            break
except (urllib.error.URLError, TimeoutError, ValueError) as e:
    # Firestore のルールがまだ無い時（403）や、つながらない時は、前のまとめのままにする
    print('Firestore を読めなかったので、今回は作り直さない：', e)
    sys.exit(0)

# ゲームにいる偉人だけを数える（ゲームにない名前の書きこみは無視）
html = open(os.path.join(os.path.dirname(OUT) or '.', 'index.html'), encoding='utf-8').read()
ids = set(re.findall(r"\['([a-z]+)', '[a-z]{2}', '[NCDB]'", html))
if len(ids) < 50:
    sys.exit('偉人の一覧が読めないので、作り直さない')
f = {}
for x in docs:
    k = x['name'].rsplit('/', 1)[1]
    v = x.get('fields', {}).get('n', {})
    n = int(v['integerValue']) if 'integerValue' in v else 0
    if k in ids and n > 0:
        f[k] = n
out = {'t': sum(f.values()), 'f': dict(sorted(f.items()))}
print('偉人の数：', len(ids), '／ 箱：', len(docs), '／ 集まった人数：', out['t'])
with open(OUT, 'w', encoding='utf-8') as fp:
    json.dump(out, fp, separators=(',', ':'))
