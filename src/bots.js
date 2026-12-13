'use strict';
// Bot crew for solo play. Bots chat, share (or hold back) clues and submit sensible but imperfect orders.
const E = require('./engine');

const NAMES = { mgr: 'Ingrid (bot)', saf: 'Tomas (bot)', eng: 'Kofi (bot)', mar: 'Lena (bot)', wx: 'Ravi (bot)' };

// Sensible default plan per level: [team vote, {role: choice}]
const PLAN = {
  1: ['p2', { mgr: 'b', saf: 'c', eng: 'c', mar: 'c', wx: 'a' }],
  2: ['C', { mgr: 'b', saf: 'a', eng: 'c', mar: 'a', wx: 'a' }],
  3: ['r2', { mgr: 'b', saf: 'a', eng: 'a', mar: 'a', wx: 'a' }],
  4: ['s', { mgr: 'a', saf: 'a', eng: 'a', mar: 'a', wx: 'a' }],
  5: ['u', { mgr: 'a', saf: 'a', eng: 'a', mar: 'a', wx: 'a' }],
};

const LINES = {
  1: { mgr: ['We need to sail fast, but not empty-handed. What does everyone need loaded?', 'Keep an eye on spending, HQ is watching the budget.'],
    saf: ['I want survival suits aboard before we sail. Cold water kills fast.', 'Twelve injured on the rig. We need medical stock.'],
    eng: ['Fuel is low. I would like a top-up and some spares before we go.', 'Give me an hour or two to load parts, it will save time later.'],
    mar: ['I can reserve the helicopter now, it gets harder later.', 'Booking staging fuel at the island base means more flights later.'],
    wx: ['The forecast looks bad. I am still checking my model run.', 'Storm Ingrid is moving faster than the bulletin says, I think.'] },
  2: { mgr: ['Which route? I do not want to push the ship too hard.', 'Let us not take crazy risks in this sea.'],
    saf: ['Get the crew below deck and rotate watches. Fatigue will hurt us later.', 'Anyone feeling sick, say so now.'],
    eng: ['Please do not ask me for full speed. The engine will not like it.', 'Moderate or reduced RPM, I am watching temperatures.'],
    mar: ['If Weather gives me the storm track I can route around the worst of it.', 'East looks like a fair compromise to me.'],
    wx: ['I can share the storm track, it should help routing.', 'The worst cells are on the direct line.'] },
  3: { mgr: ['How long will repairs take? Every hour counts now.', 'Do we rest the crew or push on?'],
    saf: ['I want a proper fitness check. Some of us are hurt.', 'If anyone is below par, let us use relief crew, not heroics.'],
    eng: ['I will run a full diagnostic. I do not trust that cooling pump.', 'Comprehensive repair is the sensible middle ground.'],
    mar: ['I can book two relief crew at the berth.', 'Berth is arranged.'],
    wx: ['The helicopter window is closing earlier than people think.', 'We should not stay here too long.'] },
  4: { mgr: ['On the satellite phone with the rescue authority. Typing only.', 'Authority says they can coordinate both incidents.'],
    saf: ['Six people in the water risk. We cannot ignore them.', 'I will triage the fishermen whatever we choose.'],
    eng: ['Fuel is fine but let us not waste it.', 'Capping speed keeps fuel for the return.'],
    mar: ['There is a supply ship nearby. I can confirm it.', 'Standing by with comms might be enough.'],
    wx: ['I will set up a comms relay for the radio shadow.', 'Contact will drop out there without a relay.'] },
  5: { mgr: ['Last push. Let us get everyone off that rig safely.', 'Approve outside support if it helps.'],
    saf: ['Burns cases go first. Headcount at every landing.', 'Nobody gets left behind in the paperwork.'],
    eng: ['Staging crew is ready to refuel fast.', 'We can support eight sorties.'],
    mar: ['Complete round trips only. No one flies past the window.', 'Scheduling now.'],
    wx: ['I will call the real window. Do not plan on hour 22.', 'The front is close. Watch my call.'] },
};

function rnd(room) { room._r = (room._r * 9301 + 49297) % 233280; return room._r / 233280; }

