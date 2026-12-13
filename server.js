'use strict';
// North Sea Emergency: multiplayer server. Zero dependencies (Node 18+).
// Many rooms at once; each room = 1 host + 5 role players. Live updates via Server-Sent Events.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('./src/engine');
const Bots = require('./src/bots');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const ROOM_TTL_MS = 8 * 3600 * 1000;
const rooms = new Map();

const id = (n = 16) => crypto.randomBytes(n).toString('hex');
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = ''; for (let i = 0; i < 5; i++) c += A[crypto.randomInt(A.length)];
    if (!rooms.has(c)) return c;
  }
}

function createRoom(seed, minutes) {
  const code = newCode();
  const m = Math.max(0, Math.min(30, Number.isFinite(+minutes) ? +minutes : 5));
  const room = { code, hostKey: id(), g: E.newGame(seed), players: {}, clients: new Set(), touched: Date.now(), timerEnd: null, minutes: m, created: new Date().toISOString(), events: [], botTimers: new Set(), _r: crypto.randomInt(233280) };
  rooms.set(code, room);
  return room;
}

function who(room, key) {
  if (!key) return null;
  if (key === room.hostKey) return { host: true };
  for (const r of E.RIDS) if (room.players[r] && room.players[r].key === key) return { role: r };
  return null;
}

function playersPublic(room) {
  const online = new Set([...room.clients].filter(c => c.role).map(c => c.role));
  return Object.fromEntries(E.RIDS.map(r => [r, room.players[r] ? { name: room.players[r].name, online: online.has(r) || !!room.players[r].bot, bot: !!room.players[r].bot } : null]));
}

function viewFor(room, c) {
  const base = { code: room.code, solo: !!room.solo, players: playersPublic(room), timerEnd: room.timerEnd, minutes: room.minutes, now: Date.now(), roles: E.ROLES };
  if (c.host) return { ...base, host: true, ...E.hostView(room.g), canResolve: E.canResolve(room.g, false) };
  if (c.role) return { ...base, me: c.role, ...E.publicView(room.g), mine: E.roleView(room.g, c.role) };
  return { ...base, ...E.publicView(room.g), lobbyOnly: true };
}

function broadcast(room) {
  room.touched = Date.now();
  for (const c of room.clients) send(c, viewFor(room, c));
}
function send(c, data) { try { c.res.write(`data: ${JSON.stringify(data)}\n\n`); } catch (e) { /* closed */ } }

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((ok, bad) => {
    let b = ''; req.on('data', d => { b += d; if (b.length > 1e5) { bad(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { bad(e); } });
  });
}
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res, p) {
  if (p === '/') p = '/index.html';
  if (p === '/host' || p === '/play') p += '.html';
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB)) return json(res, 403, { error: 'no' });
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

function toCSV(room) {
  const rows = [['round', 'elapsed_h', 'fuel_pct', 'damage_pct', 'medical', 'spend_k', 'rescued', 'fishermen_safe', ...E.RIDS.map(r => `hp_${r}`), ...E.RIDS.map(r => `status_${r}`), 'team_decision', 'votes_agreeing']];
  room.g.history.forEach((h, i) => {
    const l = room.g.log[i] || {};
    rows.push([h.round, h.t, h.fuel, h.dmg, h.med, h.spend, h.rescued, h.fish ?? '', ...E.RIDS.map(r => h.hp[r]), ...E.RIDS.map(r => h.st[r]), l.teamLabel || '', l.agree ?? '']);
  });
  return rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
}

function apply(room, c, t, b) {
  const g = room.g; let err = null;
  const before = g.phase + g.round;
  if (c.host) {
    const now = Date.now();
    const box = () => { room.timerEnd = room.minutes ? now + room.minutes * 60000 : null; };
    if (t === 'start') { err = E.start(g, now); if (!err) box(); }
    else if (t === 'resolve') { if (!E.canResolve(g, !!b.force)) err = 'Waiting for submissions'; else { E.resolve(g, { now, timerEnd: room.timerEnd }); room.timerEnd = null; } }
    else if (t === 'next') { err = E.next(g, now); if (!err && g.phase === 'decide') box(); }
    else if (t === 'timer') { const s = Math.max(0, Math.min(1800, +b.seconds || 0)); room.timerEnd = s ? Math.max(Date.now(), room.timerEnd || 0) + s * 1000 : null; }
    else if (t === 'say') err = E.say(g, 'host', b.text, now);
    else if (t === 'free') { if (E.RIDS.includes(b.role) && !room.solo) delete room.players[b.role]; }
    else err = 'Unknown action';
  } else {
    if (t === 'submit') err = E.submit(g, c.role, b.sub || {}, Date.now());
    else if (t === 'verify') err = E.verify(g, c.role);
    else if (t === 'say') err = E.say(g, c.role, b.text, Date.now());
    else if (t === 'retro') err = E.retro(g, c.role, String(b.pick || ''));
    else if (t === 'unsubmit') err = E.unsubmit(g, c.role);
    else if (t === 'share') { if (!E.share(g, c.role, String(b.clue))) err = 'Could not share that clue now'; }
    else err = 'Unknown action';
  }
  if (err) return err;
  room.events.push({ at: new Date().toISOString(), by: c.host ? 'host' : c.role, type: t, round: g.round });
  broadcast(room);
  if (room.solo) {
    if (g.phase + g.round !== before) Bots.schedule(room, botAct(room));
    if (t === 'submit') Bots.afterSubmit(room, botAct(room));
  }
  return null;
}
const botAct = room => (role, t, b) => apply(room, role ? { role } : { host: true }, t, b || {});

