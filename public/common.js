// Shared client code: story, helpers, live connection, charts.
window.NS = (function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = { mgr: '#e2461f', saf: '#2f9e6f', eng: '#e9a23b', mar: '#2f86b8', wx: '#8a6fd1' };
  const INIT = { mgr: 'PM', saf: 'SO', eng: 'ME', mar: 'MR', wx: 'WE' };

  const STORY = {
    0: { kicker: '22 November, 04:10', title: 'Mayday from Brenna Alpha',
      text: 'A gas fire has broken out on the Brenna Alpha platform, 180 km off the Norwegian coast. Main power is down and the lifeboats on the burning side are gone. 85 workers, 12 of them injured, are sheltering in the accommodation block. Storm Ingrid is coming. The emergency vessel Skua Responder is the only ship close enough to lead the rescue, and you are her command team.' },
    1: { kicker: 'Level 1 · Bergen supply base, 04:30', title: 'Departure and limited supplies',
      text: 'Skua Responder sits at the quay, half stocked after a long supply run. Cranes are waiting. Every hour spent loading is an hour the rig crew spends in the smoke, but every item left behind may be missed later.' },
    2: { kicker: 'Level 2 · The open North Sea', title: 'Into Storm Ingrid',
      text: 'Nine-metre waves on every route. Green water over the bow, the engine straining, the crew holding on. You will take damage whatever you do. Your choices decide how much, and who on board pays for it.' },
    3: { kicker: 'Level 3 · Storholm Island', title: 'Engine damage and island stop',
      text: 'The engine alarm will not stop. You limp into the small harbour at Storholm, where a repair yard and a medical post are waiting. The vessel must pass inspection before it sails again, and not everyone on the team is fit to go on.' },
    4: { kicker: 'Level 4 · Leaving Storholm', title: 'Mayday: fishing boat Marit',
      text: 'A red flare rises to the north. The trawler Marit is taking on water with six people aboard. Now there are two emergencies and one ship. Nobody may be abandoned, but how you answer will cost time, medicine and fuel.' },
    5: { kicker: 'Level 5 · The last window', title: 'Helicopter rescue and return',
      text: 'The rig is too dangerous for any ship to approach. The rescue helicopter shuttles from the island base, 15 workers per round trip, and must be back before the storm front closes the sky. Count the flights. Count the hours.' },
  };
  const ENDINGS = {
    home: { title: 'Everyone home', text: 'At first light the last helicopter lands on Storholm. Every worker from Brenna Alpha is accounted for and safe, and the crew of the Marit are ashore. The team that shared what it knew brought everyone back.' },
    partial: { title: 'The window closed', text: 'The storm front swept over the rig before the last flights could go. The workers left behind are sheltering under continuing assistance, waiting for the next window. What would have bought the hours you needed?' },
    failed: { title: 'Mission not successful', text: 'Whatever the count, the rescue crossed a safety line: an aircraft flew into the closing storm, or crew kept working while badly hurt. In a real emergency, that is how rescuers become casualties.' },
  };

  function api(path, data) {
    return fetch(path, { method: data ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: data ? JSON.stringify(data) : undefined })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Request failed'); return j; });
  }
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
  }
  function connect(code, key, onView, onLost) {
    let es, lost = 0;
    const open = () => {
      es = new EventSource(`/api/rooms/${encodeURIComponent(code)}/stream?key=${encodeURIComponent(key)}`);
      es.onmessage = e => { lost = 0; onView(JSON.parse(e.data)); };
      es.onerror = () => { lost++; if (lost > 6 && onLost) { es.close(); onLost(); } };
    };
    open();
    return () => es && es.close();
  }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  const LEVEL_NAMES = ['', 'Departure', 'The storm', 'Storholm', 'Mayday', 'Last window'];
  function dial(t, d, known) {
    const r = 20, L = 2 * Math.PI * r, f = Math.min(1, t / d);
    const col = f < .55 ? '#5fd0a0' : f < .8 ? '#ffcf5a' : '#ff6b5a';
    return `<div class="dial" title="Mission clock against the helicopter window"><svg width="52" height="52" viewBox="0 0 52 52"><circle cx="26" cy="26" r="${r}" fill="#0006" stroke="#24434f" stroke-width="5"/>
      <circle cx="26" cy="26" r="${r}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${L * f} ${L}" transform="rotate(-90 26 26)"/>
      <path d="M26 26 L${26 + 13 * Math.sin(f * 2 * Math.PI)} ${26 - 13 * Math.cos(f * 2 * Math.PI)}" stroke="#eef3f1" stroke-width="2.5" stroke-linecap="round"/><circle cx="26" cy="26" r="2.5" fill="#eef3f1"/></svg>
      <div><b>${t} h</b><span>of ${d} h window${known ? '' : ' (forecast)'}</span></div></div>`;
  }
  function topbar(v, extra = '') {
    const t = v.status ? v.status.t : 0, d = v.status ? v.status.deadline : 22;
    const lv = [1, 2, 3, 4, 5].map(n => {
      const cls = n === v.round && v.phase === 'decide' ? 'on' : (n < v.round || v.phase === 'debrief' || (n === v.round && v.phase === 'outcome')) ? 'done' : '';
      return `<li class="${cls}"><i>${n}</i><span>${LEVEL_NAMES[n]}</span></li>`;
    }).join('');
    return `<div class="wrap hud"><span class="brand"><svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 40 H52 L46 50 H14 Z" fill="#ff5a1f"/><rect x="18" y="28" width="18" height="12" fill="#f4f1ea"/><path d="M0 52 q8 -6 16 0 t16 0 t16 0 t16 0" stroke="#7cc6f0" stroke-width="4" fill="none"/></svg>North Sea <b>Emergency</b></span>
      <ol class="track" aria-label="Levels">${lv}</ol>${extra}
      <button class="ghost small snd" data-sound aria-pressed="${window.SFX && SFX.on}">${window.SFX && SFX.on ? 'Sound on' : 'Sound off'}</button>${dial(t, d, v.status && v.status.known)}</div>`;
  }
  const ICONS = {
    fuel: '<path d="M6 4h8l4 4v12H6z M9 4V2h4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12h6" stroke="currentColor" stroke-width="2"/>',
    dmg: '<path d="M4 16 L10 10 M12 2 a5 5 0 0 0 -4 7 l-6 6 3 3 6 -6 a5 5 0 0 0 7 -4 l-3 2 -3 -3 2 -3z" fill="none" stroke="currentColor" stroke-width="2"/>',
    parts: '<circle cx="11" cy="11" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11 2v3M11 17v3M2 11h3M17 11h3M4.6 4.6l2 2M15.4 15.4l2 2M4.6 17.4l2-2M15.4 6.6l2-2" stroke="currentColor" stroke-width="2"/>',
    med: '<rect x="3" y="3" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11 7v8M7 11h8" stroke="currentColor" stroke-width="2.5"/>',
    money: '<path d="M16 5a7 7 0 1 0 0 12 M4 9h9 M4 13h9" fill="none" stroke="currentColor" stroke-width="2"/>',
    people: '<circle cx="8" cy="7" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15" cy="8" r="2.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 19c0-4 3-6 6-6s6 2 6 6 M13 13c3 0 6 2 6 5" fill="none" stroke="currentColor" stroke-width="2"/>',
    fish: '<path d="M2 11c4-6 10-6 14 0-4 6-10 6-14 0z M16 11l5-4v8z" fill="none" stroke="currentColor" stroke-width="2"/>',
  };
  const icon = k => `<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">${ICONS[k]}</svg>`;
  function stats(st) {
    const m = (ic, k, v, p, col) => `<div class="stat"><span class="ic" style="color:${col || 'var(--acc2)'}">${icon(ic)}</span><div><div class="k">${k}</div><div class="v">${v}</div>${p != null ? `<div class="meter"><i style="width:${Math.max(0, Math.min(100, p))}%;background:${col || 'var(--ok)'}"></i></div>` : ''}</div></div>`;
    return `<div class="stats">${m('fuel', 'Vessel fuel', st.fuel + '%', st.fuel, st.fuel < 25 ? 'var(--bad)' : 'var(--ok)')}${m('dmg', 'Hull and engine damage', st.dmg + '%', st.dmg, 'var(--bad)')}${m('parts', 'Spare parts', st.parts)}${m('med', 'Medical stock', st.med, null, '#ff8a8a')}${m('money', 'Spent', '€' + st.spend + 'k')}${m('people', 'Workers rescued', st.rescued + '/85', st.rescued / 85 * 100, 'var(--ok)')}${st.fish != null ? m('fish', 'Fishermen safe', st.fish + '/6', null, '#7cc6f0') : ''}</div>`;
  }
  function typewriter(el, text, speed = 18) {
    if (!el) return; el.textContent = '';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = text; return; }
    let i = 0; const id = setInterval(() => { i += 2; el.textContent = text.slice(0, i); if (i >= text.length) clearInterval(id); }, speed);
    el.onclick = () => { clearInterval(id); el.textContent = text; };
  }
  function intro(level, title, text, kicker) {
    const o = document.createElement('div'); o.className = 'intro';
    o.innerHTML = `<div class="in"><div class="lvl">${level}</div><div class="kick">${esc(kicker)}</div><h1>${esc(title)}</h1><p data-tw></p><button class="ghost">Continue</button></div>`;
    document.body.appendChild(o);
    typewriter(o.querySelector('[data-tw]'), text, 22);
    const close = () => { o.classList.add('out'); setTimeout(() => o.remove(), 600); };
    o.querySelector('button').onclick = close;
    setTimeout(close, 14000);
  }
  function timerText(v) {
    if (!v.timerEnd) return '';
    const left = Math.max(0, Math.round((v.timerEnd - Date.now() + (Date.now() - v.now)) / 1000));
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  }
  function av(id, size, hp) { return window.Portrait ? Portrait(id, hp ?? 100, size || 48, { ring: hp != null }) : `<span class="av" style="background:${COLORS[id]}">${INIT[id]}</span>`; }
  function hpColor(h) { return h >= 80 ? 'var(--ok)' : h >= 60 ? '#b6d96a' : h >= 40 ? 'var(--warn)' : h >= 20 ? '#ff9a4a' : 'var(--bad)'; }
  function hpLabel(h) { return h >= 80 ? 'Fit for duty' : h >= 60 ? 'Mild symptoms: report and monitor' : h >= 40 ? 'Reduced capability: review workload' : h >= 20 ? 'Unable to do demanding duties: arrange relief' : 'Mandatory withdrawal from physical duty'; }

  // Line chart: series [{name,color,values:[..]}], x labels
  function lineChart(el, series, xl, opts = {}) {
    const draw = () => {
      const w = el.clientWidth || 600, h = opts.h || 240, p = { l: 40, r: 90, t: 14, b: 28 };
      const max = opts.max ?? Math.max(1, ...series.flatMap(s => s.values));
      const n = xl.length, x = i => p.l + (w - p.l - p.r) * (n > 1 ? i / (n - 1) : 0), y = v => p.t + (h - p.t - p.b) * (1 - v / max);
      let s = '';
      const ticks = opts.ticks || [0, max / 2, max];
      ticks.forEach(tv => { s += `<line x1="${p.l}" x2="${w - p.r}" y1="${y(tv)}" y2="${y(tv)}" stroke="#24434f"/><text x="${p.l - 6}" y="${y(tv) + 4}" text-anchor="end">${Math.round(tv)}</text>`; });
      xl.forEach((l, i) => { s += `<text x="${x(i)}" y="${h - 8}" text-anchor="middle">${esc(l)}</text>`; });
      if (opts.hline != null) s += `<line x1="${p.l}" x2="${w - p.r}" y1="${y(opts.hline)}" y2="${y(opts.hline)}" stroke="#ff6b5a" stroke-dasharray="5 5"/><text x="${p.l + 6}" y="${y(opts.hline) - 6}" style="fill:#ff6b5a">${esc(opts.hlabel || '')}</text>`;
      const ends = [];
      series.forEach(se => {
        s += `<polyline fill="none" stroke="${se.color}" stroke-width="2.5" points="${se.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
        se.values.forEach((v, i) => { s += `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${se.color}"><title>${esc(se.name)}: ${v}</title></circle>`; });
        ends.push({ y: y(se.values[se.values.length - 1]), name: se.name, color: se.color, x: x(se.values.length - 1) });
      });
      ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
      ends.forEach(e => { s += `<text x="${e.x + 8}" y="${e.y + 4}" style="fill:${e.color}">${esc(e.name)}</text>`; });
      el.innerHTML = `<svg class="chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${s}</svg>`;
    };
    draw();
    if (!el._ro) { el._ro = new ResizeObserver(draw); el._ro.observe(el); } else { el._draw = draw; }
  }

  // Crew chat panel. Built once; only the message list is patched, so typing is never interrupted.
  function chat(el, me, send) {
    el.innerHTML = `<div class="card chat"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Crew chat</h3><span class="small mute" data-n></span></div>
      <div class="msgs" data-list aria-live="polite"></div>
      <form class="row" data-f style="flex-wrap:nowrap"><input maxlength="240" placeholder="Message the crew" aria-label="Chat message" data-in autocomplete="off"><button class="small">Send</button></form></div>`;
    const list = el.querySelector('[data-list]'), inp = el.querySelector('[data-in]');
    el.querySelector('[data-f]').onsubmit = async e => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; inp.value = ''; try { await send(t); } catch (err) { inp.value = t; } };
    let count = null, first = true;
    return V => {
      const msgs = V.chat || [];
      const key = msgs.length ? msgs[msgs.length - 1].at + ':' + msgs.length : '0';
      if (key === count) return; if (count !== null && window.SFX) SFX.blip(); count = key;
      const near = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
      list.innerHTML = msgs.length ? msgs.map(m => {
        const r = (V.roles.find(x => x.id === m.role) || { short: 'Host' });
        const nm = m.role === 'host' ? 'Host' : ((V.players[m.role] || {}).name || r.short);
        return `<div class="m ${m.role === me ? 'mine' : ''}">${m.role === 'host' ? '<span class="av" style="background:#555;width:34px;height:34px;font-size:13px">H</span>' : av(m.role, 34)}<div><span class="small mute">${esc(nm)} · ${esc(r.short)}</span><div>${esc(m.text)}</div></div></div>`;
      }).join('') : '<p class="small mute">No messages yet. Say hello to your crew.</p>';
      el.querySelector('[data-n]').textContent = msgs.length ? msgs.length + (msgs.length === 1 ? ' message' : ' messages') : '';
      if (near || first) list.scrollTop = list.scrollHeight; first = false;
    };
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-sound]'); if (!b || !window.SFX) return;
    const on = SFX.toggle(); document.querySelectorAll('[data-sound]').forEach(x => { x.textContent = on ? 'Sound on' : 'Sound off'; x.setAttribute('aria-pressed', on); });
  });
  return { chat, typewriter, intro, icon, esc, COLORS, INIT, STORY, ENDINGS, api, toast, connect, store, topbar, stats, timerText, av, hpColor, hpLabel, lineChart };
})();
