// N.K. Works 友達とのオンライン対戦の受付係（Cloudflare Workers の nkw-match）。入口は nkworks-games.com/api/match/*
//   GET /api/match/<ゲーム>?m=new&r=<6けた>&k=<その端末の合言葉>&n=<盤の大きさ> … 部屋を作る（WebSocket）
//   GET /api/match/<ゲーム>?m=join&r=<6けた>&k=<その端末の合言葉>            … 部屋に入る・もどる（WebSocket）
// 部屋1つ＝部屋係（Durable Object の Room）1つ。石を置くたびに、決まりどおりの手かを確かめて相手に送る
//
// 【お金がかからない決まり】Workers の無料プランだけで動かす（上限をこえると止まるだけで、請求されない）。守ること：
//   ・部屋係は SQLite 型（new_sqlite_classes）で作る。無料プランで使えるのはこの型だけ
//   ・WebSocket は ctx.acceptWebSocket で受ける（待っている間は眠るので、使用時間が増えない）
//   ・対戦中の手は表（storage）に書かず、つながっている線の控え（serializeAttachment）に持つ。表に書くのは、部屋を作った時・始まった時・線が切れた時だけ
//     （無料で書けるのは1日10万行。1手ごとに書くと1日1,600試合ほどで止まる）
//   ・記録（Logs）は切っておく（合言葉を残さないため）
import { DurableObject } from 'cloudflare:workers';

const DAY = 864e5, AWAY_MIN = 55000;          // 部屋を残す時間／相手がいなくなってから「勝ちで終わる」が使えるまで（画面では60秒）
const SILENT = 75000;                         // これより長く合図（ping）がない線は、切れたとみなす（ゲームは30秒ごとに送る）
const EMOTES = 6, EM_GAP = 400;               // スタンプの数・連打の間隔（ミリ秒）
const BYE = { replaced: 4001, dead: 4002, full: 4003, none: 4004, flood: 4008, taken: 4009, closed: 4010 };

// ===== [SEC:RULES] =====  巨大リバーシの決まり（kyodai-reversi/index.html の [SEC:RULES] と同じ。色は 1＝黒・2＝白）
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const REVERSI = {
  sizes: [8, 10],
  start(n, first) {
    const b = { n, g: new Int16Array(n * n).fill(-1), col: [], siz: [], stock: { 1: { 1: 1e9, 2: 2, 3: 1 }, 2: { 1: 1e9, 2: 2, 3: 1 } }, turn: first, over: false }, m = n / 2;
    this.put(b, 2, 1, m - 1, m - 1); this.put(b, 1, 1, m - 1, m); this.put(b, 1, 1, m, m - 1); this.put(b, 2, 1, m, m);
    return b;
  },
  put(b, color, s, r, c) { const id = b.col.length; b.col.push(color); b.siz.push(s); for (let y = r; y < r + s; y++) for (let x = c; x < c + s; x++) b.g[y * b.n + x] = id; },
  scan(b, color, s, r, c) { // 裏返る石の番号。置けなければ null
    const n = b.n; if (r < 0 || c < 0 || r + s > n || c + s > n || b.stock[color][s] <= 0) return null;
    for (let y = r; y < r + s; y++) for (let x = c; x < c + s; x++) if (b.g[y * n + x] >= 0) return null;
    const hit = new Set(), run = [];
    for (let y0 = r; y0 < r + s; y0++) for (let x0 = c; x0 < c + s; x0++) for (const [dy, dx] of DIRS) {
      let y = y0 + dy, x = x0 + dx; if (y >= r && y < r + s && x >= c && x < c + s) continue;
      run.length = 0;
      while (y >= 0 && y < n && x >= 0 && x < n) { const id = b.g[y * n + x]; if (id < 0 || b.col[id] === color) break; run.push(id); y += dy; x += dx; }
      if (!run.length || y < 0 || y >= n || x < 0 || x >= n) continue;
      const e = b.g[y * n + x]; if (e < 0 || b.col[e] !== color) continue;
      for (const id of run) hit.add(id);
    }
    return hit.size ? hit : null;
  },
  can(b, color) { for (const s of [1, 2, 3]) for (let r = 0; r <= b.n - s; r++) for (let c = 0; c <= b.n - s; c++) if (this.scan(b, color, s, r, c)) return true; return false; },
  play(b, color, mv) { // mv＝「大きさ・行・列」の3文字。決まりどおりなら置いて true。次の番（パスも）まで進める
    if (b.over || b.turn !== color || !/^[123]\d\d$/.test(mv)) return false;
    const s = +mv[0], r = +mv[1], c = +mv[2], hit = this.scan(b, color, s, r, c); if (!hit) return false;
    b.stock[color][s]--; this.put(b, color, s, r, c); for (const id of hit) b.col[id] = color;
    if (this.can(b, 3 - color)) b.turn = 3 - color; else if (!this.can(b, color)) b.over = true;
    return true;
  },
};
const GAMES = { 'kyodai-reversi': REVERSI };