async function api(req, res, parts, q) {
  // POST /api/solo: one human plus four bot crew
  if (parts[0] === 'solo' && req.method === 'POST') {
    const b = await body(req);
    const role = E.RIDS.includes(b.role) ? b.role : 'mgr';
    const room = createRoom(b.seed, b.minutes ?? 8);
    room.solo = true; room.human = role;
    for (const r of E.RIDS) room.players[r] = { name: r === role ? (clean(b.name) || 'You') : Bots.NAMES[r], key: id(), bot: r !== role };
    return json(res, 200, { code: room.code, key: room.players[role].key, role, hostKey: room.hostKey });
  }
  // POST /api/rooms
  if (parts.length === 1 && parts[0] === 'rooms' && req.method === 'POST') {
    const b = await body(req);
    const room = createRoom(b.seed, b.minutes);
    return json(res, 200, { code: room.code, hostKey: room.hostKey });
  }
  const room = rooms.get((parts[1] || '').toUpperCase());
  if (!room) return json(res, 404, { error: 'Room not found. Check the code with your host.' });
  const action = parts[2];

  if (action === 'info' && req.method === 'GET') {
    return json(res, 200, { code: room.code, players: playersPublic(room), phase: room.g.phase, roles: E.ROLES });
  }
  if (action === 'stream' && req.method === 'GET') {
    const c = who(room, q.get('key'));
    if (!c) return json(res, 403, { error: 'Unknown key' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    const client = { res, ...c };
    room.clients.add(client);
    broadcast(room);
    const hb = setInterval(() => { try { res.write(': hb\n\n'); } catch (e) { /* */ } }, 20000);
    req.on('close', () => { clearInterval(hb); room.clients.delete(client); broadcast(room); });
    return;
  }
  if (action === 'join' && req.method === 'POST') {
    const b = await body(req);
    const role = String(b.role || '');
    if (!E.RIDS.includes(role)) return json(res, 400, { error: 'Pick a role' });
    const cur = room.players[role];
    if (cur && cur.key !== b.key) return json(res, 409, { error: 'That role is taken. Ask the host to free it, or pick another.' });
    const name = clean(b.name) || E.ROLES.find(r => r.id === role).short;
    for (const r of E.RIDS) if (r !== role && room.players[r] && room.players[r].key === b.key) delete room.players[r];
    room.players[role] = { name, key: cur ? cur.key : id() };
    broadcast(room);
    return json(res, 200, { key: room.players[role].key, role });
  }
  if (action === 'export' && req.method === 'GET') {
    if (q.get('key') !== room.hostKey) return json(res, 403, { error: 'Host only' });
    if (q.get('format') === 'csv') { res.writeHead(200, { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="north-sea-${room.code}.csv"` }); return res.end(toCSV(room)); }
    const g = room.g;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="north-sea-${room.code}.json"` });
    return res.end(JSON.stringify({ room: room.code, created: room.created, seed: g.seed, trueDeadline: g.D, history: g.history, decisions: g.log, sharedClues: g.board, chat: g.chat || [], score: g.score, final: g.s, events: room.events }, null, 2));
  }
  if (action === 'act' && req.method === 'POST') {
    const b = await body(req);
    let c = who(room, b.key);
    if (!c) return json(res, 403, { error: 'Unknown key' });
    // in solo play the human player also runs the game
    if (room.solo && c.role === room.human && ['start', 'next', 'timer'].includes(String(b.type))) c = { host: true };
    const err = apply(room, c, String(b.type || ''), b);
    if (err) return json(res, 400, { error: err });
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const parts = u.pathname.split('/').filter(Boolean);
  try {
    if (u.pathname === '/healthz') return json(res, 200, { ok: true, rooms: rooms.size });
    if (parts[0] === 'api' && parts[1] === 'solo') return await api(req, res, ['solo'], u.searchParams);
    if (parts[0] === 'api' && parts[1] === 'rooms') return await api(req, res, parts.slice(1), u.searchParams);
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    serveStatic(req, res, u.pathname);
  } catch (e) {
    json(res, 400, { error: 'Bad request' });
  }
});

setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) if (now - r.touched > ROOM_TTL_MS && r.clients.size === 0) { Bots.clear(r); rooms.delete(code); }
}, 10 * 60 * 1000).unref();

if (require.main === module) server.listen(PORT, () => console.log(`North Sea Emergency running on http://localhost:${PORT}`));
module.exports = { server, rooms };