function later(room, ms, fn) {
  const id = setTimeout(() => { room.botTimers.delete(id); try { fn(); } catch (e) { /* ignore */ } }, ms);
  room.botTimers.add(id);
}
function clear(room) { for (const t of room.botTimers) clearTimeout(t); room.botTimers.clear(); }

function botSub(room, role) {
  const g = room.g, n = g.round, R = E.ROUNDS[n];
  const [vote, ch] = PLAN[n];
  let v = vote, c = ch[role];
  if (rnd(room) < 0.25) v = R.team[Math.floor(rnd(room) * R.team.length)].id;
  if (rnd(room) < 0.2) { const o = R.roles[role].opts; c = o[Math.floor(rnd(room) * o.length)].id; }
  const sub = { vote: v, choice: c, conf: 2 + Math.floor(rnd(room) * 4) };
  const view = E.roleView(g, role);
  if (view.needsFit) sub.fit = g.s.relief > 0 ? 'relief' : 'down';
  if (view.isCaptain) {
    const tally = {}; Object.values(g.subs).forEach(s => { tally[s.vote] = (tally[s.vote] || 0) + 1; });
    tally[v] = (tally[v] || 0) + 1;
    sub.final = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
  }
  return sub;
}

// Called whenever the room changes phase. `act` applies an action and broadcasts.
function schedule(room, act) {
  if (!room.solo) return;
  clear(room);
  const g = room.g, human = room.human;
  const bots = E.RIDS.filter(r => r !== human);
  if (g.phase === 'decide') {
    const n = g.round;
    bots.forEach((role, i) => {
      const lines = LINES[n][role];
      later(room, 2500 + i * 2200 + rnd(room) * 2000, () => act(role, 'say', { text: lines[0] }));
      // share clues, sometimes holding them back
      E.CLUES.filter(c => c.role === role && !c.rumour && (!c.from || n >= c.from) && g.shared[c.id] == null).forEach(c => {
        const keen = c.by <= n + 1 ? 0.65 : 0.3;
        if (rnd(room) < keen) later(room, 6000 + rnd(room) * 9000, () => { if (g.shared[c.id] == null) { act(role, 'share', { clue: c.id }); act(role, 'say', { text: `Posted to the board: ${c.title}.` }); } });
      });
      if (role === 'saf' && n === 3 && rnd(room) < 0.5) later(room, 9000, () => act(role, 'share', { clue: 'saf_rumour' }));
      if (lines[1] && rnd(room) < 0.6) later(room, 14000 + rnd(room) * 8000, () => act(role, 'say', { text: lines[1] }));
      const capt = E.captain(n) === role;
      const submit = () => { if (g.phase === 'decide' && g.round === n && !g.subs[role]) act(role, 'submit', { sub: botSub(room, role) }); };
      if (capt) {
        // the bot captain waits for the human's vote, up to the time-box
        const wait = () => { if (g.phase !== 'decide' || g.round !== n) return; if (g.subs[human] || (room.timerEnd && Date.now() > room.timerEnd)) { act(role, 'say', { text: 'Thanks all. Making the call now.' }); submit(); } else later(room, 1500, wait); };
        later(room, 12000, wait);
      } else later(room, 16000 + i * 3000 + rnd(room) * 6000, submit);
    });
    // a missed time-box still resolves the level
    const tick = () => { if (g.phase !== 'decide') return; if (room.timerEnd && Date.now() > room.timerEnd + 1000) act(null, 'resolve', { force: true }); else later(room, 2000, tick); };
    later(room, 3000, tick);
  } else if (g.phase === 'outcome' && g.round < 5) {
    bots.forEach((role, i) => later(room, 1500 + i * 900, () => { const p = E.RETRO[Math.floor(rnd(room) * E.RETRO.length)].id; act(role, 'retro', { pick: p }); }));
  }
}

// After any submission in a solo room, resolve automatically once everyone is in.
function afterSubmit(room, act) {
  if (!room.solo) return;
  const g = room.g;
  if (g.phase === 'decide' && E.canResolve(g, false)) later(room, 1800, () => { if (E.canResolve(g, false)) act(null, 'resolve', {}); });
}

module.exports = { NAMES, schedule, afterSubmit, clear };
