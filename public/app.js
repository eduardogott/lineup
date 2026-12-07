(function () {
  'use strict';

  const { parsePlayer, parseSegment } = window.LineupParser;

  // ---------- Geometry (SVG units; field is 68m x 105m at 10 units/m) ----------
  const FW = 680, FL = 1050;          // field width / length
  const PAD = 30;                     // grass around the lines
  const HEADER = 112;                 // title band
  const VBW = FW + PAD * 2;           // viewBox width
  const FX = PAD, FY = HEADER + PAD;  // field origin inside the svg
  const R = 28;                       // player circle radius
  const ACCENT = '#c6f432';
  const FONT = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
  const FONT_ATTR = 'Barlow Condensed, Arial Narrow, Arial, sans-serif';

  // ---------- Formations: rows from defence to attack ----------
  const FORMATIONS = {
    '4-4-2':     ['LB CB CB RB', 'LM CM CM RM', 'ST ST'],
    '4-3-3':     ['LB CB CB RB', 'CM CM CM', 'LW ST RW'],
    '4-2-3-1':   ['LB CB CB RB', 'DM DM', 'LW AM RW', 'ST'],
    '4-1-4-1':   ['LB CB CB RB', 'DM', 'LM CM CM RM', 'ST'],
    '4-4-1-1':   ['LB CB CB RB', 'LM CM CM RM', 'SS', 'ST'],
    '4-1-2-1-2': ['LB CB CB RB', 'DM', 'LCM RCM', 'AM', 'ST ST'],
    '4-3-1-2':   ['LB CB CB RB', 'CM CM CM', 'AM', 'ST ST'],
    '4-5-1':     ['LB CB CB RB', 'LM CM CM CM RM', 'ST'],
    '4-2-2-2':   ['LB CB CB RB', 'DM DM', 'LAM RAM', 'ST ST'],
    '3-5-2':     ['CB CB CB', 'LWB CM CM CM RWB', 'ST ST'],
    '3-4-3':     ['CB CB CB', 'LM CM CM RM', 'LW ST RW'],
    '3-4-2-1':   ['CB CB CB', 'LWB CM CM RWB', 'AM AM', 'ST'],
    '3-4-1-2':   ['CB CB CB', 'LWB CM CM RWB', 'AM', 'ST ST'],
    '5-3-2':     ['LWB CB CB CB RWB', 'CM CM CM', 'ST ST'],
    '5-4-1':     ['LWB CB CB CB RWB', 'LM CM CM RM', 'ST'],
  };

  function formationSlots(name) {
    const rows = FORMATIONS[name] || FORMATIONS['4-4-2'];
    const slots = [{ label: 'GK', x: 50, y: 92 }];
    const top = 15, bottom = 77;
    rows.forEach((row, ri) => {
      const labels = row.split(' ');
      const y = rows.length === 1 ? 50 : bottom - ri * (bottom - top) / (rows.length - 1);
      const k = labels.length;
      const wide = k <= 3 && labels[0].startsWith('L');
      const spacing = wide ? 32 : ({ 1: 0, 2: 24, 3: 25, 4: 22, 5: 20 })[k] || 18;
      labels.forEach((label, j) => {
        slots.push({ label, x: 50 + (j - (k - 1) / 2) * spacing, y });
      });
    });
    return slots.map(s => ({ label: s.label, x: s.x / 100 * FW, y: s.y / 100 * FL }));
  }

  const KITS = [
    { name: 'Red', shirt: '#d71920', ring: '#ffffff', text: '#ffffff' },
    { name: 'Blue', shirt: '#1d4fd8', ring: '#ffffff', text: '#ffffff' },
    { name: 'Sky', shirt: '#79c3ee', ring: '#ffffff', text: '#0b2545' },
    { name: 'White', shirt: '#f4f4f4', ring: '#151515', text: '#151515' },
    { name: 'Black', shirt: '#151515', ring: '#ffffff', text: '#ffffff' },
    { name: 'Yellow', shirt: '#ffd400', ring: '#0a3d91', text: '#0a3d91' },
    { name: 'Green', shirt: '#0e8a43', ring: '#ffffff', text: '#ffffff' },
    { name: 'Claret', shirt: '#7a1e3a', ring: '#8fd3f5', text: '#ffffff' },
    { name: 'Orange', shirt: '#f47a20', ring: '#151515', text: '#151515' },
    { name: 'Purple', shirt: '#5b2a86', ring: '#ffffff', text: '#ffffff' },
  ];

  const PITCHES = {
    stripes: { name: 'Striped', base: '#2a7633', alt: '#33853b', line: 'rgba(255,255,255,0.8)' },
    plain:   { name: 'Plain', base: '#2e7f37', line: 'rgba(255,255,255,0.8)' },
    dark:    { name: 'Night', base: '#121a16', alt: '#151f1a', line: 'rgba(255,255,255,0.22)' },
    chalk:   { name: 'Board', base: '#1f2c27', line: 'rgba(255,255,255,0.55)' },
  };

  // ---------- State ----------
  const STORAGE_KEY = 'lineup-builder-state-v1';
  const HELP_KEY = 'lineup-builder-help-seen';

  function defaultState() {
    const slots = formationSlots('4-4-2');
    return {
      title: 'My Lineup',
      subtitle: '',
      coach: '',
      formation: '4-4-2',
      pitch: 'stripes',
      colors: {
        shirt: '#d71920', ring: '#ffffff', text: '#ffffff',
        gkShirt: '#1f8a3b', gkRing: '#ffffff', gkText: '#ffffff',
        arrow: '#f2f7f2',
      },
      bench: '',
      players: slots.map(s => ({ label: s.label, x: s.x, y: s.y, text: '', arrows: [] })),
    };
  }

  const hadSaved = !!(location.hash.startsWith('#l=') || localStorage.getItem(STORAGE_KEY));
  let state = load() || defaultState();
  let selected = null;      // player index
  let selArrow = null;      // [playerIndex, arrowIndex]
  let editing = null;       // { i, input, original }
  let drag = null;
  let lastTap = { i: -1, t: 0 };

  function sanitize(s) {
    const d = defaultState();
    if (!s || typeof s !== 'object' || !Array.isArray(s.players) || s.players.length !== 11) return null;
    const out = Object.assign(d, s);
    out.colors = Object.assign(defaultState().colors, s.colors || {});
    if (!PITCHES[out.pitch]) out.pitch = 'stripes';
    if (!FORMATIONS[out.formation]) out.formation = '4-4-2';
    out.players = s.players.map((p, i) => ({
      label: String(p.label || d.players[i].label).slice(0, 4),
      x: clamp(+p.x || 0, 0, FW),
      y: clamp(+p.y || 0, 0, FL),
      text: String(p.text || ''),
      arrows: Array.isArray(p.arrows) ? p.arrows.map(a => ({ dx: +a.dx || 0, dy: +a.dy || 0 })) : [],
    }));
    return out;
  }

  function load() {
    const fromHash = location.hash.match(/^#l=(.+)$/);
    if (fromHash) {
      try { return sanitize(JSON.parse(b64decode(fromHash[1]))); } catch (e) { /* ignore */ }
    }
    try { return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch (e) { return null; }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function b64encode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64decode(b64) {
    const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }

  // ---------- Helpers ----------
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function upper(s) { return String(s).toLocaleUpperCase(); }
  function ratingColor(r) {
    const v = parseFloat(r);
    if (v >= 9) return '#1e6fd9';
    if (v >= 8) return '#1f9d55';
    if (v >= 7) return '#6fb52c';
    if (v >= 6) return '#e0a800';
    if (v >= 5) return '#e8711a';
    return '#d32f2f';
  }

  const mctx = document.createElement('canvas').getContext('2d');
  function tw(text, size, weight) {
    mctx.font = `${weight} ${size}px ${FONT}`;
    return mctx.measureText(text).width;
  }
  function fitText(text, size, weight, max) {
    if (tw(text, size, weight) <= max) return text;
    let t = text;
    while (t.length > 1 && tw(t + '…', size, weight) > max) t = t.slice(0, -1);
    return t + '…';
  }

  function benchItems() {
    return state.bench.split('\n').map(l => l.trim()).filter(Boolean).map(parseSegment);
  }
  const BENCH_COLS = 3, BENCH_ROW = 42;
  function benchHeight() {
    const n = benchItems().length;
    return n ? 74 + Math.ceil(n / BENCH_COLS) * BENCH_ROW : 0;
  }
  function viewHeight() { return HEADER + FL + PAD * 2 + benchHeight(); }

  // ---------- SVG pieces ----------
  function defsSVG(extraCSS) {
    const marker = (id, color) =>
      `<marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse">` +
      `<path d="M 0 0 L 10 5 L 0 10 z" fill="${color}"/></marker>`;
    return '<defs>' +
      (extraCSS ? `<style>${extraCSS}</style>` : '') +
      marker('head', state.colors.arrow) + marker('head-sel', ACCENT) +
      '<radialGradient id="vignette" cx="50%" cy="45%" r="75%">' +
      '<stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.38"/></radialGradient>' +
      '<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fff" stop-opacity="0.32"/><stop offset="0.55" stop-color="#fff" stop-opacity="0"/>' +
      '<stop offset="1" stop-color="#000" stop-opacity="0.12"/></linearGradient>' +
      '</defs>';
  }

  function grassSVG(x, y, w, h, style, stripeH, stripeY0) {
    const p = PITCHES[style] || PITCHES.stripes;
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.base}"/>`;
    if (p.alt) {
      for (let sy = stripeY0; sy < y + h; sy += stripeH * 2) {
        const top = Math.max(sy, y), bot = Math.min(sy + stripeH, y + h);
        if (bot > top) s += `<rect x="${x}" y="${top}" width="${w}" height="${bot - top}" fill="${p.alt}"/>`;
      }
    }
    return s;
  }

  function pitchSVG() {
    const p = PITCHES[state.pitch] || PITCHES.stripes;
    const H = FL + PAD * 2;
    let grass = grassSVG(0, HEADER, VBW, H, state.pitch, FL / 14, FY - (FL / 14) * 2);
    grass += `<rect x="0" y="${HEADER}" width="${VBW}" height="${H}" fill="url(#vignette)"/>`;

    const cx = FW / 2;
    const box = { w: 403, d: 165 }, six = { w: 183, d: 55 }, spot = 110, rc = 91.5;
    const arcDx = Math.sqrt(rc * rc - (box.d - spot) ** 2);
    const lines = [
      `<rect x="0" y="0" width="${FW}" height="${FL}"/>`,
      `<line x1="0" y1="${FL / 2}" x2="${FW}" y2="${FL / 2}"/>`,
      `<circle cx="${cx}" cy="${FL / 2}" r="${rc}"/>`,
      `<rect x="${cx - box.w / 2}" y="0" width="${box.w}" height="${box.d}"/>`,
      `<rect x="${cx - six.w / 2}" y="0" width="${six.w}" height="${six.d}"/>`,
      `<path d="M ${cx - arcDx} ${box.d} A ${rc} ${rc} 0 0 0 ${cx + arcDx} ${box.d}"/>`,
      `<rect x="${cx - 36.6}" y="-18" width="73.2" height="18"/>`,
      `<rect x="${cx - box.w / 2}" y="${FL - box.d}" width="${box.w}" height="${box.d}"/>`,
      `<rect x="${cx - six.w / 2}" y="${FL - six.d}" width="${six.w}" height="${six.d}"/>`,
      `<path d="M ${cx - arcDx} ${FL - box.d} A ${rc} ${rc} 0 0 1 ${cx + arcDx} ${FL - box.d}"/>`,
      `<rect x="${cx - 36.6}" y="${FL}" width="73.2" height="18"/>`,
      `<path d="M 10 0 A 10 10 0 0 1 0 10"/>`,
      `<path d="M ${FW - 10} 0 A 10 10 0 0 0 ${FW} 10"/>`,
      `<path d="M 0 ${FL - 10} A 10 10 0 0 1 10 ${FL}"/>`,
      `<path d="M ${FW} ${FL - 10} A 10 10 0 0 0 ${FW - 10} ${FL}"/>`,
    ].join('');
    const spots = [
      `<circle cx="${cx}" cy="${FL / 2}" r="4"/>`,
      `<circle cx="${cx}" cy="${spot}" r="4"/>`,
      `<circle cx="${cx}" cy="${FL - spot}" r="4"/>`,
    ].join('');
    return grass +
      `<g transform="translate(${FX},${FY})">` +
      `<g fill="none" stroke="${p.line}" stroke-width="3">${lines}</g>` +
      `<g fill="${p.line}">${spots}</g></g>`;
  }

  function headerSVG() {
    const formation = state.formation;
    const fSize = 40, fW = tw(formation, fSize, 800);
    const maxTitle = VBW - PAD * 2 - 14 - fW - 30;
    const title = upper(state.title || '');
    let tSize = 46;
    const w = tw(title, tSize, 800);
    if (w > maxTitle) tSize = Math.max(26, Math.floor(tSize * maxTitle / w));
    const titleText = fitText(title, tSize, 800, maxTitle);
    const sub = fitText(state.subtitle || '', 21, 600, maxTitle);
    const coach = state.coach ? fitText('COACH  ' + upper(state.coach), 17, 700, 300) : '';
    return `<rect x="0" y="0" width="${VBW}" height="${HEADER}" fill="#0d1310"/>` +
      `<rect x="0" y="0" width="10" height="${HEADER}" fill="${state.colors.shirt}"/>` +
      `<rect x="10" y="0" width="4" height="${HEADER}" fill="${state.colors.ring}" opacity="0.9"/>` +
      `<text x="${PAD + 14}" y="${sub ? 60 : 72}" font-size="${tSize}" font-weight="800" letter-spacing="0.5" fill="#ffffff">${esc(titleText)}</text>` +
      (sub ? `<text x="${PAD + 14}" y="93" font-size="21" font-weight="600" fill="#93a99c">${esc(sub)}</text>` : '') +
      `<text x="${VBW - PAD}" y="${coach ? 60 : 72}" text-anchor="end" font-size="${fSize}" font-weight="800" fill="${ACCENT}">${esc(formation)}</text>` +
      (coach ? `<text x="${VBW - PAD}" y="93" text-anchor="end" font-size="17" font-weight="700" letter-spacing="0.5" fill="#93a99c">${esc(coach)}</text>` : '');
  }

  function arrowGeom(cx, cy, a) {
    const len = Math.hypot(a.dx, a.dy) || 1;
    const ux = a.dx / len, uy = a.dy / len;
    return { x1: cx + ux * (R + 7), y1: cy + uy * (R + 7), x2: cx + a.dx, y2: cy + a.dy, len };
  }

  function arrowLine(g, color, markerId) {
    return `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="rgba(0,0,0,0.25)" stroke-width="7" stroke-linecap="round" transform="translate(1.5,2)"/>` +
      `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 9" marker-end="url(#${markerId})"/>`;
  }

  function arrowsSVG(exporting) {
    let out = '';
    state.players.forEach((p, i) => {
      p.arrows.forEach((a, j) => {
        const g = arrowGeom(FX + p.x, FY + p.y, a);
        if (g.len < R + 12) return;
        const isSel = !exporting && selArrow && selArrow[0] === i && selArrow[1] === j;
        out += `<g data-arrow="${i}:${j}" class="arrow">` +
          arrowLine(g, isSel ? ACCENT : state.colors.arrow, isSel ? 'head-sel' : 'head') +
          (exporting ? '' : `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="transparent" stroke-width="24"/>`) +
          '</g>';
        if (isSel) {
          out += `<circle data-arrowend="${i}:${j}" class="handle" cx="${g.x2}" cy="${g.y2}" r="12" fill="${ACCENT}" stroke="#111" stroke-width="2.5"/>`;
        }
      });
    });
    return out;
  }

  // One player token. Used on the pitch and in the help cards.
  function drawPlayer(o) {
    const info = parsePlayer(o.text);
    const c = state.colors;
    const shirt = o.isGK ? c.gkShirt : c.shirt;
    const ring = o.isGK ? c.gkRing : c.ring;
    const tcol = o.isGK ? c.gkText : c.text;
    const { cx, cy } = o;
    const center = info.number || o.label;
    const centerSize = info.number ? (info.number.length > 2 ? 24 : 30) : (center.length > 2 ? 18 : 22);

    let s = `<ellipse cx="${cx}" cy="${cy + R - 1}" rx="${R * 0.95}" ry="7" fill="rgba(0,0,0,0.35)"/>`;
    if (o.selected) s += `<circle cx="${cx}" cy="${cy}" r="${R + 7}" fill="none" stroke="${ACCENT}" stroke-width="4"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${shirt}" stroke="${ring}" stroke-width="4"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R - 2}" fill="url(#gloss)"/>`;
    s += `<text x="${cx}" y="${cy}" dy="0.36em" text-anchor="middle" font-size="${centerSize}" font-weight="800" fill="${tcol}">${esc(center)}</text>`;

    if (info.captain) {
      const bx = cx - R * 0.8, by = cy - R * 0.8;
      s += `<circle cx="${bx}" cy="${by}" r="11.5" fill="#ffd23f" stroke="#111" stroke-width="2"/>` +
        `<text x="${bx}" y="${by}" dy="0.36em" text-anchor="middle" font-size="15" font-weight="800" fill="#111">C</text>`;
    }
    if (info.rating) {
      const w = tw(info.rating, 16, 800) + 16, bx = cx + R * 0.35, by = cy - R - 10;
      s += `<rect x="${bx}" y="${by}" width="${w}" height="23" rx="11.5" fill="${ratingColor(info.rating)}" stroke="#fff" stroke-width="2"/>` +
        `<text x="${bx + w / 2}" y="${by + 11.5}" dy="0.36em" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${esc(info.rating)}</text>`;
    }

    // Name plate
    let y = cy + R + 8;
    if (!o.editing) {
      if (info.name) {
        const name = fitText(upper(info.name), 20, 700, 190);
        const w = tw(name, 20, 700) + 18;
        s += `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="26" rx="6" fill="rgba(7,11,9,0.8)"/>` +
          `<text x="${cx}" y="${y + 13}" dy="0.36em" text-anchor="middle" font-size="20" font-weight="700" letter-spacing="0.3" fill="#fff">${esc(name)}</text>`;
      } else if (o.selected) {
        const w = tw('ENTER TO EDIT', 15, 700) + 16;
        s += `<rect x="${cx - w / 2}" y="${y + 2}" width="${w}" height="22" rx="6" fill="rgba(7,11,9,0.7)" stroke="${ACCENT}" stroke-width="1.5" stroke-dasharray="4 3"/>` +
          `<text x="${cx}" y="${y + 13}" dy="0.36em" text-anchor="middle" font-size="15" font-weight="700" fill="${ACCENT}">ENTER TO EDIT</text>`;
      }
    }
    y += 28;

    // Players behind the starter: substitutes who came on, or reserves.
    info.subs.forEach(sub => {
      const base = [upper(sub.name), sub.number].filter(Boolean).join(' ') +
        (sub.rating ? ` [${sub.rating}]` : '') + (sub.captain ? ' (C)' : '');
      if (sub.entered) {
        const label = fitText(base + (sub.minute ? ` · ${sub.minute}'` : ''), 17, 700, 190);
        const w = tw(label, 17, 700) + 34;
        const x = cx - w / 2;
        s += `<rect x="${x}" y="${y}" width="${w}" height="23" rx="6" fill="rgba(7,11,9,0.8)"/>` +
          // swap icon: green up, red down
          `<path d="M ${x + 8} ${y + 10} l 4.5 -5.5 l 4.5 5.5 z" fill="#46d36a"/>` +
          `<path d="M ${x + 8} ${y + 13} l 4.5 5.5 l 4.5 -5.5 z" fill="#ff5a4e"/>` +
          `<text x="${x + 24}" y="${y + 11.5}" dy="0.36em" font-size="17" font-weight="700" fill="#ffe08a">${esc(label)}</text>`;
      } else {
        const label = fitText(base, 16, 600, 180);
        const w = tw(label, 16, 600) + 16;
        s += `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="22" rx="6" fill="rgba(70,78,74,0.82)"/>` +
          `<text x="${cx}" y="${y + 11}" dy="0.36em" text-anchor="middle" font-size="16" font-weight="600" fill="#d3dad6">${esc(label)}</text>`;
      }
      y += 26;
    });
    return s;
  }

  function handleSVG(i, cx, cy) {
    const hx = cx + R + 14, hy = cy - R - 14;
    return `<g data-handle="${i}" class="handle"><circle cx="${hx}" cy="${hy}" r="13" fill="${ACCENT}" stroke="#111" stroke-width="2.5"/>` +
      `<path d="M ${hx - 5} ${hy + 5} L ${hx + 5} ${hy - 5} M ${hx - 1} ${hy - 5} L ${hx + 5} ${hy - 5} L ${hx + 5} ${hy + 1}" stroke="#111" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }

  function playerSVG(p, i, exporting) {
    const cx = FX + p.x, cy = FY + p.y;
    const isSel = !exporting && selected === i;
    return `<g data-player="${i}" class="player">` +
      drawPlayer({ cx, cy, text: p.text, label: p.label, isGK: i === 0, selected: isSel, editing: editing && editing.i === i }) +
      '</g>' + (isSel ? handleSVG(i, cx, cy) : '');
  }

  function benchSVG() {
    const items = benchItems();
    if (!items.length) return '';
    const top = HEADER + FL + PAD * 2;
    const c = state.colors;
    let s = `<rect x="0" y="${top}" width="${VBW}" height="${benchHeight()}" fill="#0d1310"/>` +
      `<rect x="${PAD}" y="${top + 24}" width="5" height="22" fill="${ACCENT}"/>` +
      `<text x="${PAD + 14}" y="${top + 35}" dy="0.36em" font-size="24" font-weight="800" letter-spacing="0.5" fill="#fff">SUBSTITUTES</text>`;
    const colW = (VBW - PAD * 2) / BENCH_COLS;
    items.forEach((it, k) => {
      const x = PAD + (k % BENCH_COLS) * colW, y = top + 82 + Math.floor(k / BENCH_COLS) * BENCH_ROW;
      s += `<circle cx="${x + 15}" cy="${y}" r="15" fill="${c.shirt}" stroke="${c.ring}" stroke-width="2.5"/>` +
        `<text x="${x + 15}" y="${y}" dy="0.36em" text-anchor="middle" font-size="${(it.number || '').length > 2 ? 13 : 16}" font-weight="800" fill="${c.text}">${esc(it.number || '')}</text>`;
      let extra = '';
      let extraW = 0;
      if (it.rating) { extra += `  <tspan fill="${ratingColor(it.rating)}" font-weight="800">${esc(it.rating)}</tspan>`; extraW += tw('  ' + it.rating, 19, 800); }
      if (it.minute) { extra += `  <tspan fill="#93a99c">${esc(it.minute)}'</tspan>`; extraW += tw(`  ${it.minute}'`, 19, 600); }
      const name = fitText(upper(it.name) + (it.captain ? ' (C)' : ''), 19, 600, colW - 44 - extraW);
      s += `<text x="${x + 38}" y="${y}" dy="0.36em" font-size="19" font-weight="600" fill="#e6ece8">${esc(name)}${extra}</text>`;
    });
    return s;
  }

  function buildSVG(exporting, fontCSS) {
    const H = viewHeight();
    const inner = defsSVG(fontCSS) +
      `<g font-family="${FONT_ATTR}">` +
      headerSVG() + pitchSVG() + arrowsSVG(exporting) +
      state.players.map((p, i) => playerSVG(p, i, exporting)).join('') +
      benchSVG() + '</g>';
    return { inner, H };
  }

  // ---------- Render & fit ----------
  const svg = document.getElementById('svg');
  const wrap = document.getElementById('pitch-wrap');
  const stage = document.getElementById('stage');
  const mobile = window.matchMedia('(max-width: 900px)');

  function fit() {
    const H = viewHeight();
    const cs = getComputedStyle(stage);
    const w = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const s = mobile.matches ? w / VBW : Math.min(w / VBW, h / H);
    svg.style.width = Math.floor(VBW * s) + 'px';
    svg.style.height = Math.floor(H * s) + 'px';
  }

  function render() {
    const { inner, H } = buildSVG(false);
    svg.setAttribute('viewBox', `0 0 ${VBW} ${H}`);
    svg.innerHTML = inner;
    fit();
    if (editing) positionEditor();
    markActiveRow();
  }

  // ---------- Pointer interaction ----------
  function toSvg(e) {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  function parsePair(v) { return v.split(':').map(Number); }

  svg.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (editing) finishEdit(true);
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const t = e.target.closest('[data-handle],[data-arrowend],[data-arrow],[data-player]');
    const pt = toSvg(e);
    drag = null;
    if (!t) {
      selected = null; selArrow = null;
    } else if (t.dataset.handle !== undefined) {
      const i = +t.dataset.handle;
      const p = state.players[i];
      p.arrows.push({ dx: pt.x - FX - p.x, dy: pt.y - FY - p.y });
      drag = { type: 'arrow', i, j: p.arrows.length - 1 };
      selArrow = [i, p.arrows.length - 1];
    } else if (t.dataset.arrowend !== undefined) {
      const [i, j] = parsePair(t.dataset.arrowend);
      drag = { type: 'arrow', i, j };
    } else if (t.dataset.arrow !== undefined) {
      selArrow = parsePair(t.dataset.arrow);
      selected = selArrow[0];
    } else {
      const i = +t.dataset.player;
      const p = state.players[i];
      selected = i; selArrow = null;
      drag = { type: 'player', i, ox: pt.x - FX - p.x, oy: pt.y - FY - p.y, sx: e.clientX, sy: e.clientY, moved: false };
    }
    if (drag) svg.setPointerCapture(e.pointerId);
    e.preventDefault();
    render();
  });

  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const pt = toSvg(e);
    if (drag.type === 'player') {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
      drag.moved = true;
      const p = state.players[drag.i];
      p.x = clamp(pt.x - FX - drag.ox, 0, FW);
      p.y = clamp(pt.y - FY - drag.oy, 0, FL);
    } else {
      const p = state.players[drag.i];
      const a = p.arrows[drag.j];
      a.dx = clamp(pt.x - FX, -PAD, FW + PAD) - p.x;
      a.dy = clamp(pt.y - FY, -PAD, FL + PAD) - p.y;
    }
    render();
  });

  function endDrag() {
    if (!drag) return;
    if (drag.type === 'arrow') {
      const p = state.players[drag.i];
      const a = p.arrows[drag.j];
      if (a && Math.hypot(a.dx, a.dy) < R + 20) {
        p.arrows.splice(drag.j, 1);
        selArrow = null;
      }
    } else if (!drag.moved) {
      const now = Date.now();
      if (lastTap.i === drag.i && now - lastTap.t < 450) {
        drag = null;
        startEdit(selected);
        return;
      }
      lastTap = { i: drag.i, t: now };
    }
    drag = null;
    save();
    render();
  }
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  // ---------- Inline editing on the pitch ----------
  function positionEditor() {
    const p = state.players[editing.i];
    const pt = svg.createSVGPoint();
    pt.x = FX + p.x; pt.y = FY + p.y + R + 21;
    const sp = pt.matrixTransform(svg.getScreenCTM());
    const wr = wrap.getBoundingClientRect();
    editing.input.style.left = (sp.x - wr.left) + 'px';
    editing.input.style.top = (sp.y - wr.top) + 'px';
  }

  function startEdit(i) {
    if (i === null || i === undefined) return;
    if (editing) finishEdit(true);
    selected = i; selArrow = null;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'pitch-editor';
    input.value = state.players[i].text;
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Player');
    editing = { i, input, original: state.players[i].text };
    wrap.appendChild(input);
    render();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);

    input.addEventListener('input', () => {
      state.players[i].text = input.value;
      syncListValue(i);
      render();
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finishEdit(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        finishEdit(true);
        startEdit((i + (e.shiftKey ? 10 : 1)) % 11);
      }
      e.stopPropagation();
    });
    input.addEventListener('blur', () => { if (editing && editing.input === input) finishEdit(true); });
  }

  function finishEdit(commit) {
    if (!editing) return;
    const { i, input, original } = editing;
    editing = null;
    if (!commit) { state.players[i].text = original; syncListValue(i); }
    input.remove();
    save();
    render();
  }

  window.addEventListener('resize', () => { fit(); if (editing) positionEditor(); });

  // ---------- Keyboard ----------
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(tag) || editing || helpDialog.open) return;
    if (e.key === 'Enter' && selected !== null) {
      e.preventDefault(); startEdit(selected);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selArrow) {
      e.preventDefault();
      state.players[selArrow[0]].arrows.splice(selArrow[1], 1);
      selArrow = null; save(); render();
    } else if (e.key === 'Escape') {
      selected = null; selArrow = null; render();
    } else if (e.key === 'Tab' && selected !== null) {
      e.preventDefault();
      selected = (selected + (e.shiftKey ? 10 : 1)) % 11;
      selArrow = null; render();
    } else if (selected !== null && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const step = e.shiftKey ? 20 : 5;
      const p = state.players[selected];
      if (e.key === 'ArrowLeft') p.x = clamp(p.x - step, 0, FW);
      if (e.key === 'ArrowRight') p.x = clamp(p.x + step, 0, FW);
      if (e.key === 'ArrowUp') p.y = clamp(p.y - step, 0, FL);
      if (e.key === 'ArrowDown') p.y = clamp(p.y + step, 0, FL);
      save(); render();
    }
  });

  // ---------- Side panel ----------
  const $ = id => document.getElementById(id);
  const list = $('player-list');

  // Tabs
  const tabs = [...document.querySelectorAll('.tabs [data-tab]')];
  tabs.forEach(btn => btn.addEventListener('click', () => {
    tabs.forEach(b => b.setAttribute('aria-selected', String(b === btn)));
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== btn.dataset.tab; });
  }));

  // Players
  function styleDot(input, i) {
    const c = state.colors, gk = i === 0;
    input.style.background = gk ? c.gkShirt : c.shirt;
    input.style.borderColor = gk ? c.gkRing : c.ring;
    input.style.color = gk ? c.gkText : c.text;
  }
  function buildList() {
    list.innerHTML = '';
    state.players.forEach((p, i) => {
      const li = document.createElement('li');
      li.innerHTML =
        `<input class="pos" type="text" maxlength="4" value="${esc(p.label)}" aria-label="Position label" title="Position label (shown on the shirt when there's no number)">` +
        `<input class="name" type="text" value="${esc(p.text)}" aria-label="Player ${i + 1}" placeholder="${i === 0 ? 'Dudek 1' : i === 9 ? "(C) Gerrard 8 | Allen 28 65'" : ''}">`;
      const [pos, name] = li.querySelectorAll('input');
      styleDot(pos, i);
      pos.addEventListener('input', () => { p.label = pos.value.toUpperCase(); save(); render(); });
      name.addEventListener('input', () => { p.text = name.value; save(); render(); });
      name.addEventListener('focus', () => { selected = i; selArrow = null; render(); });
      name.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); const next = list.children[(i + 1) % 11]; next.querySelector('.name').focus(); }
      });
      list.appendChild(li);
    });
  }
  function syncListValue(i) {
    const input = list.children[i] && list.children[i].querySelector('.name');
    if (input) input.value = state.players[i].text;
  }
  function restyleList() {
    [...list.children].forEach((li, i) => styleDot(li.querySelector('.pos'), i));
  }
  function markActiveRow() {
    [...list.children].forEach((li, i) => li.classList.toggle('active', i === selected));
  }

  // Formations
  const formationsEl = $('formations');
  function miniFormation(name) {
    const slots = formationSlots(name);
    const dots = slots.map((s, i) =>
      `<circle cx="${4 + s.x / FW * 44}" cy="${4 + s.y / FL * 58}" r="3.2" fill="${i === 0 ? '#9fe0b0' : '#fff'}"/>`).join('');
    return `<svg viewBox="0 0 52 66" aria-hidden="true"><rect width="52" height="66" fill="#246b2d"/>` +
      `<g fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1"><rect x="4" y="4" width="44" height="58"/><line x1="4" y1="33" x2="48" y2="33"/></g>${dots}</svg>`;
  }
  Object.keys(FORMATIONS).forEach(f => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.formation = f;
    b.innerHTML = miniFormation(f) + `<span>${f}</span>`;
    b.addEventListener('click', () => {
      applyFormation(f, false);
      buildList(); markFormation(); save(); render();
    });
    formationsEl.appendChild(b);
  });
  function markFormation() {
    formationsEl.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.formation === state.formation)));
  }

  function applyFormation(name, keepLabels) {
    const slots = formationSlots(name);
    state.formation = name;
    state.players.forEach((p, i) => {
      p.x = slots[i].x; p.y = slots[i].y;
      if (!keepLabels) p.label = slots[i].label;
    });
  }

  // Kits
  const kitsEl = $('kits');
  KITS.forEach(k => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = k.name;
    b.setAttribute('aria-label', k.name + ' kit');
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = k.shirt; sw.style.borderColor = k.ring; sw.style.color = k.text;
    sw.textContent = '8';
    b.appendChild(sw);
    b.addEventListener('click', () => {
      Object.assign(state.colors, { shirt: k.shirt, ring: k.ring, text: k.text });
      syncColors(); restyleList(); save(); render();
    });
    b._kit = k;
    kitsEl.appendChild(b);
  });
  function markKit() {
    const c = state.colors;
    kitsEl.querySelectorAll('button').forEach(b => {
      const k = b._kit;
      b.setAttribute('aria-pressed', String(k.shirt === c.shirt && k.ring === c.ring && k.text === c.text));
    });
  }
  function syncColors() {
    Object.keys(state.colors).forEach(k => { $('c-' + k).value = state.colors[k]; });
    markKit();
  }

  // Pitch styles
  const pitchesEl = $('pitches');
  Object.entries(PITCHES).forEach(([key, p]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.pitch = key;
    b.innerHTML = `<svg viewBox="0 0 70 54" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${grassSVG(0, 0, 70, 54, key, 9, 0)}` +
      `<g fill="none" stroke="${p.line}" stroke-width="1.5"><rect x="6" y="5" width="58" height="44"/><line x1="6" y1="27" x2="64" y2="27"/><circle cx="35" cy="27" r="7"/></g></svg>` +
      `<span>${p.name}</span>`;
    b.addEventListener('click', () => { state.pitch = key; markPitch(); save(); render(); });
    pitchesEl.appendChild(b);
  });
  function markPitch() {
    pitchesEl.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.pitch === state.pitch)));
  }

  function bindForm() {
    $('title').value = state.title;
    $('subtitle').value = state.subtitle;
    $('coach').value = state.coach;
    $('bench').value = state.bench;
    syncColors(); markFormation(); markPitch();
    buildList();
  }

  ['title', 'subtitle', 'coach', 'bench'].forEach(id => {
    $(id).addEventListener('input', () => { state[id] = $(id).value; save(); render(); });
  });
  Object.keys(defaultState().colors).forEach(k => {
    $('c-' + k).addEventListener('input', e => { state.colors[k] = e.target.value; markKit(); restyleList(); save(); render(); });
  });
  $('btn-reset').addEventListener('click', () => {
    applyFormation(state.formation, true);
    save(); render();
  });
  $('btn-new').addEventListener('click', () => {
    if (!confirm('Start a new lineup? The current one will be cleared.')) return;
    state = defaultState();
    selected = null; selArrow = null;
    history.replaceState(null, '', location.pathname);
    bindForm(); save(); render();
  });

  // ---------- Help ----------
  const helpDialog = $('help');
  const HELP_CARDS = [
    { caption: 'Drag players anywhere on the pitch', text: 'Gerrard', selected: true },
    { caption: 'Press Enter or double-click to edit', text: 'Gerrard', code: 'Gerrard' },
    { caption: 'Add a shirt number', text: 'Gerrard 8', code: 'Gerrard 8' },
    { caption: 'Set the captain', text: '(C) Gerrard 8', code: '(C) Gerrard' },
    { caption: 'Add reserves', text: 'Gerrard 8 | Allen 28', code: 'Gerrard | Allen' },
    { caption: 'Substitution with the minute', text: "Gerrard 8 | Allen 28 65'", code: "Allen 65'  or  Allen '" },
    { caption: 'Rate players’ performance', text: 'Gerrard 8 [8.5]', code: 'Gerrard [8.5]' },
    { caption: 'Drag the handle to draw arrows', text: 'Gerrard 8', selected: true, arrow: true },
  ];
  function helpCardSVG(card) {
    const W = 260, H = 200, cx = 130, cy = 82;
    const p = PITCHES[state.pitch] || PITCHES.stripes;
    let s = grassSVG(0, 0, W, H, state.pitch, 34, 0) +
      `<circle cx="${cx}" cy="${H + 60}" r="95" fill="none" stroke="${p.line}" stroke-width="2.5"/>` +
      `<rect width="${W}" height="${H}" fill="url(#vignette)"/>`;
    if (card.arrow) {
      s += arrowLine(arrowGeom(cx, cy, { dx: 80, dy: -60 }), state.colors.arrow, 'head');
    }
    s += drawPlayer({ cx, cy, text: card.text, label: 'CM', selected: !!card.selected });
    if (card.selected) s += handleSVG(-1, cx, cy).replace(' data-handle="-1"', '');
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${defsSVG()}<g font-family="${FONT_ATTR}">${s}</g></svg>`;
  }
  function openHelp() {
    $('help-cards').innerHTML = HELP_CARDS.map(c =>
      `<figure>${helpCardSVG(c)}<figcaption>${esc(c.caption)}${c.code ? `<code>${esc(c.code)}</code>` : ''}</figcaption></figure>`).join('');
    helpDialog.showModal();
  }
  function closeHelp() {
    helpDialog.close();
    try { localStorage.setItem(HELP_KEY, '1'); } catch (e) { /* ignore */ }
  }
  $('btn-help').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  $('help-ok').addEventListener('click', closeHelp);
  helpDialog.addEventListener('click', e => { if (e.target === helpDialog) closeHelp(); });
  helpDialog.addEventListener('close', () => { try { localStorage.setItem(HELP_KEY, '1'); } catch (e) { /* ignore */ } });

  // ---------- Export & share ----------
  const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  const EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
  let fontCSSCache = null;
  // An exported SVG/PNG can't load the page's fonts, so they are embedded as data URLs.
  async function embeddedFontCSS() {
    if (fontCSSCache !== null) return fontCSSCache;
    try {
      const faces = await Promise.all([600, 700, 800].flatMap(w => [['latin', LAT], ['latin-ext', EXT]].map(async ([sub, range]) => {
        const r = await fetch(`fonts/barlow-condensed-${sub}-${w}-normal.woff2`);
        if (!r.ok) throw new Error('font');
        const bytes = new Uint8Array(await r.arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return `@font-face{font-family:'Barlow Condensed';font-weight:${w};src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');unicode-range:${range};}`;
      })));
      fontCSSCache = faces.join('');
    } catch (e) {
      fontCSSCache = '';
    }
    return fontCSSCache;
  }

  function filename(ext) {
    const base = (state.title || 'lineup').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lineup';
    return `${base}.${ext}`;
  }
  async function exportSVGString() {
    const { inner, H } = buildSVG(true, await embeddedFontCSS());
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${VBW}" height="${H}" viewBox="0 0 ${VBW} ${H}">${inner}</svg>`;
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $('btn-svg').addEventListener('click', async () => {
    download(new Blob([await exportSVGString()], { type: 'image/svg+xml' }), filename('svg'));
  });
  $('btn-png').addEventListener('click', async () => {
    const str = await exportSVGString();
    const H = viewHeight();
    const img = new Image();
    const url = URL.createObjectURL(new Blob([str], { type: 'image/svg+xml' }));
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = VBW * scale; canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(b => { download(b, filename('png')); toast('Image downloaded'); }, 'image/png');
    };
    img.onerror = () => toast('Could not render the image.');
    img.src = url;
  });
  $('btn-share').addEventListener('click', async () => {
    const link = `${location.origin}${location.pathname}#l=${b64encode(JSON.stringify(state))}`;
    history.replaceState(null, '', link);
    try { await navigator.clipboard.writeText(link); toast('Link copied to clipboard'); }
    catch (e) { prompt('Copy this link:', link); }
  });

  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }

  // ---------- Init ----------
  bindForm();
  render();
  // Text widths are measured with the web font: draw again once it has loaded.
  if (document.fonts) {
    Promise.all([700, 800, 600].map(w => document.fonts.load(`${w} 20px 'Barlow Condensed'`))).then(render, () => {});
  }
  if (!hadSaved) {
    try { if (!localStorage.getItem(HELP_KEY)) openHelp(); } catch (e) { /* ignore */ }
  }
  window.__lineup = { get state() { return state; }, render, exportSVGString };
})();
