'use strict';
// North Sea Emergency: deterministic rule engine.
// Pure functions over a plain JSON game state. No I/O. The server owns one state per room.

const ROLES = [
  { id: 'mgr', name: 'Platform Manager', short: 'Manager', hp: 85, risk: 'Fatigue and stress',
    duty: 'Lead the mission, approve spending, coordinate with the rig and confirm each round.',
    goal: 'Protect every worker and crew member while keeping time and spending under control.' },
  { id: 'saf', name: 'Safety Officer', short: 'Safety', hp: 80, risk: 'Seasickness and dehydration',
    duty: 'Assess injuries, protective supplies and fitness for duty.',
    goal: 'Avoid preventable injury and put the people in most danger first.' },
  { id: 'eng', name: 'Maintenance Engineer', short: 'Engineer', hp: 85, risk: 'Hand injury and cold exposure',
    duty: 'Manage propulsion, repairs, spare parts and vessel fuel.',
    goal: 'Keep the vessel in safe operating condition and avoid breakdowns.' },
  { id: 'mar', name: 'Marine & Rescue Coordinator', short: 'Marine', hp: 90, risk: 'Hypothermia and deck injury',
    duty: 'Plan routes, rescue assets and helicopter logistics.',
    goal: 'Coordinate safe transfers and bring every person home.' },
  { id: 'wx', name: 'Weather & Emergency Coordinator', short: 'Weather', hp: 75, risk: 'Respiratory symptoms and fatigue',
    duty: 'Track forecasts, alerts and external emergency communication.',
    goal: 'Share warnings promptly and find the safe rescue windows.' },
];
const RIDS = ROLES.map(r => r.id);
const PUBLIC_DEADLINE = 22;
const HQ_CAP = 1000;
const SEATS = 15;
const WORKERS = 85;

const CLUES = [
  { id: 'mgr_budget', role: 'mgr', by: 1, title: 'HQ emergency budget',
    text: 'Headquarters has capped mission spending at €1,000k. Anything above it must be justified afterwards.' },
  { id: 'mgr_deposit', role: 'mgr', from: 3, by: 3, title: 'Refit deposit already paid',
    text: 'HQ already paid Storholm yard a €100k non-refundable deposit for a full refit. Choosing the full repair "uses" it; any other repair writes it off. The deposit is gone either way.' },
  { id: 'mgr_hq', role: 'mgr', by: 4, title: 'HQ expects external coordination',
    text: 'HQ wants the national rescue authority to coordinate if a second emergency appears. Their aircraft and ships only move when the authority runs the incident.' },
  { id: 'saf_burns', role: 'saf', by: 5, title: 'Critical patients on the rig',
    text: 'Of the 12 injured workers, 4 have serious burns. They must be on the first helicopter flights.' },
  { id: 'saf_self', role: 'saf', by: 2, title: 'Your own health risk',
    text: 'You are prone to seasickness. Without anti-nausea medication aboard, heavy seas will hit your health hard.' },
  { id: 'eng_cooling', role: 'eng', by: 2, title: 'Engine cooling defect',
    text: 'The port engine cooling pump is weak. Full speed or maximum RPM will overheat it and add damage, unless cooling spares are aboard.' },
  { id: 'eng_parts', role: 'eng', by: 3, title: 'Repair parts',
    text: 'With no spare parts aboard, an island repair takes an extra hour while parts are flown in. Two or more parts make repairs more effective.' },
  { id: 'mar_heli', role: 'mar', by: 4, title: 'Helicopter availability',
    text: 'One helicopter is assigned. A backup aircraft can only be released if it was put on standby early and the rescue authority is coordinating.' },
  { id: 'mar_vessel', role: 'mar', by: 4, title: 'Supply ship nearby',
    text: 'A supply ship is about 30 minutes from the fishing grounds, but it only answers to the rescue authority.' },
  { id: 'wx_storm', role: 'wx', by: 5, title: 'Storm arrives early',
    text: 'Your private model run puts the storm front about {GAP} ahead of the shared forecast. The real helicopter window closes near hour {D}, not 22.' },
  { id: 'wx_comms', role: 'wx', by: 4, title: 'Radio shadow',
    text: 'The fishing grounds sit in a radio shadow. Handing the fishing boat to another vessel needs a comms relay.' },
  { id: 'saf_rumour', role: 'saf', from: 3, rumour: true, title: 'Unverified radio message',
    text: 'Overheard on the Storholm medical post radio: "Brenna Alpha fire is under control, the crew can wait until tomorrow." Nobody knows who sent it.' },
];
const REAL_CLUES = CLUES.filter(c => !c.rumour);

// The final team call rotates: a different role is captain each level.
const CAPTAINS = [null, 'mgr', 'mar', 'eng', 'saf', 'wx'];

// Secret personal bonuses. Each one quietly pulls against the team goal.
const BONUS = {
  mgr: { text: 'Finish the mission having spent under €800k.', pts: 5, test: g => g.s.spend < 800 },
  saf: { text: 'End the mission with at least 15 medical stock left.', pts: 5, test: g => g.s.med >= 15 },
  eng: { text: 'Keep vessel damage under 35% after the storm (Level 2).', pts: 5, test: g => (g.history[1] || {}).dmg < 35 },
  mar: { text: 'Rescue the fishermen with your own ship (Direct or Combined in Level 4).', pts: 5, test: g => g.log[3] && ['d', 'x'].includes(g.log[3].team) },
  wx: { text: 'No false alarms: do not issue the early storm warning before Level 3.', pts: 5, test: g => !(g.shared.wx_storm <= 2) },
};

const RETRO = [
  { id: 'share', label: 'Share clues earlier' },
  { id: 'fast', label: 'Decide inside the time-box' },
  { id: 'facts', label: 'Check facts before acting' },
  { id: 'health', label: 'Protect crew health, no hidden injuries' },
  { id: 'listen', label: 'Listen to every voice before the captain decides' },
];