// ===== [SEC:DOOR] =====  入口：形を確かめて、部屋係へつなぐ
const text = (s, status) => new Response(s, { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
const seen = new Map(); // 同じ接続元の連打を止める（この受付係が起きている間だけの控え）
function tooMany(ip, now) { const e = seen.get(ip); if (!e || now - e.at > 60000) { if (seen.size > 5000) seen.clear(); seen.set(ip, { at: now, n: 1 }); return false; } return ++e.n > 60; }
export default {
  async fetch(req, env) {
    const u = new URL(req.url), game = u.pathname.replace(/^\/api\/match\//, ''), q = u.searchParams;
    if (!Object.hasOwn(GAMES, game)) return text('not found', 404);
    if (req.headers.get('upgrade') !== 'websocket') return text('websocket only', 426);
    let from = ''; try { from = new URL(req.headers.get('origin') || '').host; } catch { /* 形がちがう */ }
    if (from !== u.host) return text('forbidden', 403); // ほかのサイトからは使えない
    if (!/^\d{6}$/.test(q.get('r') || '') || !/^[a-z0-9]{20,40}$/.test(q.get('k') || '') || !['new', 'join'].includes(q.get('m'))) return text('bad request', 400);
    if (tooMany(req.headers.get('cf-connecting-ip') || '', Date.now())) return text('too many', 429);
    return env.ROOM.getByName(game + ':' + q.get('r')).fetch(req);
  },
};

// ===== [SEC:ROOM] =====  部屋係。席は 1＝部屋を作った人（黒）・2＝招待された人（白）
// s（部屋の今）：v＝版 n＝盤の大きさ keys＝席の合言葉 st＝wait/play/over gn＝何試合目 first＝先攻 log＝打った手（3文字ずつ）
//   over＝終わり方 {why:'end'|'leave'|'claim', win} away＝席ごとの、いなくなった時刻（0＝いる） left＝部屋を出た ag＝もう1回を押した t＝最後に動いた時刻 live＝対戦中のまま（表の控えが古いかもしれない）
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.s = null; this.board = null; this.recover = false; this.last = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // 合図には、眠ったまま自動で返事をする
    ctx.blockConcurrencyWhile(async () => {
      for (const ws of ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && a.s && (!this.s || a.s.v > this.s.v)) this.s = a.s; }
      if (!this.s) { this.s = (await ctx.storage.get('s')) || null; this.recover = !!(this.s && this.s.live); } // 線が全部切れたまま起き直した：表の控えが古い時は、端末が持つ手で続きを作り直す
    });
  }
  socks(seat) { return this.ctx.getWebSockets(seat ? String(seat) : undefined).filter((w) => { const a = w.deserializeAttachment(); return a && !a.dead; }); }
  save() { this.s.v++; for (const w of this.socks()) w.serializeAttachment({ ...w.deserializeAttachment(), s: this.s }); } // 線の控えを新しくする（表には書かない）
  async store(live) { this.s.live = live; this.save(); await this.ctx.storage.put('s', this.s); }
  send(w, o) { try { w.send(JSON.stringify(o)); } catch { /* 切れた線 */ } }
  bye(w, why) { const a = w.deserializeAttachment(); w.serializeAttachment({ ...a, dead: true }); this.send(w, { t: 'bye', c: BYE[why] }); try { w.close(BYE[why], why); } catch { /* もう切れている */ } } // 理由を先に送ってから閉じる（閉じた知らせは、届くのがおそいことがある）
  tell(seat, o) { for (const w of this.socks(seat)) this.send(w, o); }
  gone(seat) { const a = this.s.away[seat - 1]; return a ? Math.max(1, Date.now() - a) : 0; }
  view(seat, bad) { const s = this.s, o = 3 - seat; return { t: 'room', me: seat, n: s.n, st: s.st, gn: s.gn, first: s.first, log: s.log, over: s.over, full: !!s.keys[1], away: s.keys[o - 1] ? this.gone(o) : 0, left: !!s.left[o - 1], ag: [!!s.ag[seat - 1], !!s.ag[o - 1]], bad: bad ? 1 : 0 }; }
  all() { for (const seat of [1, 2]) this.tell(seat, this.view(seat)); }
  game() { // 今の盤（起き直した後は、打った手から作り直す）
    const s = this.s, key = s.gn + ':' + s.log; if (this.board && this.board.key === key) return this.board.b;
    const b = REVERSI.start(s.n, s.first); for (let i = 0; i < s.log.length; i += 3) REVERSI.play(b, b.turn, s.log.slice(i, i + 3));
    this.board = { key, b }; return b;
  }
  put(color, mv) { // 1手すすめる。決まりに合わなければ false
    const s = this.s, b = this.game(); if (s.st !== 'play' || b.turn !== color || !REVERSI.play(b, color, mv)) return false;
    s.log += mv; this.board = { key: s.gn + ':' + s.log, b }; if (b.over) { s.st = 'over'; s.over = { why: 'end', win: 0 }; } return true;
  }
  async begin() { // 2人とも画面の前にいる時に始める。先攻は1試合目はランダム、次からは交代
    const s = this.s; s.gn++; s.st = 'play'; s.first = s.gn === 1 ? 1 + (crypto.getRandomValues(new Uint8Array(1))[0] & 1) : 3 - s.first;
    s.log = ''; s.over = null; s.ag = [0, 0]; this.recover = false; await this.store(true);
  }
  ready() { const s = this.s; return s.st === 'wait' && s.keys[1] && !s.away[0] && !s.away[1]; }

  async fetch(req) {
    const q = new URL(req.url).searchParams, k = q.get('k'), pair = new WebSocketPair(), [client, ws] = [pair[0], pair[1]], now = Date.now();
    const no = (why) => { ws.accept(); ws.close(BYE[why], why); return new Response(null, { status: 101, webSocket: client }); };
    let s = this.s, seat = s ? s.keys.indexOf(k) + 1 : 0;
    if (!seat) {
      if (q.get('m') === 'new') {
        if (s) return no('taken');
        const n = +q.get('n'); s = this.s = { v: 0, n: REVERSI.sizes.includes(n) ? n : 8, keys: [k, ''], st: 'wait', gn: 0, first: 1, log: '', over: null, away: [0, 0], left: [0, 0], ag: [0, 0], t: now, live: false }; seat = 1;
        await this.ctx.storage.setAlarm(now + DAY); await this.store(false);
      } else {
        if (!s) return no('none'); if (s.keys[1] || s.st !== 'wait') return no('full');
        s.keys[1] = k; seat = 2; await this.store(false);
      }
    }
    for (const w of this.socks(seat)) this.bye(w, 'replaced'); // 同じ席の古い線は閉じる
    this.ctx.acceptWebSocket(ws, [String(seat)]); ws.serializeAttachment({ seat, at: now, s });
    s.away[seat - 1] = 0; s.left[seat - 1] = 0; s.t = now;
    if (s.keys[2 - seat] && !this.socks(3 - seat).length && !s.away[2 - seat]) s.away[2 - seat] = now; // 相手の線がもうない
    if (this.ready()) await this.begin(); else this.save();
    this.send(ws, this.view(seat)); this.tell(3 - seat, this.view(3 - seat));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment(), s = this.s; if (!a || a.dead || !s) return;
    const seat = a.seat, foe = 3 - seat, now = Date.now(), L = this.last.get(ws) || { at: now, n: 0, em: 0 }; this.last.set(ws, L);
    if (now - L.at > 10000) { L.at = now; L.n = 0; } if (++L.n > 60) { await this.drop(ws); return this.bye(ws, 'flood'); } // 10秒に60回をこえたら切る
    let m; try { m = typeof raw === 'string' && raw.length < 1200 ? JSON.parse(raw) : null; } catch { m = null; } if (!m || typeof m !== 'object') return;
    s.t = now;
    if (s.away[seat - 1] && m.t !== 'away' && m.t !== 'peek') { s.away[seat - 1] = 0; if (this.ready()) { await this.begin(); return this.all(); } this.save(); this.tell(foe, { t: 'peer', away: 0 }); }
    switch (m.t) {
      case 'mv': { // 石を置いた
        const i = s.log.length / 3; if (m.gn !== s.gn || m.i !== i || typeof m.m !== 'string' || !this.put(seat, m.m)) return this.send(ws, this.view(seat, true));
        this.save(); return this.tell(foe, { t: 'mv', gn: s.gn, i, m: m.m });
      }
      case 'log': { // つながり直した端末が、届いていなかった手を送ってきた
        const g = String(m.log || ''); if (m.gn !== s.gn || !/^(\d{3}){0,120}$/.test(g) || !g.startsWith(s.log)) return this.send(ws, this.view(seat, true));
        const from = s.log.length; let ok = true;
        for (let i = from; i < g.length && ok; i += 3) { const t = this.game().turn; ok = (t === seat || this.recover) && this.put(t, g.slice(i, i + 3)); }
        if (s.log.length > from) { this.recover = false; this.save(); this.tell(foe, this.view(foe)); }
        return ok ? undefined : this.send(ws, this.view(seat, true));
      }
      case 'em': if (Number.isInteger(m.e) && m.e >= 0 && m.e < EMOTES && now - L.em >= EM_GAP) { L.em = now; this.tell(foe, { t: 'em', e: m.e }); } return;
      case 'away': if (!s.away[seat - 1]) { s.away[seat - 1] = now; this.save(); this.tell(foe, { t: 'peer', away: 1 }); } return; // ほかのアプリを開いた・画面を消した
      case 'back': return;
      case 'sync': return this.send(ws, this.view(seat));
      case 'peek': { // 相手の線が、切れたと知らせずに止まっていないか
        for (const w of this.socks(foe)) { const t = Math.max(w.deserializeAttachment().at, +(this.ctx.getWebSocketAutoResponseTimestamp(w) || 0)); if (now - t > SILENT) { await this.drop(w); this.bye(w, 'dead'); } }
        return this.send(ws, { t: 'peer', away: this.gone(foe) });
      }
      case 'claim': // 相手がもどらないので、勝ちで終わる
        if (s.st !== 'play' || this.gone(foe) < AWAY_MIN) return this.send(ws, this.view(seat));
        s.st = 'over'; s.over = { why: 'claim', win: seat }; this.save(); return this.all();
      case 'again': // もう1回。2人とも押したら始まる。盤の大きさは部屋を作った人が選ぶ
        if (s.st !== 'over' || s.left[foe - 1]) return this.send(ws, this.view(seat));
        s.ag[seat - 1] = 1; if (seat === 1 && REVERSI.sizes.includes(m.n)) s.n2 = m.n;
        if (s.ag[foe - 1]) { s.n = s.n2 || s.n; await this.begin(); } else this.save(); return this.all();
      case 'leave': // 部屋を出る（対戦中なら負け）
        if (s.st === 'wait') {
          if (seat === 1) { for (const w of this.socks()) this.bye(w, 'closed'); this.s = null; await this.ctx.storage.deleteAlarm(); return this.ctx.storage.deleteAll(); }
          s.keys[1] = ''; s.away[1] = 0;
        } else { if (s.st === 'play') { s.st = 'over'; s.over = { why: 'leave', win: foe }; } s.left[seat - 1] = 1; s.away[seat - 1] = now; }
        ws.serializeAttachment({ ...ws.deserializeAttachment(), dead: true }); ws.close(1000, 'bye'); await this.store(false); return this.tell(foe, this.view(foe));
    }
  }
  async drop(ws) { // 線が切れた：いなくなった時刻を控えて、相手に知らせる。ここで初めて表に書く
    const a = ws.deserializeAttachment(); this.last.delete(ws); if (!a || a.dead || !this.s) return;
    ws.serializeAttachment({ ...a, dead: true }); if (this.socks(a.seat).length) return;
    if (!this.s.away[a.seat - 1]) this.s.away[a.seat - 1] = Date.now();
    await this.store(this.s.st === 'play' && this.socks().length > 0); this.tell(3 - a.seat, { t: 'peer', away: this.gone(a.seat) });
  }
  async webSocketClose(ws) { await this.drop(ws); try { ws.close(); } catch { /* もう閉じている */ } }
  async webSocketError(ws) { await this.drop(ws); }
  async alarm() { // 1日動きがない部屋は、中身を全部消す
    if (!this.s) return this.ctx.storage.deleteAll();
    if (this.socks().length || Date.now() - this.s.t < DAY - 60000) return this.ctx.storage.setAlarm(Date.now() + DAY);
    this.s = null; await this.ctx.storage.deleteAll();
  }
}
