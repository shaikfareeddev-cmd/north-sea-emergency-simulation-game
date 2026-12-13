'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine');

function play(seed, plan) {
  const g = E.newGame(seed);
  E.start(g);
  for (let n = 1; n <= 5; n++) {
    const p = plan[n - 1];
    if (p.share) p.share.forEach(([r, id]) => E.share(g, r, id));
    for (const id of E.RIDS) {
      const sub = { vote: p.team, choice: p[id] || 'a', conf: p.conf || 4 };
      if (id === E.captain(n)) sub.final = p.team;
      if (E.roleView(g, id).needsFit) sub.fit = (p.fit && p.fit[id]) || (g.hp[id] < 40 ? 'relief' : 'stay');
      const err = E.submit(g, id, sub);
      assert.equal(err, null, `round ${n} ${id}: ${err}`);
    }
    assert.ok(E.canResolve(g));
    E.resolve(g);
    if (p.retro) E.RIDS.forEach(id => E.retro(g, id, p.retro));
    E.next(g);
  }
  return g;
}

const GOOD = [
  { team: 'p2', mgr: 'b', saf: 'c', eng: 'c', mar: 'c', wx: 'a', share: [['mgr', 'mgr_budget'], ['eng', 'eng_cooling'], ['saf', 'saf_self']] },
  { team: 'C', mgr: 'b', saf: 'a', eng: 'b', mar: 'a', wx: 'a', share: [['eng', 'eng_parts']] },
  { team: 'r2', mgr: 'b', saf: 'a', eng: 'a', mar: 'a', wx: 'a', share: [['mar', 'mar_heli'], ['mar', 'mar_vessel'], ['wx', 'wx_comms'], ['mgr', 'mgr_hq']] },
  { team: 'o', mgr: 'a', saf: 'b', eng: 'b', mar: 'a', wx: 'a', share: [['saf', 'saf_burns']] },
  { team: 'u', mgr: 'a', saf: 'a', eng: 'a', mar: 'a', wx: 'a' },
];
const BAD = [
  { team: 'p0', mgr: 'a', saf: 'a', eng: 'a', mar: 'a', wx: 'b' },
  { team: 'A', mgr: 'a', saf: 'b', eng: 'a', mar: 'b', wx: 'b' },
  { team: 'r1', mgr: 'c', saf: 'b', eng: 'b', mar: 'b', wx: 'b', fit: { eng: 'stay', saf: 'stay', wx: 'stay' } },
  { team: 'd', mgr: 'b', saf: 'b', eng: 'b', mar: 'a', wx: 'b' },
  { team: 'm', mgr: 'b', saf: 'b', eng: 'b', mar: 'b', wx: 'b' },
];

test('prepared, communicative team rescues everyone', () => {
  for (const seed of [1, 2, 3, 42]) {
    const g = play(seed, GOOD);
    assert.equal(g.phase, 'debrief');
    assert.equal(g.s.rescued, 85, `seed ${seed}: ${JSON.stringify(g.s.limits)} t=${g.s.t}`);
    assert.ok(g.score.gate);
    assert.ok(g.score.total >= 85, `score ${g.score.total}`);
  }
});

test('rushed, silent team rescues fewer and fails the safety gate', () => {
  const g = play(7, BAD);
  assert.ok(g.s.rescued < 60, `rescued ${g.s.rescued}`);
  assert.equal(g.score.gate, false);
  assert.ok(g.score.total < 60);
});

test('deterministic for the same seed', () => {
  assert.deepStrictEqual(play(9, GOOD).history, play(9, GOOD).history);
});

test('role views never leak other roles\' clues', () => {
  const g = E.newGame(5); E.start(g);
  const v = E.roleView(g, 'saf');
  assert.ok(v.clues.every(c => c.id.startsWith('saf_')));
  assert.ok(!JSON.stringify(E.publicView(g)).includes('Storm arrives early'));
});

test('cannot stay on duty below 20 health', () => {
  const g = E.newGame(5); E.start(g); g.round = 3; g.hp.eng = 15;
  const err = E.submit(g, 'eng', { vote: 'r1', choice: 'a', fit: 'stay', conf: 3, final: 'r1' });
  assert.match(err, /withdraw/);
});

test('flying on the public forecast past the real window is unsafe', () => {
  const plan = GOOD.map(r => ({ ...r, wx: 'b', share: (r.share || []).filter(([, id]) => id !== 'wx_storm') }));
  plan[4] = { ...plan[4], mar: 'b' };
  let seed = 1; while (E.newGame(seed).D !== 19) seed++;
  const g = play(seed, plan);
  assert.equal(g.s.known, false);
  assert.equal(g.s.unsafe, true);
  assert.equal(g.score.gate, false);
});

test('rotating captain makes the final call', () => {
  const g = E.newGame(4); E.start(g);
  E.RIDS.forEach(id => E.submit(g, id, { vote: 'p2', choice: 'b', conf: 3, ...(id === 'mgr' ? { final: 'p2' } : {}) }));
  E.resolve(g); E.next(g);
  assert.equal(E.captain(2), 'mar');
  E.RIDS.forEach(id => E.submit(g, id, { vote: 'A', choice: 'a', conf: 3, ...(id === 'mar' ? { final: 'B' } : {}) }));
  E.resolve(g);
  assert.equal(g.log[1].team, 'B');
  assert.equal(g.log[1].overruled, true);
});

test('retro promise is tracked and the rumour can be verified', () => {
  const g = E.newGame(4); E.start(g);
  for (let n = 1; n <= 2; n++) {
    E.RIDS.forEach(id => E.submit(g, id, { vote: E.ROUNDS[n].team[0].id, choice: 'a', conf: 3, final: E.ROUNDS[n].team[0].id }));
    E.resolve(g); E.RIDS.forEach(id => E.retro(g, id, 'facts')); E.next(g);
  }
  assert.equal(g.focus[3], 'facts');
  assert.ok(E.roleView(g, 'saf').clues.some(c => c.rumour));
  assert.equal(E.verify(g, 'mgr'), 'Nothing to verify now');
  assert.ok(E.share(g, 'saf', 'saf_rumour'));
  assert.equal(E.verify(g, 'mgr'), null);
  E.RIDS.forEach(id => E.submit(g, id, { vote: 'r2', choice: 'a', conf: 3, final: 'r2', fit: E.roleView(g, id).needsFit ? 'relief' : undefined }));
  E.resolve(g);
  assert.equal(g.log[2].followed, true);
});