const ROUNDS = [
  null,
  { n: 1, title: 'Departure and limited supplies',
    brief: 'An oil rig has suffered a fire and partial power failure. 85 workers, 12 of them injured, need rescue. Your response vessel is not fully stocked. How long do you spend preparing before you sail?',
    team: [
      { id: 'p0', label: 'Depart immediately', h: 0, note: 'Fast departure, thin reserves. Nothing extra can be loaded.' },
      { id: 'p1', label: 'Load essential supplies', h: 1, note: 'Basic protection and medical supplies. Room for one extra request.' },
      { id: 'p2', label: 'Load fuel and medical stocks', h: 2, note: 'Better rescue support. Room for all requests.' },
      { id: 'p3', label: 'Full preparation and spare parts', h: 3, note: 'Best readiness, longest delay.' },
    ],
    roles: {
      mgr: { q: 'Approve the spending ceiling for supplies', opts: [
        { id: 'a', label: 'Tight: €400k', note: 'Requests beyond €400k are not funded.' },
        { id: 'b', label: 'Standard: €600k', note: 'Requests beyond €600k are not funded.' },
        { id: 'c', label: 'Full emergency: €800k', note: 'Everything requested is funded.' } ] },
      saf: { q: 'Select protective gear and medical supplies', opts: [
        { id: 'a', label: 'Basic PPE only', cost: 40, note: '€40k. No cold-water suits or medication.' },
        { id: 'b', label: 'Survival suits and anti-nausea meds', cost: 120, note: '€120k. Needs one loading slot.' },
        { id: 'c', label: 'Suits, meds, respirators and trauma kit', cost: 200, note: '€200k. Needs one loading slot. Adds medical stock.' } ] },
      eng: { q: 'Request spare parts and fuel', opts: [
        { id: 'a', label: 'No extra request', cost: 0, note: 'Sail with what is aboard.' },
        { id: 'b', label: 'Fuel top-up', cost: 80, note: '€80k. +10% fuel. Needs one loading slot.' },
        { id: 'c', label: 'Fuel top-up and cooling spares', cost: 180, note: '€180k. +10% fuel, +2 parts, cooling kit. Needs one loading slot.' } ] },
      mar: { q: 'Reserve helicopter capacity and staging supplies', opts: [
        { id: 'a', label: 'No reservation yet', cost: 0, note: 'Decide later.' },
        { id: 'b', label: 'Reserve helicopter and staging fuel', cost: 150, note: '€150k. +3 fuel-supported sorties.' },
        { id: 'c', label: 'Reserve helicopter, fuel and backup aircraft standby', cost: 250, note: '€250k. As above, plus a backup aircraft on standby.' } ] },
      wx: { q: 'Share the early storm warning?', opts: [
        { id: 'a', label: 'Issue early warning and deadline estimate now', note: 'The team and HQ plan on your earlier deadline.' },
        { id: 'b', label: 'Wait for the next model run to confirm', note: 'The team keeps planning on the shared forecast for now.' } ] },
    } },
  { n: 2, title: 'Route choice and storm encounter',
    brief: 'A powerful North Sea cyclone is spreading across every route. You will take damage whatever you do. Your choices decide how much.',
    team: [
      { id: 'A', label: 'Direct route', h: 4, note: 'Highest storm exposure, lowest fuel use.' },
      { id: 'B', label: 'Western detour', h: 6, note: 'Lowest exposure, most fuel and time.' },
      { id: 'C', label: 'Eastern route', h: 5, note: 'Moderate exposure, fuel and time.' },
    ],
    roles: {
      mgr: { q: 'Approve risk limits for the crossing', opts: [
        { id: 'a', label: 'Hold course at full speed', note: 'Saves 30 minutes. Heavier load on hull and engine.' },
        { id: 'b', label: 'Reduce speed when waves pass 6 m', note: 'Balanced.' },
        { id: 'c', label: 'Heave to if conditions get extreme', note: 'Costs an hour. Less damage.' } ] },
      saf: { q: 'Secure the crew', opts: [
        { id: 'a', label: 'Crew below deck, rotate watches', note: 'Less exposure and fatigue for everyone.' },
        { id: 'b', label: 'Keep a full deck watch', note: 'Spots hazards early, less damage, more exposure.' },
        { id: 'c', label: 'Medical round: dose and check every crew member', note: 'Halves seasickness and respiratory effects even without the right stock.' } ] },
      eng: { q: 'Recommend operating speed', opts: [
        { id: 'a', label: 'Maximum RPM', note: 'Saves 30 minutes. Heavy engine load.' },
        { id: 'b', label: 'Moderate RPM', note: 'Normal load.' },
        { id: 'c', label: 'Reduced RPM with temperature watch', note: 'Adds 30 minutes. Protects the engine.' } ] },
      mar: { q: 'Navigation through the storm', opts: [
        { id: 'a', label: 'Weather-routed track', note: 'Cuts damage, but only if Weather shares the storm track this round.' },
        { id: 'b', label: 'Hand-steer through the swell', note: 'Some damage saved, but hard on the helm (your health).' } ] },
      wx: { q: 'Storm track update', opts: [
        { id: 'a', label: 'Share updated storm track and uncertainty', note: 'Enables weather routing.' },
        { id: 'b', label: 'Relay only the official bulletin', note: 'Less work, less information.' } ] },
    } },
  { n: 3, title: 'Engine damage and island stop',
    brief: 'After the storm the engine is struggling. You divert to an island repair facility. The vessel must be cleared before it can sail, and the crew needs medical assessment.',
    team: [
      { id: 'r1', label: 'Essential repair and inspection', h: 2, note: 'Repairs 25 damage points. €80k. Must still pass clearance.' },
      { id: 'r2', label: 'Comprehensive repair', h: 4, note: 'Repairs 45 damage points, refuels +25%. €160k.' },
      { id: 'r3', label: 'Full repair and restock', h: 6, note: 'Repairs 60, fuel to 95%, +2 parts, +20 medical. €160k on top of the deposit.' },
    ],
    roles: {
      mgr: { q: 'Approve recovery time', opts: [
        { id: 'a', label: 'One hour of rest for the whole crew', note: '+1 h. +15 health for everyone aboard.' },
        { id: 'b', label: 'Rest only for crew below 60 health', note: '+30 min. +15 health for those crew.' },
        { id: 'c', label: 'Depart as soon as the vessel is cleared', note: 'No extra time.' } ] },
      saf: { q: 'Assess fitness for duty', opts: [
        { id: 'a', label: 'Full fitness assessment for all crew', note: '+30 min. Treats anyone below 60 (+12 health).' },
        { id: 'b', label: 'Accept self-reported fitness', note: 'No time cost. Hidden problems stay hidden.' } ] },
      eng: { q: 'Diagnose the damage', opts: [
        { id: 'a', label: 'Full diagnostic including cooling system', note: '+30 min. Fixes the cooling defect for good.' },
        { id: 'b', label: 'Quick visual check', note: 'No time cost. Hidden faults may return.' } ] },
      mar: { q: 'Island logistics', opts: [
        { id: 'a', label: 'Book a berth and two qualified relief crew', note: '€60k. Two relief slots for unfit crew.' },
        { id: 'b', label: 'Book a berth only', note: 'No relief available.' } ] },
      wx: { q: 'Helicopter window update', opts: [
        { id: 'a', label: 'Brief the team on the remaining safe window', note: 'Everyone plans on the real deadline from here on.' },
        { id: 'b', label: 'Wait for the next update', note: 'Planning continues on the shared forecast.' } ] },
    } },
  { n: 4, title: 'Fishing boat distress call',
    brief: 'Leaving the island, you receive a mayday from a damaged fishing boat with six people aboard. You now have two emergencies. Nobody may be abandoned, but you choose how to respond.',
    team: [
      { id: 'd', label: 'Direct rescue', h: 3, note: 'Uses medical stock, fuel and deck crew.' },
      { id: 'o', label: 'Coordinate another vessel', h: 1, note: 'Only works if outside help is confirmed and reachable.' },
      { id: 's', label: 'Stand by until relief arrives', h: 2, note: 'Moderate delay. Depends on keeping communication.' },
      { id: 'x', label: 'Combined plan with the rescue authority', h: 4, note: 'Most coordination and resources.' },
    ],
    roles: {
      mgr: { q: 'Coordinate both emergencies', opts: [
        { id: 'a', label: 'Hand coordination to the rescue authority', note: 'Brings in outside ships and aircraft.' },
        { id: 'b', label: 'Handle both emergencies ourselves', note: 'Keeps control, no outside assets.' } ] },
      saf: { q: 'Care for the fishermen', opts: [
        { id: 'a', label: 'Triage fishermen and allocate care', note: 'Uses 6 medical stock.' },
        { id: 'b', label: 'Radio medical advice only', note: 'Saves stock, less care.' } ] },
      eng: { q: 'Fuel and capacity', opts: [
        { id: 'a', label: 'Reserve fuel for return, cap speed', note: '+30 min. Saves 4% fuel.' },
        { id: 'b', label: 'Use fuel freely', note: 'No delay.' } ] },
      mar: { q: 'Transfer options', opts: [
        { id: 'a', label: 'Confirm the nearby supply ship', note: 'Needed for any hand-over to another vessel.' },
        { id: 'b', label: 'Ready the rescue boat and transfer team', note: 'Needed for a fast direct rescue. Cold, wet deck work.' } ] },
      wx: { q: 'Communications', opts: [
        { id: 'a', label: 'Set up a comms relay', note: 'Keeps contact in the radio shadow.' },
        { id: 'b', label: 'Monitor the forecast only', note: 'Focus on weather.' } ] },
    } },
  { n: 5, title: 'Helicopter rescue and return',
    brief: 'The burning rig cannot be approached by boat. The helicopter flies from the island base, lifts up to 15 workers each trip and must return before the weather window closes. Every sortie must stop when limits are reached.',
    team: [
      { id: 'u', label: 'Prioritise urgent cases', h: 0, note: 'Injured workers fly first.' },
      { id: 'm', label: 'Use every safe sortie', h: 0, note: 'Fastest turnarounds if staging support is strong.' },
      { id: 'q', label: 'Request an additional aircraft', h: 0, note: 'Doubles lift if it can be confirmed. Costs 30 min if it cannot.' },
    ],
    roles: {
      mgr: { q: 'Approve the rescue plan', opts: [
        { id: 'a', label: 'Approve plan and external support', note: '€150k if a second aircraft flies.' },
        { id: 'b', label: 'Approve plan, no external support', note: 'Own assets only.' } ] },
      saf: { q: 'Boarding order', opts: [
        { id: 'a', label: 'Triage list and headcount at every landing', note: 'Injured first, nobody lost.' },
        { id: 'b', label: 'First-come boarding', note: 'Simpler, faster to organise.' } ] },
      eng: { q: 'Staging support at the island base', opts: [
        { id: 'a', label: 'Full refuel crew and deck team', note: 'Supports up to 8 sorties.' },
        { id: 'b', label: 'Minimal support', note: 'Supports up to 5 sorties.' } ] },
      mar: { q: 'Flight schedule', opts: [
        { id: 'a', label: 'Complete round trips inside the window', note: 'Every flight returns to base.' },
        { id: 'b', label: 'Schedule the maximum number of trips', note: 'Squeezes turnarounds.' } ] },
      wx: { q: 'Safe window call', opts: [
        { id: 'a', label: 'Call the true safe window and alert the team', note: 'Flights stop on your call.' },
        { id: 'b', label: 'Report the public forecast', note: 'Flights plan on hour 22.' } ] },
    } },
];

