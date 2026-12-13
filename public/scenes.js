// Animated SVG scenes for each level. Pure string builders, no libraries.
(function () {
  const W = 1200, H = 600;

  function wavePath(y, amp, len, w = W * 2) {
    let d = `M0 ${y}`;
    for (let x = 0; x < w; x += len) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`;
    return d + ` V${H} H0 Z`;
  }
  function waveTop(y, amp, len, w = W * 2) {
    let d = `M0 ${y}`;
    for (let x = 0; x < w; x += len) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`;
    return d;
  }
  function sea(y, cols, opts = {}) {
    const amp = opts.amp || 10, len = opts.len || 120;
    const foam = opts.foam ?? (amp > 12 ? .45 : .22);
    return cols.map((c, i) => {
      const yy = y + i * (opts.gap || 26);
      const dur = (opts.speed || 9) - i * 1.6;
      const a = amp + i * (opts.ampStep ?? 4);
      const L = len + i * 30;
      return `<g class="wave" style="animation-duration:${Math.max(2.5, dur)}s;${i % 2 ? 'animation-direction:reverse' : ''}"><path d="${wavePath(yy, a, L)}" fill="${c}"/>
        <path d="${waveTop(yy, a, L)}" fill="none" stroke="#e8f6f8" stroke-opacity="${foam * (1 - i * .15)}" stroke-width="${2 + i}" stroke-dasharray="${L * .18} ${L * .32}" stroke-linecap="round"/></g>`;
    }).join('') + (opts.spray ? spray(y, opts.spray) : '');
  }
  function spray(y, n) {
    let s = '', r = 17; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) { const x = rnd() * W, yy = y - 10 + rnd() * 30; s += `<circle class="spr" cx="${x}" cy="${yy}" r="${1.5 + rnd() * 3}" fill="#e8f6f8" style="animation-delay:${(rnd() * 3).toFixed(2)}s"/>`; }
    return `<g opacity=".8">${s}</g>`;
  }
  function moon(x, y, r = 34) {
    return `<circle cx="${x}" cy="${y}" r="${r * 3}" fill="#dfe9f0" opacity=".06"/><circle cx="${x}" cy="${y}" r="${r * 1.7}" fill="#dfe9f0" opacity=".08"/><circle cx="${x}" cy="${y}" r="${r}" fill="#e9eef2"/><circle cx="${x - r * .3}" cy="${y - r * .2}" r="${r * .22}" fill="#cfd8de"/><circle cx="${x + r * .35}" cy="${y + r * .3}" r="${r * .14}" fill="#cfd8de"/>`;
  }
  function horizon(y, lights = 4) {
    let s = `<rect x="0" y="${y - 2}" width="${W}" height="4" fill="#0e2a35" opacity=".6"/>`;
    for (let i = 0; i < lights; i++) s += `<circle class="blink" cx="${120 + i * 270}" cy="${y - 4}" r="2" fill="#ffd98a" style="animation-delay:${i * .4}s"/>`;
    return s;
  }
  function sky(id, a, b, c) {
    return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".65" stop-color="${b}"/><stop offset="1" stop-color="${c || b}"/></linearGradient>
      <radialGradient id="${id}-glow"><stop offset="0" stop-color="#ffb35c" stop-opacity=".85"/><stop offset=".4" stop-color="#ff5a1f" stop-opacity=".35"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff6d8" stop-opacity=".55"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#${id})"/>`;
  }
  function rain(n = 70, slant = -18, seed = 3) {
    let s = '', r = seed;
    const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) {
      const x = rnd() * (W + 200), y = rnd() * H, l = 18 + rnd() * 26;
      s += `<line x1="${x}" y1="${y}" x2="${x + slant * l / 40}" y2="${y + l}"/>`;
    }
    return `<g class="rain" stroke="#cfe3ea" stroke-opacity=".35" stroke-width="1.4"><g>${s}</g><g transform="translate(0,-${H})">${s}</g></g>`;
  }
  function stars(n = 40) {
    let s = '', r = 11; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) s += `<circle cx="${rnd() * W}" cy="${rnd() * 220}" r="${rnd() * 1.4 + .4}" fill="#fff" opacity="${.3 + rnd() * .6}"/>`;
    return s;
  }
  function clouds(y, col, op = 1, speed = 60) {
    const blob = (x, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="160" ry="38"/><ellipse cx="-70" cy="-18" rx="80" ry="36"/><ellipse cx="60" cy="-26" rx="95" ry="44"/></g>`;
    const row = [80, 420, 760, 1100, 1440, 1780, 2120].map((x, i) => blob(x, .7 + (i % 3) * .25)).join('');
    return `<g class="drift" style="animation-duration:${speed}s" fill="${col}" opacity="${op}">${row}</g>`;
  }
  // A crew member in hi-vis gear. act: 'walk' | 'wave' | 'stand' | 'carry' | 'brace'
  function person(x, y, s = 1, o = {}) {
    const jacket = o.jacket || '#ff7a1a', helmet = o.helmet || '#f4f1ea', act = o.act || 'stand';
    const legs = act === 'walk' || act === 'carry'
      ? `<g class="legA"><path d="M-3 0 L-4 16" stroke="#22313a" stroke-width="5" stroke-linecap="round"/></g><g class="legB"><path d="M3 0 L4 16" stroke="#22313a" stroke-width="5" stroke-linecap="round"/></g>`
      : `<path d="M-3 0 L-4 16 M3 0 L4 16" stroke="#22313a" stroke-width="5" stroke-linecap="round"/>`;
    const arms = act === 'wave'
      ? `<path d="M-7 -20 L-12 -6" stroke="${jacket}" stroke-width="4.5" stroke-linecap="round"/><g class="waveArm" style="animation-delay:${(o.delay || 0)}s"><path d="M7 -20 L15 -34" stroke="${jacket}" stroke-width="4.5" stroke-linecap="round"/></g>`
      : act === 'carry' ? `<path d="M-7 -18 L4 -14 M7 -18 L10 -12" stroke="${jacket}" stroke-width="4.5" stroke-linecap="round"/><rect x="2" y="-22" width="16" height="13" fill="#c9a36a"/>`
      : act === 'brace' ? `<path d="M7 -20 L20 -16 M-7 -20 L-16 -12" stroke="${jacket}" stroke-width="4.5" stroke-linecap="round"/>`
      : `<path d="M-7 -20 L-10 -4 M7 -20 L10 -4" stroke="${jacket}" stroke-width="4.5" stroke-linecap="round"/>`;
    const inner = `${legs}<path d="M-8 -24 Q0 -28 8 -24 L7 1 H-7 Z" fill="${jacket}"/><rect x="-7" y="-11" width="14" height="3" fill="#e8f1f2" opacity=".9"/>${arms}
      <circle cx="0" cy="-32" r="6" fill="#e0b48e"/><path d="M-7 -33 Q0 -43 7 -33 Z" fill="${helmet}"/><rect x="-8" y="-34" width="16" height="2.5" fill="${helmet}"/>`;
    const mv = act === 'walk' || act === 'carry' ? `class="stroll" style="--d:${o.d || 200}px;animation-duration:${o.dur || 12}s;animation-delay:${o.delay || 0}s"` : act === 'brace' ? 'class="sway"' : '';
    return `<g transform="translate(${x} ${y}) scale(${s})"><g ${mv}><g class="${act === 'walk' || act === 'carry' ? 'step' : ''}">${inner}</g></g></g>`;
  }
  function crew(list) { return list.map(p => person(p[0], p[1], p[2] || 1, p[3] || {})).join(''); }

  function lightning() {
    return `<rect class="flash" width="${W}" height="${H}" fill="#dfefff"/>
      <path class="bolt" d="M820 0 L790 110 L815 112 L770 240 L835 120 L808 118 L842 0 Z" fill="#f2f8ff"/>`;
  }

  // Rescue vessel, drawn facing right, origin at waterline centre.
  function ship(x, y, s = 1, opts = {}) {
    const lights = opts.night !== false;
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="${opts.cls || 'bob'}">
      <ellipse cx="0" cy="18" rx="190" ry="10" fill="#000" opacity=".25"/>
      <path d="M-180 -10 H170 Q205 -12 214 -40 L222 -40 Q214 10 175 22 H-160 Q-178 10 -180 -10 Z" fill="#e2461f"/>
      <path d="M-180 -10 H170 Q190 -11 200 -18 Q186 4 168 8 H-170 Z" fill="#b8341a"/>
      <rect x="-180" y="-18" width="360" height="9" fill="#f4f1ea"/>
      <path d="M-150 -18 V-60 H20 V-18 Z" fill="#f4f1ea"/>
      <path d="M-150 -60 H20 V-52 H-150 Z" fill="#d9d4c9"/>
      <path d="M-40 -60 V-100 H60 L80 -60 Z" fill="#f4f1ea"/>
      <path d="M-34 -92 H54 L66 -70 H-34 Z" fill="${lights ? '#ffd98a' : '#22343c'}"/>
      <rect x="-34" y="-82" width="100" height="3" fill="#f4f1ea"/>
      <rect x="6" y="-150" width="5" height="52" fill="#d9d4c9"/>
      <rect x="-14" y="-132" width="44" height="4" fill="#d9d4c9"/>
      <circle class="blink" cx="8" cy="-153" r="4" fill="#ff3b30"/>
      <rect x="-120" y="-84" width="26" height="26" rx="2" fill="#e2461f"/>
      <rect x="-120" y="-84" width="26" height="6" fill="#1b1b1b"/>
      <path d="M-200 -18 H-150 V-26 H-200 Z" fill="#d9d4c9"/>
      <path d="M-180 -18 V-30 H-150 M-30 -18 V-30 H170 V-18" stroke="#d9d4c9" stroke-width="2" fill="none"/>
      <path d="M-30 -24 H170" stroke="#d9d4c9" stroke-width="1.5"/>
      <path d="M-178 -18 L-168 -70 L-158 -18" stroke="#e9a23b" stroke-width="5" fill="none"/><path d="M-168 -70 L-150 -60" stroke="#e9a23b" stroke-width="4"/>
      <path d="M-150 -60 V-40" stroke="#cfd6d8" stroke-width="1.5"/>
      <path d="M30 -30 q24 -10 48 0 v8 h-48z" fill="#ff7a1a"/><path d="M30 -30 q24 -6 48 0" stroke="#fff" stroke-width="1.5" fill="none"/>
      <circle cx="104" cy="-28" r="6" fill="none" stroke="#ff5a1f" stroke-width="3.5"/><circle cx="124" cy="-28" r="6" fill="none" stroke="#ff5a1f" stroke-width="3.5"/>
      <path d="M8 -150 l22 6 l-22 6z" fill="#e2461f"/>
      <path d="M-160 4 l-60 10 l60 8" fill="#e8f6f8" opacity=".35"/>
      <text x="-110" y="0" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="17" fill="#f4f1ea" letter-spacing="1">SKUA RESPONDER</text>
      <g fill="#ffd98a">${[-140, -118, -96, -74, -52, -30, -8].map(px => `<rect x="${px}" y="-44" width="12" height="9" rx="2"/>`).join('')}</g>
      ${opts.crew ? crew(opts.crew) : ''}
      ${opts.beam ? `<path d="M60 -88 L520 -10 L520 90 Z" fill="url(#${opts.beam}-beam)"/>` : ''}
    </g></g>`;
  }

  function rig(x, y, s = 1, fire = true, gid = 's', opts = {}) {
    return `<g transform="translate(${x} ${y}) scale(${s})">
      ${fire ? `<circle class="glow" cx="-30" cy="-200" r="200" fill="url(#${gid}-glow)"/>` : ''}
      <g stroke="#1d2a30" stroke-width="10" fill="none"><path d="M-110 0 L-90 -150 M110 0 L90 -150 M-40 0 L-36 -150 M40 0 L36 -150"/></g>
      <g stroke="#1d2a30" stroke-width="4" fill="none"><path d="M-104 -40 L104 -40 M-98 -90 L98 -90 M-104 -40 L-36 -90 M104 -40 L36 -90 M-36 -40 L36 -90 M36 -40 L-36 -90"/></g>
      <rect x="-140" y="-200" width="280" height="50" fill="#2b3b42"/>
      <rect x="-140" y="-200" width="280" height="8" fill="#3f545d"/>
      <rect x="-130" y="-250" width="110" height="50" fill="#33464e"/>
      <g fill="#ffd98a" opacity=".85">${[-122, -104, -86, -68, -50].map(px => `<rect x="${px}" y="-238" width="10" height="8"/>`).join('')}</g>
      <path d="M40 -200 L60 -330 L80 -200 Z M48 -250 H72 M44 -225 H76" stroke="#26353b" stroke-width="5" fill="none"/>
      <path d="M100 -200 L210 -280" stroke="#26353b" stroke-width="6"/>
      <path d="M-150 -250 h-60 l-10 -6 h80z" fill="#3a4d55"/><text x="-185" y="-252" font-family="Barlow Condensed, Arial" font-weight="700" font-size="11" fill="#f2c200">H</text>
      <path d="M-180 -250 v20 M-160 -250 v20" stroke="#26353b" stroke-width="3"/>
      <g fill="#ffd98a">${[-130, -90, -50, 20, 60, 100].map(px => `<circle class="blink" cx="${px}" cy="-152" r="2.2" style="animation-delay:${(px + 200) % 7 / 5}s"/>`).join('')}</g>
      <circle cx="-110" cy="-262" r="0"/>
      ${opts.people ? crew([[-120, -200, 1.1, { act: 'wave' }], [-100, -200, 1.1, { act: 'wave', delay: .4, jacket: '#ffcf2a' }], [-80, -200, 1.1, { act: 'stand', jacket: '#ff7a1a' }], [-60, -200, 1.1, { act: 'wave', delay: .2 }], [110, -200, 1.1, { act: 'wave', delay: .6, jacket: '#ffcf2a' }]]) : ''}
      <rect x="-128" y="-268" width="60" height="16" fill="#26353b"/>
      <path d="M-128 -268 h60" stroke="#f4f1ea" stroke-width="2" stroke-dasharray="6 6"/>
      ${fire ? `<g class="smoke" fill="#3a3f44" opacity=".75"><circle cx="0" cy="-280" r="40"/><circle cx="40" cy="-330" r="55"/><circle cx="100" cy="-390" r="70"/><circle cx="180" cy="-440" r="80"/></g>
      <g class="fire"><path d="M-60 -200 Q-70 -250 -40 -280 Q-45 -250 -20 -240 Q-15 -290 10 -310 Q5 -260 30 -235 Q40 -260 50 -265 Q60 -230 40 -200 Z" fill="#ff5a1f"/>
      <path d="M-40 -200 Q-45 -235 -25 -255 Q-20 -230 0 -225 Q5 -260 20 -270 Q20 -235 35 -215 L30 -200 Z" fill="#ffb347"/></g>` : ''}
    </g>`;
  }

  function heli(x, y, s = 1, cls = 'hover') {
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="${cls}">
      <path d="M-50 0 Q-50 -28 -10 -30 H30 Q55 -28 60 -8 Q60 8 40 10 H-30 Q-50 10 -50 0 Z" fill="#f2c200"/>
      <path d="M30 -26 Q52 -22 56 -6 H30 Z" fill="#9fd0e0"/>
      <path d="M-50 -10 L-140 -18 L-140 -8 L-48 4 Z" fill="#f2c200"/>
      <path d="M-148 -34 L-136 -34 L-130 -6 L-142 -6 Z" fill="#d9a800"/>
      <rect x="-6" y="-38" width="16" height="8" fill="#555"/>
      <g class="rotor"><rect x="-110" y="-42" width="220" height="4" rx="2" fill="#222"/></g>
      <path d="M-30 14 H44 M-20 10 V14 M30 10 V14" stroke="#222" stroke-width="3"/>
      <circle class="blink" cx="-140" cy="-36" r="3" fill="#ff3b30"/>
      <path d="M20 12 L-20 160 L80 160 Z" fill="#fff6d8" opacity=".12"/>
    </g></g>`;
  }

  function fishingBoat(x, y, s = 1) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="list">
      <path d="M-90 -10 H80 L100 -30 L92 12 H-80 Z" fill="#2f6f8f"/>
      <rect x="-90" y="-14" width="190" height="6" fill="#f4f1ea"/>
      <rect x="-40" y="-56" width="60" height="42" fill="#f4f1ea"/>
      <rect x="-34" y="-48" width="48" height="10" fill="#22343c"/>
      <path d="M40 -14 L40 -110 M40 -100 L-60 -20" stroke="#cfd6d8" stroke-width="4"/>
      <text x="-70" y="5" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="14" fill="#f4f1ea">MARIT</text>
      ${crew([[-70, -14, 1, { act: 'wave', jacket: '#ffcf2a', helmet: '#ffcf2a' }], [-52, -14, 1, { act: 'wave', delay: .3, jacket: '#ffcf2a', helmet: '#ffcf2a' }], [52, -14, 1, { act: 'brace', jacket: '#ff7a1a', helmet: '#ff7a1a' }]])}
    </g>
    <g class="flare"><circle cx="140" cy="-220" r="10" fill="#ff2d20"/><circle cx="140" cy="-220" r="40" fill="#ff2d20" opacity=".2"/></g>
    <path d="M100 -20 Q120 -120 140 -210" stroke="#ff9a8a" stroke-width="2" fill="none" opacity=".6" stroke-dasharray="4 6"/>
    </g>`;
  }

  function island(x, y, s = 1, gid = 's') {
    return `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-420 0 Q-360 -120 -240 -140 Q-150 -210 -40 -170 Q60 -230 170 -160 Q280 -150 360 -60 Q400 -20 430 0 Z" fill="#1f3a34"/>
      <path d="M-420 0 Q-330 -70 -220 -80 Q-120 -120 0 -90 Q120 -110 230 -70 Q330 -40 430 0 Z" fill="#2a4a40"/>
      <g fill="#e9e1cf">${[[-200, -96], [-170, -100], [-140, -92], [80, -100], [110, -96]].map(([hx, hy]) => `<rect x="${hx}" y="${hy}" width="22" height="16"/><path d="M${hx - 2} ${hy} l13 -10 l13 10 z" fill="#c8371e"/><rect x="${hx + 7}" y="${hy + 5}" width="7" height="6" fill="#ffd98a"/>`).join('')}</g>
      <rect x="250" y="-170" width="18" height="90" fill="#f4f1ea"/>
      <rect x="250" y="-150" width="18" height="12" fill="#c8371e"/><rect x="250" y="-120" width="18" height="12" fill="#c8371e"/>
      <rect x="246" y="-184" width="26" height="16" fill="#2b3b42"/><circle cx="259" cy="-176" r="6" fill="#fff6d8"/>
      <g class="sweep" style="transform-origin:259px -176px"><path d="M259 -176 L700 -230 L700 -120 Z" fill="url(#${gid}-beam)"/></g>
      <path d="M-60 -90 V-210 M-60 -205 H40 M30 -205 V-150" stroke="#e2461f" stroke-width="7" fill="none"/>
      <rect x="-80" y="-60" width="160" height="60" fill="#33464e"/><rect x="-80" y="-60" width="160" height="6" fill="#4a626c"/>
    </g>`;
  }

  function harbour() {
    return `<g>
      <rect x="0" y="380" width="${W}" height="40" fill="#2a3b42"/>
      <rect x="0" y="372" width="${W}" height="10" fill="#3d525b"/>
      ${[[60, '#c8371e'], [120, '#2f6f8f'], [180, '#e9a23b'], [90, '#3d7a5c'], [150, '#c8371e']].map(([cx, c], i) => `<rect x="${720 + i * 70}" y="${i > 2 ? 290 : 322}" width="66" height="${i > 2 ? 32 : 50}" fill="${c}"/>`).join('')}
      <g stroke="#e9a23b" stroke-width="8" fill="none"><path d="M1060 372 V150 M1060 160 H880 M1060 160 L1110 200"/><path d="M940 160 V230" stroke-width="3"/></g>
      <rect x="925" y="230" width="30" height="20" fill="#c8371e"/>
      ${[100, 300, 500].map(lx => `<rect x="${lx}" y="250" width="5" height="125" fill="#1c2a30"/><circle cx="${lx + 2}" cy="248" r="7" fill="#ffd98a"/><circle cx="${lx + 2}" cy="290" r="60" fill="#ffd98a" opacity=".08"/>`).join('')}
      <g class="crate"><rect x="430" y="210" width="50" height="40" fill="#e9a23b"/><path d="M455 210 V120" stroke="#cfd6d8" stroke-width="2"/></g>
    </g>`;
  }

  const SCENES = {
    title() {
      return sky('s', '#0f1a2e', '#1C2B48', '#2a3f63') + stars(50) + moon(220, 110) + clouds(120, '#24414e', .8, 90) + horizon(445, 3) +
        rig(930, 450, 1.05, true, 's', { people: true }) + ship(330, 470, .9, { beam: 's', crew: [[150, -18, 1, { act: 'brace' }]] }) + heli(640, 170, .7, 'fly') +
        sea(440, ['#2f5d78', '#26476a', '#112c38', '#0b212b'], { spray: 20 }) + rain(60);
    },
    1() {
      return sky('s', '#101d28', '#2a3f4c', '#4a5f66') + stars(30) + moon(980, 90, 26) + clouds(110, '#2c4250', .7, 120) +
        `<path d="M0 330 l60 -40 l50 30 l70 -60 l90 70 l80 -30 l60 30 V380 H0z" fill="#1b2e36"/>` + `<g fill="#ffd98a" opacity=".7">${[40, 90, 150, 210, 280].map(x => `<rect x="${x}" y="335" width="6" height="5"/>`).join('')}</g>` +
        `<circle class="glow" cx="1100" cy="250" r="160" fill="url(#s-glow)" opacity=".5"/>` +
        harbour() + ship(470, 420, 1, { cls: 'idle', crew: [[-170, -18, 1, { act: 'carry', d: 120, dur: 7 }], [140, -18, 1, { act: 'wave' }]] }) +
        crew([[640, 380, 1.2, { act: 'carry', d: 420, dur: 14 }], [820, 380, 1.2, { act: 'walk', d: -380, dur: 16, jacket: '#ffcf2a' }], [700, 380, 1.2, { act: 'walk', d: 300, dur: 11, delay: -4 }], [1000, 380, 1.2, { act: 'stand', jacket: '#ffcf2a' }]]) +
        sea(420, ['#3a6f8a', '#2a5270', '#112f3b'], { amp: 5, ampStep: 2, speed: 14 });
    },
    2() {
      return sky('s', '#06121a', '#1C2B48', '#2c3f48') + clouds(80, '#16252d', 1, 30) + clouds(150, '#1d313b', .9, 22) + lightning() +
        `<g class="pitch">${ship(560, 360, 1, { cls: 'toss', beam: 's', crew: [[150, -18, 1, { act: 'brace' }], [-170, -18, 1, { act: 'brace', jacket: '#ffcf2a' }]] })}</g>` +
        sea(330, ['#447F98', '#30597a', '#143642', '#0e2a34', '#0a2029'], { amp: 26, len: 220, ampStep: 8, speed: 7, gap: 46, spray: 60 }) + rain(110, -40, 7) + rain(60, -50, 13);
    },
    3() {
      return sky('s', '#1b2b3a', '#4b5f6b', '#8a8f86') + clouds(90, '#5a6b74', .55, 140) +
        island(600, 420, 1.1, 's') + ship(420, 455, .75, { cls: 'idle', crew: [[150, -18, 1, { act: 'stand' }]] }) +
        crew([[560, 357, 1.1, { act: 'walk', d: 160, dur: 9, jacket: '#e9eef0', helmet: '#c8371e' }], [700, 357, 1.1, { act: 'carry', d: -150, dur: 10 }], [640, 357, 1.1, { act: 'stand', jacket: '#ffcf2a' }]]) +
        `<g class="sparks">${[0, 1, 2, 3, 4].map(i => `<circle cx="${450 + i * 8}" cy="${405 - i * 3}" r="2.5" fill="#ffd98a" style="animation-delay:${i * .18}s"/>`).join('')}</g>` +
        sea(450, ['#447F98', '#3a6f8a', '#2f5d78'], { amp: 6, ampStep: 2, speed: 13 });
    },
    4() {
      return sky('s', '#0b1820', '#1C2B48', '#3b5260') + clouds(100, '#20343f', .9, 45) +
        fishingBoat(860, 420, 1.1) + ship(330, 430, .85, { beam: 's', crew: [[150, -18, 1, { act: 'wave' }], [120, -18, 1, { act: 'brace', jacket: '#ffcf2a' }]] }) +
        `<g class="rib"><path d="M560 440 h70 l12 -12 h-92 z" fill="#ff5a1f"/>${crew([[585, 430, .9, { act: 'brace' }], [610, 430, .9, { act: 'stand', jacket: '#ffcf2a' }]])}</g>` +
        sea(400, ['#3d7590', '#2f5d78', '#153743', '#0f2b35'], { amp: 16, len: 180, ampStep: 6, speed: 8, gap: 38, spray: 30 }) + rain(80, -30, 5);
    },
    5() {
      return sky('s', '#0a1620', '#1C2B48', '#c9734a') + clouds(120, '#1c2a33', .9, 50) +
        rig(980, 440, .95, true, 's', { people: true }) + island(130, 470, .6, 's') +
        crew([[60, 420, .8, { act: 'walk', d: 90, dur: 6 }], [90, 420, .8, { act: 'carry', d: 80, dur: 7, delay: -2, jacket: '#e9eef0', helmet: '#c8371e' }]]) +
        heli(620, 200, .9, 'shuttle') +
        sea(430, ['#3a6f8a', '#2a5270', '#12313d', '#0c2630'], { amp: 12, len: 160, ampStep: 5, speed: 9, gap: 34, spray: 20 }) + rain(60, -24, 9);
    },
    end(good) {
      return good
        ? sky('s', '#447F98', '#e9a87a', '#ffd9a8') + `<circle cx="900" cy="420" r="70" fill="#ffe2b0"/>` + clouds(140, '#f0c9a8', .6, 160) +
          island(250, 470, .8, 's') + ship(700, 470, .9, { cls: 'idle', night: false, crew: [[150, -18, 1, { act: 'wave' }], [-170, -18, 1, { act: 'wave', delay: .3, jacket: '#ffcf2a' }]] }) + heli(980, 230, .6, 'hover') +
          crew([[160, 395, 1, { act: 'wave' }], [185, 395, 1, { act: 'wave', delay: .3, jacket: '#ffcf2a' }], [210, 395, 1, { act: 'wave', delay: .5 }], [235, 395, 1, { act: 'stand', jacket: '#e9eef0', helmet: '#c8371e' }], [260, 395, 1, { act: 'wave', delay: .2, jacket: '#ffcf2a', helmet: '#ffcf2a' }], [285, 395, 1, { act: 'wave', delay: .7 }]]) +
          sea(450, ['#629BB5', '#447F98', '#3a6f8a'], { amp: 4, ampStep: 2, speed: 16 })
        : sky('s', '#0b1820', '#26343d', '#45525a') + clouds(110, '#1e2b33', .95, 60) +
          rig(900, 450, 1, true, 's') + ship(380, 470, .8, { cls: 'idle' }) +
          sea(450, ['#3a6f8a', '#2a5270', '#13323e'], { amp: 10, ampStep: 4, speed: 10 }) + rain(90, -30, 4);
    },
  };

  window.Scene = function (el, key, arg, lift = 90) {
    const f = SCENES[key] || SCENES.title;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustrated scene"><rect width="${W}" height="${H}" fill="#0f1a2e"/><g transform="translate(0 -${lift})"><g class="cam">${f(arg)}</g></g></svg>`;
  };
})();
