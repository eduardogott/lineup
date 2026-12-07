(function () {
  'use strict';

  const { parsePlayer, parseSegment } = window.LineupParser;

  // ---------- Geometry (SVG units; field is 68m x 105m at 10 units/m) ----------
  const FW = 680, FL = 1050;          // field width / length
  const PAD = 30;                     // grass around the lines
  const HEADER = 110;                 // title band
  const VBW = FW + PAD * 2;           // viewBox width
  const FX = PAD, FY = HEADER + PAD;  // field origin inside the svg
  const R = 28;                       // player circle radius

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

  // ---------- State ----------
  const STORAGE_KEY = 'lineup-builder-state-v1';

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
        arrow: '#e8f0e8',
      },
      bench: '',
      players: slots.map(s => ({ label: s.label, x: s.x, y: s.y, text: '', arrows: [] })),
    };
  }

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
  function ratingColor(r) {
    const v = parseFloat(r);
    if (v >= 9) return '#1565c0';
    if (v >= 8) return '#2e7d32';
    if (v >= 7) return '#7cb342';
    if (v >= 6) return '#f9a825';
    if (v >= 5) return '#ef6c00';
    return '#c62828';
  }
  function benchItems() {
    return state.bench.split('\n').map(l => l.trim()).filter(Boolean).map(parseSegment);
  }
  function benchHeight() {
    const n = benchItems().length;
    return n ? 70 + Math.ceil(n / 2) * 34 : 0;
  }
  function viewHeight() { return HEADER + FL + PAD * 2 + benchHeight(); }

  // ---------- Rendering ----------
  const FONT = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const svg = document.getElementById('svg');
  const wrap = document.getElementById('pitch-wrap');

  function pitchSVG() {
    const style = state.pitch;
    const H = FL + PAD * 2;
    let grass = '';
    let line = 'rgba(255,255,255,0.75)';
    if (style === 'stripes' || style === 'plain') {
      grass += `<rect x="0" y="${HEADER}" width="${VBW}" height="${H}" fill="#3d7a2a"/>`;
      if (style === 'stripes') {
        const n = 14, h = FL / n;
        for (let i = 0; i < n; i += 2) {
          grass += `<rect x="0" y="${FY + i * h}" width="${VBW}" height="${h}" fill="#468a31"/>`;
        }
      }
    } else if (style === 'dark') {
      grass += `<rect x="0" y="${HEADER}" width="${VBW}" height="${H}" fill="#1d2b1f"/>`;
      line = 'rgba(255,255,255,0.35)';
    } else {
      grass += `<rect x="0" y="${HEADER}" width="${VBW}" height="${H}" fill="#24312b"/>`;
      line = 'rgba(255,255,255,0.55)';
    }

    const cx = FW / 2;
    const box = { w: 403, d: 165 }, six = { w: 183, d: 55 }, spot = 110, rc = 91.5;
    const arcDx = Math.sqrt(rc * rc - (box.d - spot) ** 2);
    const lines = [
      `<rect x="0" y="0" width="${FW}" height="${FL}"/>`,
      `<line x1="0" y1="${FL / 2}" x2="${FW}" y2="${FL / 2}"/>`,
      `<circle cx="${cx}" cy="${FL / 2}" r="${rc}"/>`,
      // top (attacking) end
      `<rect x="${cx - box.w / 2}" y="0" width="${box.w}" height="${box.d}"/>`,
      `<rect x="${cx - six.w / 2}" y="0" width="${six.w}" height="${six.d}"/>`,
      `<path d="M ${cx - arcDx} ${box.d} A ${rc} ${rc} 0 0 0 ${cx + arcDx} ${box.d}"/>`,
      `<rect x="${cx - 36.6}" y="-18" width="73.2" height="18"/>`,
      // bottom (own) end
      `<rect x="${cx - box.w / 2}" y="${FL - box.d}" width="${box.w}" height="${box.d}"/>`,
      `<rect x="${cx - six.w / 2}" y="${FL - six.d}" width="${six.w}" height="${six.d}"/>`,
      `<path d="M ${cx - arcDx} ${FL - box.d} A ${rc} ${rc} 0 0 1 ${cx + arcDx} ${FL - box.d}"/>`,
      `<rect x="${cx - 36.6}" y="${FL}" width="73.2" height="18"/>`,
      // corners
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
      `<g fill="none" stroke="${line}" stroke-width="3">${lines}</g>` +
      `<g fill="${line}">${spots}</g></g>`;
  }

  function headerSVG() {
    const sub = [state.formation, state.subtitle].filter(Boolean).join('  ·  ');
    return `<rect x="0" y="0" width="${VBW}" height="${HEADER}" fill="#1b1d1f"/>` +
      `<text x="${PAD}" y="56" font-size="38" font-weight="700" fill="#ffffff">${esc(state.title)}</text>` +
      `<text x="${PAD}" y="90" font-size="20" fill="#aab4bd">${esc(sub)}</text>`;
  }

  function arrowGeom(p, a) {
    const cx = FX + p.x, cy = FY + p.y;
    const len = Math.hypot(a.dx, a.dy) || 1;
    const ux = a.dx / len, uy = a.dy / len;
    return { x1: cx + ux * (R + 6), y1: cy + uy * (R + 6), x2: cx + a.dx, y2: cy + a.dy, len };
  }

  function arrowsSVG(exporting) {
    let out = '';
    state.players.forEach((p, i) => {
      p.arrows.forEach((a, j) => {
        const g = arrowGeom(p, a);
        if (g.len < R + 12) return;
        const isSel = !exporting && selArrow && selArrow[0] === i && selArrow[1] === j;
        const color = isSel ? '#42a5f5' : state.colors.arrow;
        out += `<g data-arrow="${i}:${j}" class="arrow">` +
          `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="${color}" stroke-width="5" ` +
          `stroke-linecap="round" opacity="0.9" marker-end="url(#${isSel ? 'head-sel' : 'head'})"/>` +
          (exporting ? '' : `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="transparent" stroke-width="22"/>`) +
          '</g>';
        if (isSel) {
          out += `<circle data-arrowend="${i}:${j}" class="handle" cx="${g.x2}" cy="${g.y2}" r="12" fill="#1e88e5" stroke="#fff" stroke-width="3"/>`;
        }
      });
    });
    return out;
  }

  function playerSVG(p, i, exporting) {
    const info = parsePlayer(p.text);
    const isGK = i === 0;
    const c = state.colors;
    const shirt = isGK ? c.gkShirt : c.shirt;
    const ring = isGK ? c.gkRing : c.ring;
    const tcol = isGK ? c.gkText : c.text;
    const cx = FX + p.x, cy = FY + p.y;
    const isSel = !exporting && selected === i;
    const center = info.number || p.label;
    const centerSize = info.number ? (info.number.length > 2 ? 22 : 26) : (center.length > 2 ? 16 : 19);

    let s = `<g data-player="${i}" class="player">`;
    if (isSel) s += `<circle cx="${cx}" cy="${cy}" r="${R + 6}" fill="none" stroke="#1e88e5" stroke-width="6"/>`;
    s += `<circle cx="${cx}" cy="${cy + 2}" r="${R}" fill="rgba(0,0,0,0.35)"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${shirt}" stroke="${ring}" stroke-width="4"/>`;
    s += `<text x="${cx}" y="${cy}" dy="0.35em" text-anchor="middle" font-size="${centerSize}" font-weight="700" fill="${tcol}">${esc(center)}</text>`;

    if (info.captain) {
      const bx = cx - R * 0.8, by = cy - R * 0.8;
      s += `<circle cx="${bx}" cy="${by}" r="11" fill="#ffd600" stroke="#222" stroke-width="2"/>` +
        `<text x="${bx}" y="${by}" dy="0.35em" text-anchor="middle" font-size="13" font-weight="800" fill="#222">C</text>`;
    }
    if (info.rating) {
      const w = info.rating.length * 9 + 14, bx = cx + R * 0.45, by = cy - R - 8;
      s += `<rect x="${bx}" y="${by}" width="${w}" height="22" rx="11" fill="${ratingColor(info.rating)}" stroke="#fff" stroke-width="2"/>` +
        `<text x="${bx + w / 2}" y="${by + 11}" dy="0.35em" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">${esc(info.rating)}</text>`;
    }

    const textAttrs = 'text-anchor="middle" stroke="rgba(0,0,0,0.65)" stroke-width="4" stroke-linejoin="round" paint-order="stroke"';
    let ty = cy + R + 24;
    const isEditing = editing && editing.i === i;
    if (!isEditing) {
      if (info.name) {
        s += `<text x="${cx}" y="${ty}" font-size="20" font-weight="700" fill="#fff" ${textAttrs}>${esc(info.name)}</text>`;
      } else if (isSel) {
        s += `<text x="${cx}" y="${ty}" font-size="15" fill="#cfe3ff" ${textAttrs}>Enter to edit</text>`;
      }
    }
    info.subs.forEach(sub => {
      ty += 21;
      const bits = [sub.name, sub.number, sub.rating ? `[${sub.rating}]` : ''].filter(Boolean).join(' ') +
        (sub.minute ? ` · ${sub.minute}'` : '');
      s += `<text x="${cx}" y="${ty}" font-size="15" font-weight="600" fill="#ffe082" ${textAttrs}>` +
        `<tspan fill="#ff8a80">⇄</tspan> ${esc(bits)}${sub.captain ? ' (C)' : ''}</text>`;
    });
    s += '</g>';

    if (isSel) {
      const hx = cx + R + 14, hy = cy - R - 14;
      s += `<g data-handle="${i}" class="handle"><circle cx="${hx}" cy="${hy}" r="13" fill="#1e88e5" stroke="#fff" stroke-width="3"/>` +
        `<path d="M ${hx - 5} ${hy + 5} L ${hx + 5} ${hy - 5} M ${hx - 1} ${hy - 5} L ${hx + 5} ${hy - 5} L ${hx + 5} ${hy + 1}" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>`;
    }
    return s;
  }

  function benchSVG() {
    const items = benchItems();
    if (!items.length) return '';
    const top = HEADER + FL + PAD * 2;
    let s = `<rect x="0" y="${top}" width="${VBW}" height="${benchHeight()}" fill="#1b1d1f"/>` +
      `<text x="${PAD}" y="${top + 42}" font-size="22" font-weight="700" fill="#fff">Substitutes</text>`;
    const colW = (VBW - PAD * 2) / 2;
    items.forEach((it, k) => {
      const x = PAD + (k % 2) * colW, y = top + 78 + Math.floor(k / 2) * 34;
      s += `<text x="${x}" y="${y}" font-size="18" fill="#e6e6e6">` +
        `<tspan font-weight="700" fill="#aab4bd">${esc(it.number || '–')}</tspan>  ${esc(it.name)}` +
        `${it.captain ? ' (C)' : ''}` +
        (it.rating ? `  <tspan fill="${ratingColor(it.rating)}" font-weight="700">${esc(it.rating)}</tspan>` : '') +
        (it.minute ? `  <tspan fill="#aab4bd">${esc(it.minute)}'</tspan>` : '') +
        '</text>';
    });
    return s;
  }

  function coachSVG() {
    if (!state.coach) return '';
    return `<text x="${VBW - PAD}" y="90" text-anchor="end" font-size="18" fill="#aab4bd">Coach: ${esc(state.coach)}</text>`;
  }

  function buildSVG(exporting) {
    const H = viewHeight();
    const marker = (id, color) =>
      `<marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">` +
      `<path d="M 0 0 L 10 5 L 0 10 z" fill="${color}"/></marker>`;
    const inner =
      `<defs>${marker('head', state.colors.arrow)}${marker('head-sel', '#42a5f5')}</defs>` +
      `<g font-family="${FONT.replace(/"/g, '')}">` +
      headerSVG() + coachSVG() + pitchSVG() + arrowsSVG(exporting) +
      state.players.map((p, i) => playerSVG(p, i, exporting)).join('') +
      benchSVG() + '</g>';
    return { inner, H };
  }

  function render() {
    const { inner, H } = buildSVG(false);
    svg.setAttribute('viewBox', `0 0 ${VBW} ${H}`);
    svg.innerHTML = inner;
    if (editing) positionEditor();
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
    pt.x = FX + p.x; pt.y = FY + p.y + R + 18;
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

  window.addEventListener('resize', () => { if (editing) positionEditor(); });

  // ---------- Keyboard ----------
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || editing) return;
    if (e.key === 'Enter' && selected !== null) {
      e.preventDefault(); startEdit(selected);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selArrow) {
      e.preventDefault();
      state.players[selArrow[0]].arrows.splice(selArrow[1], 1);
      selArrow = null; save(); render();
    } else if (e.key === 'Escape') {
      selected = null; selArrow = null; render();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      selected = selected === null ? 0 : (selected + (e.shiftKey ? 10 : 1)) % 11;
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

  function buildList() {
    list.innerHTML = '';
    state.players.forEach((p, i) => {
      const li = document.createElement('li');
      li.innerHTML =
        `<input class="pos" maxlength="4" value="${esc(p.label)}" title="Position label (shown when there's no number)">` +
        `<input class="name" value="${esc(p.text)}" placeholder="${i === 0 ? '(C) Gerrard 8 | Allen 28' : ''}">`;
      const [pos, name] = li.querySelectorAll('input');
      pos.addEventListener('input', () => { p.label = pos.value.toUpperCase(); save(); render(); });
      name.addEventListener('input', () => { p.text = name.value; save(); render(); });
      name.addEventListener('focus', () => { selected = i; selArrow = null; render(); });
      list.appendChild(li);
    });
  }
  function syncListValue(i) {
    const input = list.children[i] && list.children[i].querySelector('.name');
    if (input) input.value = state.players[i].text;
  }

  const select = $('formation');
  Object.keys(FORMATIONS).forEach(f => {
    const o = document.createElement('option');
    o.value = f; o.textContent = f;
    select.appendChild(o);
  });

  function applyFormation(name, keepLabels) {
    const slots = formationSlots(name);
    state.formation = name;
    state.players.forEach((p, i) => {
      p.x = slots[i].x; p.y = slots[i].y;
      if (!keepLabels) p.label = slots[i].label;
    });
  }

  function bindForm() {
    $('title').value = state.title;
    $('subtitle').value = state.subtitle;
    $('coach').value = state.coach;
    $('bench').value = state.bench;
    $('pitch').value = state.pitch;
    select.value = state.formation;
    Object.keys(state.colors).forEach(k => { $('c-' + k).value = state.colors[k]; });
    buildList();
  }

  ['title', 'subtitle', 'coach', 'bench'].forEach(id => {
    $(id).addEventListener('input', () => { state[id] = $(id).value; save(); render(); });
  });
  $('pitch').addEventListener('change', () => { state.pitch = $('pitch').value; save(); render(); });
  Object.keys(defaultState().colors).forEach(k => {
    $('c-' + k).addEventListener('input', e => { state.colors[k] = e.target.value; save(); render(); });
  });
  select.addEventListener('change', () => {
    applyFormation(select.value, false);
    buildList(); save(); render();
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

  // ---------- Export & share ----------
  function filename(ext) {
    const base = (state.title || 'lineup').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lineup';
    return `${base}.${ext}`;
  }
  function exportSVGString() {
    const { inner, H } = buildSVG(true);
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
  $('btn-svg').addEventListener('click', () => {
    download(new Blob([exportSVGString()], { type: 'image/svg+xml' }), filename('svg'));
  });
  $('btn-png').addEventListener('click', () => {
    const str = exportSVGString();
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
      canvas.toBlob(b => download(b, filename('png')), 'image/png');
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
  window.__lineup = { get state() { return state; }, render, exportSVGString };
})();