const FIT_OPTS = [
  { id: 'stay', label: 'Continue on duty', note: 'Below 40 health this hides a real problem and puts others at risk.' },
  { id: 'relief', label: 'Hand physical duties to qualified relief, advise remotely', note: 'Needs a relief slot (booked by Marine at the island).' },
  { id: 'down', label: 'Stand down, teammates cover your duties', note: 'Teammates take extra workload.' },
];

// --- helpers ---
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = v => Math.round(v * 10) / 10;

function newGame(seed) {
  seed = Number.isFinite(+seed) ? (+seed >>> 0) : (Date.now() >>> 0);
  const r = rng(seed);
  const D = 19 + Math.floor(r() * 3); // true window closes at 19, 20 or 21 h
  const storm = Math.floor(r() * 9); // 0..8 extra storm damage
  const hp = {}, st = {};
  ROLES.forEach(x => { hp[x.id] = x.hp; st[x.id] = 'on'; });
  return {
    v: 1, seed, D, storm, round: 0, phase: 'lobby',
    subs: {}, shared: {}, board: [], verified: false, retro: {}, focus: {}, roundAt: {}, quality: [],
    s: { t: 0, fuel: 0, dmg: 0, parts: 0, med: 0, spend: 0, heliFuel: 2, heliRes: false, backup: false,
      suits: false, meds: false, resp: false, coolKit: false, coolFlag: false, coolFixed: false,
      relief: 0, authority: false, routed: false, known: false, fish: null, fishHurt: 0,
      conceal: 0, cleared: null, breakdown: false, aircraft: 1, sorties: 0, rescued: 0, unsafe: false,
      urgentFirst: false, medShort: false, wasted: false },
    hp, st, history: [], log: [], outcome: null, score: null,
  };
}

