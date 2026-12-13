// Illustrated character portraits for the five roles. Pure SVG strings; injuries show as health drops.
(function () {
  const P = {
    mgr: { bg: ['#ff8a5c', '#a3290f'], skin: '#c68a62', shade: '#a86f4b', hair: '#2a1d17', suit: '#2b3a44', shirt: '#f4f1ea', acc: '#e2461f' },
    saf: { bg: ['#6fe0ad', '#1b6e4b'], skin: '#f2c9a4', shade: '#dba985', hair: '#b4532a', suit: '#c9f24a', shirt: '#2f9e6f', acc: '#2f9e6f' },
    eng: { bg: ['#ffd27a', '#a86d10'], skin: '#8d5a3b', shade: '#6f4329', hair: '#1b1410', suit: '#ff7a1a', shirt: '#2b3a44', acc: '#e9a23b' },
    mar: { bg: ['#7cc6f0', '#1d5a80'], skin: '#efbf98', shade: '#d39f78', hair: '#e2c06a', suit: '#ff5a1f', shirt: '#1d3c4f', acc: '#2f86b8' },
    wx: { bg: ['#b9a5ff', '#4d3a94'], skin: '#a8704c', shade: '#8a5636', hair: '#121014', suit: '#3d3456', shirt: '#e9e4ff', acc: '#8a6fd1' },
  };
  let uid = 0;
  function face(c, hp) {
    const tired = hp < 40;
    const eyeY = 58;
    const eyes = tired
      ? `<path d="M47 ${eyeY} q5 3 10 0 M63 ${eyeY} q5 3 10 0" stroke="#1b1410" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
      : `<g class="blinkEye"><ellipse cx="52" cy="${eyeY}" rx="3" ry="3.6" fill="#1b1410"/><ellipse cx="68" cy="${eyeY}" rx="3" ry="3.6" fill="#1b1410"/><circle cx="53" cy="${eyeY - 1.2}" r="1" fill="#fff"/><circle cx="69" cy="${eyeY - 1.2}" r="1" fill="#fff"/></g>`;
    const mouth = hp >= 60 ? `<path d="M53 73 q7 6 14 0" stroke="#7a3b2a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
      : hp >= 40 ? `<path d="M54 74 h12" stroke="#7a3b2a" stroke-width="2.4" stroke-linecap="round"/>`
      : `<path d="M54 76 q6 -5 12 0" stroke="#7a3b2a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    return `${eyes}<path d="M46 ${eyeY - 7} q6 -3 11 0 M63 ${eyeY - 7} q6 -3 11 0" stroke="${c.hair === '#e2c06a' ? '#a8864a' : '#2a1d17'}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M60 60 q-2 7 1 9" stroke="${c.shade}" stroke-width="2.2" fill="none" stroke-linecap="round"/>${mouth}
      <ellipse cx="45" cy="67" rx="4" ry="2.4" fill="#ff8a8a" opacity=".35"/><ellipse cx="75" cy="67" rx="4" ry="2.4" fill="#ff8a8a" opacity=".35"/>`;
  }
  const GEAR = {
    mgr: c => ({
      back: `<path d="M36 46 q-2 -24 24 -26 q26 2 24 26 q-4 -12 -24 -13 q-20 1 -24 13z" fill="${c.hair}"/>`,
      body: `<path d="M18 120 q4 -26 30 -30 l12 10 l12 -10 q26 4 30 30z" fill="${c.suit}"/><path d="M48 90 l12 18 l12 -18 l-6 -2 l-6 8 l-6 -8z" fill="${c.shirt}"/><path d="M58 100 l2 14 l2 -14z" fill="${c.acc}"/>`,
      front: `<path d="M34 54 q-2 -16 8 -20" stroke="#222" stroke-width="3.5" fill="none"/><rect x="30" y="52" width="8" height="14" rx="4" fill="#222"/><path d="M34 64 q2 12 14 12" stroke="#222" stroke-width="2" fill="none"/><circle cx="49" cy="76" r="2.4" fill="#222"/>`,
    }),
    saf: c => ({
      back: `<path d="M38 50 q-6 24 -2 40 q6 -2 8 -10z" fill="${c.hair}"/><path d="M82 50 q8 22 4 44 q-8 -4 -8 -14z" fill="${c.hair}"/>`,
      body: `<path d="M18 120 q4 -26 30 -30 l12 8 l12 -8 q26 4 30 30z" fill="${c.suit}"/><path d="M22 112 h76" stroke="#e8f1f2" stroke-width="5"/><path d="M48 90 l12 10 l12 -10" fill="${c.shirt}"/><rect x="76" y="98" width="14" height="10" rx="2" fill="#fff"/><path d="M83 99.5 v7 M79.5 103 h7" stroke="#d62d20" stroke-width="2.4"/>`,
      front: `<path d="M34 46 q-2 -26 26 -28 q28 2 26 28 h4 q0 6 -6 6 h-48 q-6 0 -6 -6z" fill="#f4f1ea"/><path d="M34 46 h52" stroke="#d9d4c9" stroke-width="2"/><rect x="55" y="24" width="10" height="16" rx="2" fill="${c.acc}"/><path d="M60 26 v12 M54 32 h12" stroke="#fff" stroke-width="2.6"/>`,
    }),
    eng: c => ({
      back: ``,
      body: `<path d="M18 120 q4 -26 30 -30 l12 8 l12 -8 q26 4 30 30z" fill="${c.suit}"/><path d="M42 92 v28 M78 92 v28" stroke="#d45f10" stroke-width="5"/><path d="M22 110 h76" stroke="#e8f1f2" stroke-width="4"/><g transform="rotate(-30 84 104)"><rect x="80" y="94" width="6" height="22" rx="2" fill="#9aa5ab"/><circle cx="83" cy="94" r="6" fill="none" stroke="#9aa5ab" stroke-width="4"/></g>`,
      front: `<path d="M44 74 q16 16 32 0 q0 12 -16 14 q-16 -2 -16 -14z" fill="${c.hair}"/><path d="M32 46 q-2 -28 28 -30 q30 2 28 30 h4 q0 6 -6 6 h-52 q-6 0 -6 -6z" fill="#f2c200"/><path d="M60 16 v28" stroke="#d9a800" stroke-width="4"/><path d="M33 50 q-7 0 -7 10 q0 10 7 10" fill="#d62d20"/><path d="M87 50 q7 0 7 10 q0 10 -7 10" fill="#d62d20"/><path d="M33 50 q27 -8 54 0" stroke="#333" stroke-width="2.5" fill="none"/>`,
    }),
    mar: c => ({
      back: `<path d="M38 50 q-2 -10 4 -16 q-4 12 0 22z" fill="${c.hair}"/>`,
      body: `<path d="M18 120 q4 -26 30 -30 l12 8 l12 -8 q26 4 30 30z" fill="${c.shirt}"/><path d="M30 120 q2 -22 18 -28 q-4 14 0 28z M90 120 q-2 -22 -18 -28 q4 14 0 28z" fill="${c.suit}"/><path d="M40 98 q20 10 40 0" stroke="${c.suit}" stroke-width="8" fill="none"/><rect x="82" y="96" width="9" height="16" rx="2" fill="#222"/><path d="M86 96 v-14" stroke="#222" stroke-width="2.5"/><circle class="blink" cx="86" cy="81" r="2" fill="#ff3b30"/>`,
      front: `<path d="M34 44 q0 -24 26 -24 q26 0 26 24z" fill="#1d3c4f"/><path d="M30 44 h44 q16 0 16 6 h-60z" fill="#163040"/><circle cx="60" cy="34" r="4" fill="${c.suit}"/><path d="M38 46 q-2 10 0 16 M82 46 q2 10 0 16" stroke="${c.hair}" stroke-width="5" stroke-linecap="round"/>`,
    }),
    wx: c => ({
      back: `<circle cx="60" cy="22" r="12" fill="${c.hair}"/>`,
      body: `<path d="M18 120 q4 -26 30 -30 l12 8 l12 -8 q26 4 30 30z" fill="${c.suit}"/><path d="M48 90 q12 10 24 0 v8 q-12 8 -24 0z" fill="${c.shirt}"/><path d="M28 104 l10 -2 M82 102 l10 2" stroke="#6a5aa0" stroke-width="3"/>`,
      front: `<path d="M34 50 q-4 -28 26 -30 q30 2 26 30 q-6 -14 -26 -14 q-20 0 -26 14z" fill="${c.hair}"/><g fill="none" stroke="#2b2b33" stroke-width="2.4"><circle cx="52" cy="58" r="7"/><circle cx="68" cy="58" r="7"/><path d="M59 58 h2 M45 57 l-9 -3 M75 57 l9 -3"/></g><path d="M33 52 q-1 -22 27 -24" stroke="#222" stroke-width="3.5" fill="none"/><rect x="29" y="50" width="8" height="14" rx="4" fill="#222"/><path d="M33 62 q0 12 12 14" stroke="#222" stroke-width="2" fill="none"/><circle cx="46" cy="76" r="2.4" fill="#222"/>`,
    }),
  };
  function injuries(hp) {
    let s = '';
    if (hp < 60) s += `<g transform="rotate(-20 76 68)"><rect x="70" y="64" width="13" height="6" rx="2" fill="#f1d6b5"/><path d="M74 64 v6 M79 64 v6" stroke="#d9b896" stroke-width="1"/></g>`;
    if (hp < 40) s += `<path class="drip" d="M84 48 q3 5 0 8 q-3 -3 0 -8z" fill="#bfe6ff"/>`;
    if (hp < 20) s += `<path d="M36 42 q24 -10 48 0 v7 q-24 -9 -48 0z" fill="#f4f1ea"/><circle cx="72" cy="42" r="3" fill="#d62d20" opacity=".8"/>`;
    return s;
  }
  window.Portrait = function (role, hp = 100, size = 64, opts = {}) {
    const c = P[role]; if (!c) return '';
    const g = GEAR[role](c); const id = 'pg' + (++uid);
    const pale = hp < 40 ? `<ellipse cx="60" cy="58" rx="22" ry="25" fill="#9fc3c9" opacity=".22"/>` : '';
    const ring = opts.ring === false ? '' : (() => {
      const r = 57, L = 2 * Math.PI * r, col = hp >= 80 ? '#5fd0a0' : hp >= 60 ? '#b6d96a' : hp >= 40 ? '#ffcf5a' : hp >= 20 ? '#ff9a4a' : '#ff6b5a';
      return `<circle cx="60" cy="60" r="${r}" fill="none" stroke="#0007" stroke-width="5"/><circle cx="60" cy="60" r="${r}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${L * hp / 100} ${L}" transform="rotate(-90 60 60)"/>`;
    })();
    return `<svg class="portrait" width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="${role} portrait"><defs>
      <radialGradient id="${id}" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></radialGradient>
      <clipPath id="${id}c"><circle cx="60" cy="60" r="54"/></clipPath></defs>
      <circle cx="60" cy="60" r="54" fill="url(#${id})"/>
      <g clip-path="url(#${id}c)">${g.back}${g.body}
        <rect x="53" y="78" width="14" height="14" fill="${c.shade}"/>
        <ellipse cx="60" cy="58" rx="22" ry="25" fill="${c.skin}"/>
        <ellipse cx="38" cy="60" rx="4" ry="6" fill="${c.skin}"/><ellipse cx="82" cy="60" rx="4" ry="6" fill="${c.skin}"/>
        ${face(c, hp)}${g.front}${injuries(hp)}${pale}</g>${ring}</svg>`;
  };
})();
