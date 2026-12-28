// 「サイトに来た回数」の受付係（Cloudflare Workers の nkw-now）。入口は nkworks-games.com/api/now/*
//   POST /api/now/login … 合言葉を確かめて、この端末に目印（クッキー）を渡す
//   GET  /api/now/data  … Cloudflare が数えた「来た回数」を読んで返す（目印がある人だけ）
//   POST /api/now/logout … 目印を消す
// 数えるのは Cloudflare Web Analytics。ここは読むだけなので、サイトに何人来ても、この受付係の使用回数は増えない
// 秘密は2つとも Cloudflare の設定にだけ入れる：CF_TOKEN（数字を見るだけの鍵）、VIEW_KEY（本人が決めた合言葉）
const ACCOUNT = '625eb616d302238c1cf07a0be6f43c25', HOST = 'nkworks-games.com';
const HOLD = 20000, DAYS = 7, JST = 9 * 36e5, DAY = 864e5, MIN = 6e4;   // HOLD＝同じ数字を使い回す時間（ミリ秒）
const TRY_MAX = 10, TRY_SPAN = 10 * MIN;                                // 合言葉のまちがいは、10分に10回まで
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' };
const json = (o, status = 200, extra) => new Response(JSON.stringify(o), { status, headers: { ...HEAD, ...extra } });
const secret = (env, k) => String(env[k] || '').trim();
const tries = new Map(); let memo = null;

async function mark(key) {   // 合言葉そのものは端末に置かない。合言葉を変えると、前の目印は全部使えなくなる
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('nkw-now-v1')))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const cookie = (v, age) => ({ 'set-cookie': `nkw_now=${v}; Path=/api/now; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict` });

function query(now) {
  const I = (t) => new Date(t).toISOString().slice(0, 19) + 'Z', d0 = Math.floor((now + JST) / DAY) * DAY - JST;   // d0＝日本時間の今日0時
  const g = (name, limit, order, from, to, dim) => `${name}:rumPageloadEventsAdaptiveGroups(limit:${limit}${order ? `,orderBy:[${order}]` : ''},filter:{requestHost:"${HOST}",datetime_geq:"${I(from)}"${to ? `,datetime_lt:"${I(to)}"` : ''}}){sum{visits}${dim ? ` dimensions{k:${dim}}` : ''}}`;
  return `{viewer{accounts(filter:{accountTag:"${ACCOUNT}"}){${[
    g('mins', 70, 'datetimeMinute_ASC', now - 62 * MIN, 0, 'datetimeMinute'),
    g('hours', 24 * (DAYS + 1), 'datetimeHour_ASC', d0 - (DAYS - 1) * DAY, 0, 'datetimeHour'),
    g('yday', 1, '', d0 - DAY, now - DAY, ''),
    g('games', 300, 'sum_visits_DESC', d0, 0, 'requestPath'),
    g('hot', 200, 'sum_visits_DESC', now - 32 * MIN, 0, 'requestPath'),
    g('refs', 80, 'sum_visits_DESC', d0, 0, 'refererHost'),
  ].join(' ')}}}}`;
}
async function load(env, now) {
  if (memo && now - memo.now < HOLD) return memo;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { authorization: 'Bearer ' + secret(env, 'CF_TOKEN'), 'content-type': 'application/json' }, body: JSON.stringify({ query: query(now) }) });
  const b = await r.json().catch(() => null), a = b && b.data && b.data.viewer && b.data.viewer.accounts && b.data.viewer.accounts[0];
  if (!a) return { bad: r.status === 400 || r.status === 401 || r.status === 403 || (b && b.errors && /auth|access|permission/i.test(JSON.stringify(b.errors))) ? 'token' : 'busy' };
  const list = (x) => x.map((e) => [e.dimensions.k, e.sum.visits]).filter((e) => e[1] > 0), time = (x) => list(x).map((e) => [Date.parse(e[0]), e[1]]);
  return memo = { ok: true, now, mins: time(a.mins), hours: time(a.hours), yday: a.yday[0] ? a.yday[0].sum.visits : 0, games: list(a.games), hot: list(a.hot), refs: list(a.refs) };
}

export default {
  async fetch(req, env) {
    const now = Date.now(), p = new URL(req.url).pathname, key = secret(env, 'VIEW_KEY');
    try {
      const need = [['CF_TOKEN', secret(env, 'CF_TOKEN')], ['VIEW_KEY', key.length >= 8 ? key : '']].filter((e) => !e[1]).map((e) => e[0]);
      if (need.length) return json({ ok: false, why: 'setup', need }, 503);
      if (p === '/api/now/login' && req.method === 'POST') {
        const ip = req.headers.get('cf-connecting-ip') || '', t = tries.get(ip), n = t && now - t.at < TRY_SPAN ? t.n : 0;
        if (n >= TRY_MAX) return json({ ok: false, why: 'wait' }, 429);
        const b = await req.json().catch(() => ({})), good = await mark(key);
        if (!same(await mark(String(b.k || '').trim() || '-'), good)) { if (tries.size > 5000) tries.clear(); tries.set(ip, { n: n + 1, at: n ? t.at : now }); return json({ ok: false, why: 'key' }, 401); }
        tries.delete(ip); return json({ ok: true }, 200, cookie(good, 400 * 86400));
      }
      if (p === '/api/now/logout' && req.method === 'POST') return json({ ok: true }, 200, cookie('', 0));
      if (p === '/api/now/data' && req.method === 'GET') {
        const m = /(?:^|;\s*)nkw_now=([0-9a-f]{64})/.exec(req.headers.get('cookie') || '');
        if (!m || !same(m[1], await mark(key))) return json({ ok: false, why: 'login' }, 401);
        const d = await load(env, now); return d.bad ? json({ ok: false, why: d.bad }, 502) : json(d);
      }
      return json({ ok: false, why: 'path' }, 404);
    } catch (e) { return json({ ok: false, why: 'busy' }, 500); }
  },
};