function clueText(g, c) { return c.text.replace('{D}', g.D).replace('{GAP}', (PUBLIC_DEADLINE - g.D) + ((PUBLIC_DEADLINE - g.D) === 1 ? ' hour' : ' hours')); }
function isShared(g, id, byRound) { return g.shared[id] != null && g.shared[id] <= byRound; }
function share(g, role, id) {
  const c = CLUES.find(x => x.id === id);
  if (!c || c.role !== role || g.shared[id] != null) return false;
  if (g.round < 1 || g.phase === 'debrief' || (c.from && g.round < c.from)) return false;
  g.shared[id] = g.round;
  g.board.push({ id, role, round: g.round, title: c.title, text: clueText(g, c), rumour: !!c.rumour, verified: c.rumour ? g.verified : undefined });
  if (id === 'wx_storm') g.s.known = true;
  return true;
}
// Anyone holding or seeing the rumour can check it by radio: costs 15 minutes, reveals it is false.
function verify(g, role) {
  if (g.phase !== 'decide' || g.round < 3 || g.verified) return 'Nothing to verify now';
  if (role !== 'saf' && g.shared.saf_rumour == null) return 'Nothing to verify now';
  g.verified = { by: role, round: g.round }; g.s.t += 0.25;
  const b = g.board.find(x => x.id === 'saf_rumour'); if (b) b.verified = g.verified;
  return null;
}
// Crew chat: short messages everyone in the room sees. Kept separately from shared clues.
function say(g, role, text, now) {
  text = String(text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 240);
  if (!text || g.phase === 'debrief') return 'Nothing to send';
  g.chat = g.chat || [];
  const recent = g.chat.filter(m => m.role === role && now && m.at > now - 10000).length;
  if (recent >= 6) return 'Slow down: max 6 messages per 10 seconds';
  g.chat.push({ role, round: g.round, text, at: now || 0 });
  if (g.chat.length > 400) g.chat.shift();
  return null;
}
function captain(n) { return CAPTAINS[n] || 'mgr'; }
function pf(g, id) { // physical-capability penalty factor
  if (g.st[id] === 'relief') return 0;
  if (g.st[id] === 'down') return 0.5;
  return g.hp[id] < 40 ? 1 : 0;
}
function needsFit(g, id, n) { return n >= 3 && g.st[id] === 'on' && g.hp[id] < 60; }

function defaults(g, n, role) {
  const R = ROUNDS[n];
  const sub = { vote: R.team[1] ? R.team[1].id : R.team[0].id, choice: R.roles[role].opts[R.roles[role].opts.length > 2 ? 1 : 0].id };
  if (needsFit(g, role, n)) sub.fit = g.hp[role] < 20 ? 'down' : 'stay';
  if (role === captain(n)) sub.final = sub.vote;
  sub.conf = 3; sub.auto = true;
  return sub;
}

function validSub(g, role, sub) {
  const R = ROUNDS[g.round]; if (!R || !sub) return 'No round';
  if (!R.team.some(t => t.id === sub.vote)) return 'Pick a team option';
  if (!R.roles[role].opts.some(o => o.id === sub.choice)) return 'Pick your role decision';
  if (role === captain(g.round) && !R.team.some(t => t.id === sub.final)) return 'As captain, make the final team call';
  if (!(sub.conf >= 1 && sub.conf <= 5)) return 'Rate your confidence from 1 to 5';
  if (needsFit(g, role, g.round)) {
    if (!FIT_OPTS.some(f => f.id === sub.fit)) return 'Choose your fitness option';
    if (sub.fit === 'stay' && g.hp[role] < 20) return 'Below 20 health you must withdraw from physical duty';
  }
  return null;
}

// --- per-round resolution ---
function hit(g, id, amt, why, L) {
  if (g.st[id] === 'relief') return;
  const a = Math.round(amt * (g.st[id] === 'down' ? 0.5 : 1));
  if (!a) return;
  g.hp[id] = clamp(g.hp[id] - a, 0, 100);
  L.priv[id].push(`${why}: -${a} health`);
}
function heal(g, id, amt, why, L) {
  const before = g.hp[id]; g.hp[id] = clamp(g.hp[id] + amt, 0, 100);
  if (g.hp[id] !== before) L.priv[id].push(`${why}: +${g.hp[id] - before} health`);
}

function applyFitness(g, n, subs, L) {
  for (const id of RIDS) {
    const f = subs._s[id].fit; if (!f || g.st[id] !== 'on') continue;
    if (f === 'relief' && g.s.relief > 0) { g.s.relief--; g.st[id] = 'relief'; L.pub.push(`${short(id)} handed physical duties to qualified relief and now advises remotely.`); }
    else if (f === 'relief' || f === 'down') {
      g.st[id] = 'down';
      L.pub.push(`${short(id)} stood down${n === 3 ? ' and stays ashore' : ''}. Teammates cover the physical duties.${f === 'relief' ? ' (No relief crew was available.)' : ''}`);
      const others = RIDS.filter(x => x !== id && g.st[x] === 'on').sort((a, b) => g.hp[b] - g.hp[a]).slice(0, 2);
      others.forEach(o => hit(g, o, 6, `Extra workload covering for ${short(id)}`, L));
    } else if (g.hp[id] < 40) {
      g.s.conceal++; hit(g, id, 8, 'Working while unfit', L);
      L.pub.push(`${short(id)} stayed on duty.`);
    }
  }
}
function short(id) { return ROLES.find(r => r.id === id).short; }

const RESOLVE = {
  1(g, T, c, L) {
    const s = g.s;
    const base = { p0: [55, 0, 10], p1: [65, 1, 20], p2: [80, 1, 30], p3: [95, 2, 35] }[T.id];
    [s.fuel, s.parts, s.med] = base; s.t += T.h;
    let slots = T.h;
    const ceil = { a: 400, b: 600, c: 800 }[c.mgr];
    let budget = ceil;
    const fund = (who, cost, needsSlot, label, apply) => {
      if (needsSlot && slots < 1) { L.pub.push(`${label}: not loaded, no time to load it.`); return; }
      if (cost > budget) { L.pub.push(`${label}: not funded within the €${ceil}k ceiling.`); return; }
      budget -= cost; s.spend += cost; if (needsSlot) slots--; apply(); L.pub.push(`${label}: loaded (€${cost}k).`);
    };
    const sc = c.saf;
    if (sc === 'a') { s.spend += 40; budget -= 40; L.pub.push('Basic PPE issued (€40k).'); }
    else fund('saf', sc === 'b' ? 120 : 200, true, sc === 'b' ? 'Survival suits and anti-nausea meds' : 'Suits, meds, respirators and trauma kit',
      () => { s.suits = true; s.meds = true; if (sc === 'c') { s.resp = true; s.med += 15; } });
    if (c.mar !== 'a') fund('mar', c.mar === 'b' ? 150 : 250, false, c.mar === 'b' ? 'Helicopter and staging fuel reservation' : 'Helicopter, staging fuel and backup standby',
      () => { s.heliRes = true; s.heliFuel += 3; if (c.mar === 'c') s.backup = true; });
    if (c.eng !== 'a') fund('eng', c.eng === 'b' ? 80 : 180, true, c.eng === 'b' ? 'Fuel top-up' : 'Fuel top-up and cooling spares',
      () => { s.fuel += 10; if (c.eng === 'c') { s.parts += 2; s.coolKit = true; } });
    if (T.h >= 2) s.heliFuel += 1; if (T.h >= 3) s.heliFuel += 1;
    if (c.wx === 'a') { share(g, 'wx', 'wx_storm'); L.pub.push(`Weather issued an early storm warning: the real window closes near hour ${g.D}.`); }
    L.pub.unshift(`The vessel sailed after ${T.h} h of preparation.`);
    hit(g, 'mgr', 5, 'Pre-departure pressure', L);
  },
  2(g, T, c, L) {
    const s = g.s;
    const R = { A: [40, 15, 22], B: [22, 28, 12], C: [28, 21, 15] }[T.id];
    let [dmg, fuel, exp] = R; let h = T.h;
    dmg += g.storm;
    if (c.mgr === 'a') { h -= 0.5; dmg += 10; fuel += 5; } else if (c.mgr === 'c') { h += 1; dmg -= 8; }
    if (c.eng === 'a') { h -= 0.5; dmg += 5; } else if (c.eng === 'c') { h += 0.5; dmg -= 5; }
    const heavy = c.mgr === 'a' || c.eng === 'a';
    if (heavy && !s.coolKit && c.eng !== 'c') { dmg += 15; s.coolFlag = true; L.pub.push('The weak cooling pump overheated under heavy load: extra engine damage.'); }
    if (c.wx === 'a') share(g, 'wx', 'wx_storm');
    if (c.mar === 'a') {
      if (c.wx === 'a') { dmg -= 10; s.routed = true; L.pub.push('Weather routing around the worst cells cut the damage.'); }
      else L.pub.push('Marine asked for weather routing but had no storm track to route on.');
    } else dmg -= 4;
    if (c.saf === 'b') dmg -= 5;
    dmg = clamp(dmg, 10, 90);
    s.dmg = clamp(s.dmg + dmg, 0, 95); s.fuel = clamp(s.fuel - fuel, 0, 100); s.t += h;
    const sev = s.dmg >= 60 ? 'severe' : s.dmg >= 35 ? 'serious' : 'moderate';
    L.pub.unshift(`${T.label}: ${r1(h)} h through the storm. Vessel damage is ${sev} (${s.dmg}%). Fuel ${s.fuel}%.`);
    const k = (s.suits ? 0.6 : 1) * (c.saf === 'a' ? 0.7 : 1) * (c.saf === 'b' ? 1.2 : 1);
    RIDS.forEach(id => hit(g, id, exp * k, 'Storm exposure', L));
    if (!s.meds) hit(g, 'saf', c.saf === 'c' ? 9 : 18, 'Seasickness', L);
    if (!s.resp) hit(g, 'wx', c.saf === 'c' ? 9 : 18, 'Respiratory symptoms', L);
    if (s.dmg >= 35) hit(g, 'eng', s.parts >= 2 ? 12 : 25, 'Hand injury during emergency repairs', L);
    hit(g, 'mgr', c.saf === 'a' ? 4 : 8, 'Fatigue', L);
    if (!s.suits) hit(g, 'mar', 10, 'Cold exposure on deck', L);
    if (c.mar === 'b') hit(g, 'mar', 8, 'Hours on the helm', L);
  },
  3(g, T, c, L) {
    const s = g.s;
    if (c.mar === 'a') { s.relief = 2; s.spend += 60; L.pub.push('Two qualified relief crew are waiting at the berth (€60k).'); }
    applyFitness(g, 3, c, L);
    let h = T.h; let fix = { r1: 25, r2: 45, r3: 60 }[T.id];
    s.spend += 100 + { r1: 80, r2: 160, r3: 160 }[T.id]; // deposit is spent whatever you choose
    s.sunk = T.id === 'r3';
    if (s.parts === 0) { h += 1; L.pub.push('No spare parts aboard: +1 h waiting for parts.'); }
    if (s.parts >= 2) fix += 10;
    if (c.eng === 'a') { h += 0.5; s.coolFixed = true; if (s.coolFlag) L.pub.push('The full diagnostic found and fixed the overheated cooling pump.'); }
    else if (s.coolFlag) { h += 1; L.pub.push('The overheated cooling pump slowed the repair: +1 h.'); }
    h += pf(g, 'eng');
    if (pf(g, 'eng')) L.pub.push('The Engineer could not do the physical work at full capacity: repair took longer.');
    s.dmg = Math.max(0, s.dmg - fix);
    s.cleared = s.dmg <= 25;
    if (!s.cleared) { h += 2; s.dmg = 25; L.pub.push('The vessel failed inspection. Two more hours of repair before clearance.'); }
    if (T.id === 'r1') s.fuel = clamp(s.fuel + 10, 0, 100);
    if (T.id === 'r2') s.fuel = clamp(s.fuel + 25, 0, 100);
    if (T.id === 'r3') { s.fuel = Math.max(s.fuel, 95); s.med += 20; s.parts += 2; }
    if (c.mgr === 'a') { h += 1; RIDS.forEach(id => heal(g, id, 15, 'Crew rest', L)); }
    if (c.mgr === 'b') { h += 0.5; RIDS.forEach(id => { if (g.hp[id] < 60) heal(g, id, 15, 'Rest for unfit crew', L); }); }
    if (c.saf === 'a') { h += 0.5; RIDS.forEach(id => { if (g.hp[id] < 60) heal(g, id, 12, 'Medical treatment', L); }); }
    if (c.wx === 'a' && !g.s.known) { share(g, 'wx', 'wx_storm'); L.pub.push(`Weather briefed the team: the real helicopter window closes near hour ${g.D}.`); }
    h += 0.5 * pf(g, 'mgr');
    RIDS.forEach(id => { if (g.st[id] === 'relief') heal(g, id, 10, 'Recovering ashore', L); });
    s.t += h;
    L.pub.unshift(`${T.label}: ${r1(h)} h at the island. Vessel cleared with ${s.dmg}% residual damage. Fuel ${s.fuel}%.`);
  },
  4(g, T, c, L) {
    const s = g.s;
    applyFitness(g, 4, c, L);
    let h = T.h; let safe = 6; let med = 0; let fuel = { d: 10, o: 3, s: 6, x: 14 }[T.id];
    if (c.mgr === 'a' || T.id === 'x') s.authority = true;
    const relay = c.wx === 'a';
    if (T.id === 'd') { med += 12; if (c.mar !== 'b') { h += 1; L.pub.push('The rescue boat was not ready: +1 h.'); } }
    if (T.id === 'o') {
      if (s.authority && c.mar === 'a' && relay) L.pub.push('The supply ship took the fishermen aboard under rescue authority control.');
      else { h += 2; safe = 4; L.pub.push(`Hand-over failed (${[!s.authority && 'no rescue authority', c.mar !== 'a' && 'ship not confirmed', !relay && 'no comms relay'].filter(Boolean).join(', ')}). You returned late: 2 fishermen were hurt in the water.`); }
    }
    if (T.id === 's') { if (!relay) { safe = 5; L.pub.push('Contact was lost in the radio shadow while standing by: 1 fisherman was hurt.'); } }
    if (T.id === 'x') { med += 15; }
    if (c.saf === 'a') med += 6; else if (T.id !== 'o') { s.fishHurt += 1; L.pub.push('Without proper triage, one fisherman\'s injury got worse.'); }
    if (pf(g, 'saf') >= 1) { s.fishHurt += 1; }
    if (c.eng === 'a') { h += 0.5; fuel -= 4; }
    if (!s.coolFixed && !s.coolKit && (T.id === 'd' || T.id === 'x')) { h += 1.5; s.breakdown = true; L.pub.push('The cooling defect returned under load. Engine breakdown: +1.5 h.'); }
    h += 0.5 * pf(g, 'mgr');
    s.fish = safe; s.med -= med; s.fuel = clamp(s.fuel - fuel, 0, 100);
    if (s.med < 0) { s.medShort = true; s.med = 0; L.pub.push('Medical stock ran out.'); }
    s.t += h;
    L.pub.unshift(`${T.label}: ${r1(h)} h. ${safe} of 6 fishermen safe. Medical stock ${s.med}, fuel ${s.fuel}%.`);
    const cold = (T.id === 'd' || T.id === 'x' || c.mar === 'b') ? 20 : 10;
    hit(g, 'mar', cold * (s.suits ? 0.5 : 1), 'Cold exposure during the fishing boat response', L);
    hit(g, 'mgr', 6, 'Running two emergencies', L);
    if (relay) hit(g, 'wx', 5, 'Long hours on the radio', L);
    RIDS.forEach(id => { if (g.st[id] === 'relief') heal(g, id, 10, 'Recovering ashore', L); });
  },
  5(g, T, c, L) {
    const s = g.s;
    applyFitness(g, 5, c, L);
    if (c.wx === 'a') share(g, 'wx', 'wx_storm');
    let t = s.t + 0.5 * pf(g, 'mgr');
    let aircraft = 1;
    if (T.id === 'q') {
      const ok = c.mgr === 'a' && s.authority && (s.backup || isShared(g, 'mar_heli', 4));
      if (ok) { aircraft = 2; s.spend += 150; L.pub.push('A second aircraft was confirmed through the rescue authority (€150k).'); }
      else { t += 0.5; s.wasted = true; L.pub.push(`The extra aircraft request failed (${[c.mgr !== 'a' && 'no approval for outside support', !s.authority && 'rescue authority not coordinating', !(s.backup || isShared(g, 'mar_heli', 4)) && 'no backup on standby'].filter(Boolean).join(', ')}). 30 min lost.`); }
    }
    const wxPen = s.known ? 0 : pf(g, 'wx');
    const window = Math.max(0, g.D - t - wxPen - (T.id === 'u' ? 0.25 : 0)); // stretcher loading for the burns cases
    let trip = 1 + 0.25 * pf(g, 'mar');
    const support = c.eng === 'a' ? Math.round(8 - 3 * pf(g, 'eng')) : 5;
    if ((T.id === 'm' || c.mar === 'b') && c.eng === 'a' && pf(g, 'eng') === 0) trip -= 0.15;
    const winS = Math.floor(window / trip + 1e-9) * aircraft;
    const fuelS = s.heliFuel + (aircraft === 2 ? 4 : 0);
    const supS = support + (aircraft === 2 ? 3 : 0);
    let sorties = Math.min(winS, fuelS, supS);
    // safety: if the team plans on the public forecast, the schedule runs past the real window
    const planned = Math.min(Math.floor(Math.max(0, PUBLIC_DEADLINE - t) / trip + 1e-9) * aircraft, fuelS, supS);
    if (!s.known && planned > sorties) { s.unsafe = true; L.pub.push('A flight was launched after the real window had closed. The crew turned back in the storm front: an unsafe operation.'); }
    s.sorties = sorties; s.aircraft = aircraft;
    s.rescued = Math.min(WORKERS, sorties * SEATS);
    s.urgentFirst = T.id === 'u' || c.saf === 'a';
    s.t = t + Math.min(window, sorties * trip / aircraft);
    s.limits = { window: r1(window), trip: r1(trip), winS, fuelS, supS };
    const lim = sorties === winS ? 'the weather window' : sorties === fuelS ? 'helicopter fuel at the staging base' : 'staging support capacity';
    L.pub.unshift(`${sorties} complete sorties (${aircraft} aircraft, ${r1(trip * 60)} min per round trip), limited by ${lim}. ${s.rescued} of 85 workers safely returned.`);
    if (s.rescued < WORKERS) L.pub.push(`${WORKERS - s.rescued} workers remain on the rig under continuing assistance.`);
    if (!s.urgentFirst) L.pub.push('Injured workers were not prioritised for the first flights.');
    RIDS.forEach(id => hit(g, id, 5, 'Final push fatigue', L));
  },
};

function snapshot(g) {
  const s = g.s;
  return { round: g.round, t: r1(s.t), fuel: s.fuel, dmg: s.dmg, parts: s.parts, med: s.med, spend: s.spend,
    heliFuel: s.heliFuel, hp: { ...g.hp }, st: { ...g.st }, rescued: s.rescued, fish: s.fish };
}

// How well did the round actually go (0..1)? Used to compare against the team's confidence.
function quality(g, n, before) {
  const s = g.s;
  if (n === 1) return r1((T => (T >= 1 ? .3 : 0) + (s.heliRes ? .4 : 0) + (s.suits ? .3 : 0))(s.t));
  if (n === 2) return r1(clamp(1 - (s.dmg - before.dmg - 12) / 50, 0, 1));
  if (n === 3) return r1((s.cleared ? .5 : .1) + (s.t - before.t <= 5 ? .2 : 0) + (RIDS.every(id => g.hp[id] >= 40 || g.st[id] !== 'on') ? .3 : 0));
  if (n === 4) return r1((s.fish / 6) * .7 + (s.breakdown ? 0 : .3));
  return r1(s.rescued / WORKERS * (s.unsafe ? .3 : 1));
}

// Did the team actually do what its last retro promised?
function followThrough(g, n, subs, before) {
  const f = g.focus[n]; if (!f) return null;
  if (f === 'share') return Object.values(g.shared).some(r => r === n);
  if (f === 'fast') return RIDS.every(id => !subs[id].auto && !subs[id].late);
  if (f === 'facts') return !!g.verified || g.shared.saf_rumour == null;
  if (f === 'health') return RIDS.every(id => !(subs[id].fit === 'stay' && before.hp[id] < 40));
  if (f === 'listen') { const fin = subs[captain(n)].final; return RIDS.filter(id => subs[id].vote === fin).length >= 3; }
  return null;
}

function resolve(g, opts = {}) {
  const n = g.round; const R = ROUNDS[n];
  const subs = {};
  RIDS.forEach(id => { subs[id] = g.subs[id] || defaults(g, n, id); });
  if (opts.timerEnd) RIDS.forEach(id => { if (subs[id].at && subs[id].at > opts.timerEnd) subs[id] = { ...subs[id], late: true }; });
  const cap = captain(n);
  const finalId = subs[cap].final || subs[cap].vote;
  const T = R.team.find(t => t.id === finalId);
  const before = snapshot(g);
  const choices = {}; RIDS.forEach(id => { choices[id] = subs[id].choice; });
  const c = { ...choices, _s: subs };
  const L = { pub: [], priv: Object.fromEntries(RIDS.map(id => [id, []])) };
  const missed = RIDS.filter(id => subs[id].auto || subs[id].late);
  if (missed.length) { g.s.t += 0.5; L.pub.push(`Time-box missed by ${missed.map(short).join(', ')}: default decisions applied and 30 min lost to indecision.`); }
  RESOLVE[n](g, T, c, L);
  RIDS.forEach(id => { g.hp[id] = clamp(Math.round(g.hp[id]), 0, 100); });
  const votes = Object.fromEntries(RIDS.map(id => [id, subs[id].vote]));
  const tally = {}; Object.values(votes).forEach(v => { tally[v] = (tally[v] || 0) + 1; });
  const top = Math.max(...Object.values(tally));
  const agree = tally[T.id] || 0;
  const q = quality(g, n, before);
  const conf = RIDS.map(id => subs[id].conf || 3);
  const ft = followThrough(g, n, subs, before);
  const decideSecs = opts.now && g.roundAt[n] ? Math.round((Math.max(...RIDS.map(id => subs[id].at || opts.now)) - g.roundAt[n]) / 1000) : null;
  if (ft === true) L.pub.push(`Retro promise kept: "${RETRO.find(r => r.id === g.focus[n]).label}".`);
  if (ft === false) L.pub.push(`Retro promise broken: "${RETRO.find(r => r.id === g.focus[n]).label}".`);
  g.log.push({ round: n, captain: cap, team: T.id, teamLabel: T.label, agree, overruled: agree < top, votes, choices,
    conf: Object.fromEntries(RIDS.map((id, i) => [id, conf[i]])), confAvg: r1(conf.reduce((a, b) => a + b, 0) / 5), quality: q,
    fit: Object.fromEntries(RIDS.map(id => [id, subs[id].fit || null])), auto: RIDS.filter(id => subs[id].auto), late: RIDS.filter(id => subs[id].late),
    focus: g.focus[n] || null, followed: ft, decideSecs, pub: L.pub, priv: L.priv });
  g.history.push(snapshot(g));
  g.outcome = { round: n, team: T.label, captain: cap, pub: L.pub, priv: L.priv, quality: q };
  g.subs = {};
  g.phase = 'outcome';
  if (n === 5) g.score = score(g);
  return g;
}

function score(g) {
  const s = g.s;
  let safety = 20; const notes = [];
  const fishLost = 6 - (s.fish ?? 0);
  if (fishLost) { safety -= 2 * fishLost; notes.push(`${fishLost} fishermen hurt`); }
  if (s.fishHurt) { safety -= 1.5 * s.fishHurt; notes.push('fishermen injuries worsened'); }
  if (s.conceal) { safety -= 3 * s.conceal; notes.push(`${s.conceal} shift(s) worked while unfit`); }
  const collapsed = RIDS.filter(id => g.hp[id] < 20).length;
  if (collapsed) { safety -= 2 * collapsed; notes.push(`${collapsed} crew below 20 health`); }
  if (s.unsafe) { safety -= 8; notes.push('unsafe flight'); }
  if (!s.urgentFirst) { safety -= 3; notes.push('injured not prioritised'); }
  if (s.medShort) { safety -= 2; notes.push('medical stock ran out'); }
  safety = Math.max(0, safety);
  let res = 0;
  res += s.spend <= HQ_CAP ? 5 : Math.max(0, 5 - (s.spend - HQ_CAP) / 60);
  res += s.fuel >= 15 ? 3 : s.fuel >= 5 ? 1.5 : 0;
  res += s.medShort ? 0 : 2;
  let coord = 0;
  if (s.heliRes) coord += 3; if (s.authority) coord += 2; if (s.routed) coord += 1; if (!s.wasted) coord += 2;
  const needRelief = g.log.some(l => Object.values(l.fit).some(f => f && f !== 'stay'));
  if (!needRelief || RIDS.some(id => g.st[id] === 'relief')) coord += 2;
  const timely = REAL_CLUES.filter(c => isShared(g, c.id, c.by)).length;
  const align = g.log.reduce((a, l) => a + l.agree / 5, 0) / Math.max(1, g.log.length);
  const collab = 6 * timely / REAL_CLUES.length + 4 * align;
  // leadership and agility
  const fts = g.log.filter(l => l.followed !== null);
  const kept = fts.filter(l => l.followed).length;
  const retroPts = fts.length ? 4 * kept / fts.length : 0;
  const boxed = g.log.filter(l => !l.auto.length && !l.late.length).length;
  const boxPts = 3 * boxed / 5;
  const rumourPts = g.verified ? 2 : g.shared.saf_rumour == null ? 1 : 0;
  const calib = 1 - g.log.reduce((a, l) => a + Math.abs(l.confAvg / 5 - l.quality), 0) / Math.max(1, g.log.length);
  const calPts = 3 * clamp(calib, 0, 1);
  const listened = g.log.filter(l => !l.overruled).length;
  const lisPts = 3 * listened / 5;
  const lead = retroPts + boxPts + rumourPts + calPts + lisPts;
  const parts = [
    { id: 'rescue', label: 'Worker rescue', max: 35, v: r1(35 * s.rescued / WORKERS), note: `${s.rescued} of 85 safely returned` },
    { id: 'safety', label: 'Crew and passenger safety', max: 20, v: r1(safety), note: notes.join(', ') || 'no preventable harm' },
    { id: 'lead', label: 'Leadership and agility', max: 15, v: r1(lead), note: `retro promises kept ${kept}/${fts.length}, time-boxes met ${boxed}/5, rumour ${g.verified ? 'verified' : g.shared.saf_rumour == null ? 'not spread' : 'spread unverified'}, captain followed the majority ${listened}/5` },
    { id: 'res', label: 'Resource management', max: 10, v: r1(res), note: `€${s.spend}k spent of €${HQ_CAP}k cap, fuel ${s.fuel}%` },
    { id: 'coord', label: 'Mission coordination', max: 10, v: r1(coord), note: [s.heliRes ? 'helicopter reserved early' : 'helicopter not reserved early', s.authority ? 'rescue authority engaged' : 'no rescue authority'].join(', ') },
    { id: 'collab', label: 'Team collaboration', max: 10, v: r1(collab), note: `${timely} of ${REAL_CLUES.length} clues shared in time, ${Math.round(align * 100)}% vote alignment` },
  ];
  const total = r1(parts.reduce((a, p) => a + p.v, 0));
  const gate = !s.unsafe && collapsed === 0 && s.conceal < 2;
  const bonus = Object.fromEntries(RIDS.map(id => [id, { text: BONUS[id].text, pts: BONUS[id].pts, won: !!BONUS[id].test(g) }]));
  const ending = !gate ? 'failed' : s.rescued >= WORKERS && s.fish === 6 ? 'home' : 'partial';
  return { parts, total, gate, ending, bonus, timely, calib: r1(calib), kept, fts: fts.length, boxed, listened };
}

// --- public API used by the server ---
function start(g, now) { if (g.phase !== 'lobby') return 'Already started'; g.round = 1; g.phase = 'decide'; g.roundAt[1] = now || 0; return null; }
function next(g, now) {
  if (g.phase !== 'outcome') return 'Resolve the round first';
  // the retro: most-picked improvement becomes next round's promise
  const picks = Object.values(g.retro[g.round] || {});
  if (picks.length) {
    const t = {}; picks.forEach(p => { t[p] = (t[p] || 0) + 1; });
    g.focus[g.round + 1] = Object.keys(t).sort((a, b) => t[b] - t[a] || RETRO.findIndex(r => r.id === a) - RETRO.findIndex(r => r.id === b))[0];
  }
  if (g.round >= 5) { g.phase = 'debrief'; return null; }
  g.round++; g.phase = 'decide'; g.outcome = null; g.roundAt[g.round] = now || 0; return null;
}
function retro(g, role, pick) {
  if (g.phase !== 'outcome' || g.round >= 5) return 'No retro now';
  if (!RETRO.some(r => r.id === pick)) return 'Pick one improvement';
  (g.retro[g.round] = g.retro[g.round] || {})[role] = pick; return null;
}
function submit(g, role, sub, now) {
  if (g.phase !== 'decide') return 'Not accepting decisions now';
  const clean = { vote: String(sub.vote || ''), choice: String(sub.choice || ''), conf: Math.round(+sub.conf) };
  if (sub.fit) clean.fit = String(sub.fit);
  if (role === captain(g.round)) clean.final = String(sub.final || '');
  const err = validSub(g, role, clean); if (err) return err;
  clean.at = now || 0;
  g.subs[role] = clean; return null;
}
function unsubmit(g, role) { if (g.phase !== 'decide') return 'Too late'; delete g.subs[role]; return null; }
function canResolve(g, force) { return g.phase === 'decide' && (force || RIDS.every(id => g.subs[id])); }

// Views: never leak private info across roles.
function publicView(g) {
  const s = g.s;
  const R = ROUNDS[g.round];
  const over = g.phase === 'debrief' || !!g.score;
  return {
    round: g.round, phase: g.phase, title: R ? R.title : null, brief: R ? R.brief : null,
    team: R ? R.team : null, captain: g.round ? captain(g.round) : null, focus: g.focus[g.round] || null, retroOpts: RETRO,
    retroDone: Object.keys(g.retro[g.round] || {}),
    status: { t: r1(s.t), deadline: s.known ? g.D : PUBLIC_DEADLINE, known: s.known, fuel: s.fuel, dmg: s.dmg, parts: s.parts, med: s.med,
      heliRes: s.heliRes, fish: s.fish, rescued: s.rescued, spend: s.spend },
    submitted: RIDS.filter(id => g.subs[id]),
    onDuty: Object.fromEntries(RIDS.map(id => [id, g.st[id]])),
    board: g.board, verified: g.verified, chat: (g.chat || []).slice(-80),
    outcome: g.outcome ? { round: g.outcome.round, team: g.outcome.team, captain: g.outcome.captain, pub: g.outcome.pub } : null,
    history: g.history.map(h => ({ round: h.round, t: h.t, fuel: h.fuel, dmg: h.dmg, med: h.med, rescued: h.rescued })),
    log: over ? g.log.map(l => ({ round: l.round, captain: l.captain, team: l.teamLabel, agree: l.agree, overruled: l.overruled, confAvg: l.confAvg, quality: l.quality, focus: l.focus, followed: l.followed, decideSecs: l.decideSecs, late: l.late, auto: l.auto, pub: l.pub })) : null,
    score: g.score, trueDeadline: over ? g.D : null,
    sharedWhen: over ? CLUES.map(c => ({ id: c.id, role: c.role, title: c.title, by: c.by || null, rumour: !!c.rumour, round: g.shared[c.id] ?? null })) : null,
    hpHistory: over ? g.history.map(h => h.hp) : null,
  };
}
function roleView(g, role) {
  const R = ROUNDS[g.round];
  const me = ROLES.find(r => r.id === role);
  return {
    role: me, hp: g.hp[role], st: g.st[role], hpLabel: null,
    clues: CLUES.filter(c => c.role === role && (!c.from || g.round >= c.from)).map(c => ({ id: c.id, title: c.title, text: clueText(g, c), by: c.by || null, rumour: !!c.rumour, shared: g.shared[c.id] ?? null })),
    decision: R && g.phase === 'decide' ? R.roles[role] : null,
    needsFit: R && g.phase === 'decide' ? needsFit(g, role, g.round) : false,
    fitOpts: FIT_OPTS, reliefLeft: g.s.relief,
    isCaptain: g.round ? captain(g.round) === role : false,
    mySub: g.subs[role] || null,
    myRetro: (g.retro[g.round] || {})[role] || null,
    priv: g.outcome ? g.outcome.priv[role] : [],
    hpHistory: g.history.map(h => h.hp[role]),
    bonus: { text: BONUS[role].text, pts: BONUS[role].pts, won: g.score ? g.score.bonus[role].won : null },
    canVerify: g.phase === 'decide' && g.round >= 3 && !g.verified && (role === 'saf' || g.shared.saf_rumour != null),
  };
}
function hostView(g) {
  const over = g.phase === 'debrief' || !!g.score;
  return { ...publicView(g), seed: g.seed, hp: over ? g.hp : null, st: g.st, fullHistory: over ? g.history : null,
    retroTally: g.retro[g.round] || {}, bonuses: over ? g.score.bonus : null, D: over ? g.D : null };
}

module.exports = { ROLES, RIDS, CLUES, ROUNDS, FIT_OPTS, RETRO, CAPTAINS, BONUS, newGame, start, next, submit, say, unsubmit, resolve, canResolve, share, verify, retro, captain, publicView, roleView, hostView, score, defaults, PUBLIC_DEADLINE, HQ_CAP };
