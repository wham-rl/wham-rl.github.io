/* Shared helpers for the WHAM page: data, sprites, a tiny SVG chart kit, tooltip, theme. */
(function () {
  const W = (window.W = window.W || {});
  W.D = window.WHAM_DATA || {};
  W.NS = 'http://www.w3.org/2000/svg';
  W.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  W.css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  W.$ = sel => document.querySelector(sel);

  W.svg = (tag, attrs = {}, parent = null) => {
    const node = document.createElementNS(W.NS, tag);
    for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) node.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(node);
    return node;
  };
  W.html = (tag, attrs = {}, parent = null, text = null) => {
    const node = document.createElement(tag);
    for (const k in attrs) {
      if (k === 'class') node.className = attrs[k];
      else if (attrs[k] !== undefined && attrs[k] !== null) node.setAttribute(k, attrs[k]);
    }
    if (text !== null) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  };
  // SVG text; `_x`, `_{..}`, `^x`, `^{..}` become sub/superscript tspans (dy shifts work in every browser).
  W.svgRich = (t, str) => {
    W.clear(t);
    const re = /([_^])(\{[^}]*\}|[^\s{}()|,.;:=+·]+?)(?=[\s{}()|,.;:=+·]|$|[_^])/g;
    let last = 0, shift = 0, m;
    const add = (txt, kind) => {
      const want = kind === '_' ? 3 : kind === '^' ? -5 : 0;
      const ts = W.svg('tspan', {}, t);
      if (want !== shift) { ts.setAttribute('dy', want - shift); shift = want; }
      if (kind) ts.setAttribute('font-size', '0.75em');
      ts.textContent = txt;
    };
    while ((m = re.exec(str))) {
      if (m.index > last) add(str.slice(last, m.index));
      add(m[2].replace(/^\{|\}$/g, ''), m[1]);
      last = m.index + m[0].length;
    }
    if (last < str.length || shift) add(str.slice(last) || '\u200b');
    return t;
  };
  W.text = (parent, x, y, str, attrs = {}) => {
    const t = W.svg('text', { x, y, ...attrs }, parent);
    if (/[_^]/.test(String(str))) W.svgRich(t, String(str));
    else t.textContent = str;
    return t;
  };
  W.clear = node => { while (node.firstChild) node.removeChild(node.firstChild); };

  // ------------------------------------------------------------------ numbers & scales
  W.scale = (d0, d1, r0, r1) => {
    const f = v => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
    f.inv = p => d0 + ((p - r0) / (r1 - r0 || 1)) * (d1 - d0);
    f.domain = [d0, d1];
    f.range = [r0, r1];
    return f;
  };
  W.niceTicks = (lo, hi, count = 5) => {
    const span = hi - lo || 1;
    const step0 = span / count;
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= count) || 10 * mag;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  };
  W.fmt = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? '–' : Number(v).toFixed(d));
  W.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  W.line = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
  W.area = (pts, base) => W.line(pts) + 'L' + pts[pts.length - 1][0].toFixed(1) + ',' + base + 'L' + pts[0][0].toFixed(1) + ',' + base + 'Z';
  W.band = (xs, lo, hi) => {
    const top = xs.map((x, i) => [x, hi[i]]);
    const bot = xs.map((x, i) => [x, lo[i]]).reverse();
    return W.line(top) + bot.map(p => 'L' + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('') + 'Z';
  };

  // Axis helpers draw hairline grids and muted tick labels.
  W.yAxis = (g, y, ticks, x0, x1, fmt = v => v) => {
    const grid = W.svg('g', { class: 'grid' }, g);
    ticks.forEach(v => {
      W.svg('line', { x1: x0, x2: x1, y1: y(v), y2: y(v) }, grid);
      W.text(g, x0 - 6, y(v) + 4.5, fmt(v), { 'text-anchor': 'end' });
    });
  };
  W.xAxis = (g, x, ticks, y0, fmt = v => v, opts = {}) => {
    ticks.forEach(v => {
      if (opts.tick !== false) W.svg('line', { x1: x(v), x2: x(v), y1: y0, y2: y0 + 4, stroke: W.css('--rule') }, g);
      W.text(g, x(v), y0 + 15, fmt(v), { 'text-anchor': 'middle' });
    });
  };

  // ------------------------------------------------------------------ sprites
  const cache = {};
  W.image = src => {
    if (!cache[src]) {
      cache[src] = new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }
    return cache[src];
  };
  W.sheet = meta => W.image('assets/' + meta.file).then(img => ({ img, ...meta }));
  // Draw frame `index` of a sprite sheet. The canvas holds the frame at an integer multiple k, at least as large as
  // it is on screen, so the browser only ever scales it down (smoothly): game pixels stay square at any display size.
  // The context stays scaled by k, so callers keep drawing in frame pixels.
  W.draw = (canvas, sheet, index) => {
    if (!sheet || !sheet.img || index < 0 || index >= sheet.n) return;
    const k = Math.max(1, Math.ceil(canvas.clientWidth * (window.devicePixelRatio || 1) / sheet.w));
    if (canvas.width !== sheet.w * k) { canvas.width = sheet.w * k; canvas.height = sheet.h * k; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const c = index % sheet.cols, r = Math.floor(index / sheet.cols);
    ctx.drawImage(sheet.img, c * sheet.w, r * sheet.h, sheet.w, sheet.h, 0, 0, sheet.w, sheet.h);
  };
  // A canvas laid over an SVG figure at viewBox coordinates (the SVG sits in a `.stack` wrapper):
  // game frames inside a chart are drawn by W.draw like every other frame.
  W.frameOver = (svg, x, y, size, cls = '') => {
    const vb = svg.viewBox.baseVal;
    const canvas = W.html('canvas', { class: 'px over ' + cls }, svg.parentNode);
    canvas.style.left = (100 * x / vb.width) + '%';
    canvas.style.top = (100 * y / vb.height) + '%';
    canvas.style.width = (100 * size / vb.width) + '%';
    return canvas;
  };
  W.blank = canvas => { const ctx = canvas.getContext('2d'); ctx.fillStyle = '#0b0f13'; ctx.fillRect(0, 0, canvas.width, canvas.height); };

  // Crafter metadata: achievement and action sprites (Craftax assets, MIT).
  const S = name => 'assets/sprites/crafter/' + name + '.png';
  W.sprite = S;
  W.ACH = {
    collect_wood: ['Collect wood', 'wood'], place_table: ['Place table', 'table'], eat_cow: ['Eat cow', 'cow'],
    collect_sapling: ['Collect sapling', 'sapling'], collect_drink: ['Collect drink', 'drink'],
    make_wood_pickaxe: ['Wood pickaxe', 'wood_pickaxe'], make_wood_sword: ['Wood sword', 'wood_sword'],
    place_plant: ['Place plant', 'plant'], defeat_zombie: ['Defeat zombie', 'zombie'], collect_stone: ['Collect stone', 'stone'],
    place_stone: ['Place stone', 'stone'], eat_plant: ['Eat plant', 'plant-ripe'], defeat_skeleton: ['Defeat skeleton', 'skeleton'],
    make_stone_pickaxe: ['Stone pickaxe', 'stone_pickaxe'], make_stone_sword: ['Stone sword', 'stone_sword'],
    wake_up: ['Wake up', 'player-sleep'], place_furnace: ['Place furnace', 'furnace'], collect_coal: ['Collect coal', 'coal'],
    collect_iron: ['Collect iron', 'iron'], collect_diamond: ['Collect diamond', 'diamond'],
    make_iron_pickaxe: ['Iron pickaxe', 'iron_pickaxe'], make_iron_sword: ['Iron sword', 'iron_sword'],
  };
  W.achLabel = name => (W.ACH[name] ? W.ACH[name][0] : name.replace(/_/g, ' '));
  W.achSprite = name => S(W.ACH[name] ? W.ACH[name][1] : 'unknown');
  W.ACT = {
    noop: ['noop', null, '·'], left: ['left', null, '←'], right: ['right', null, '→'], up: ['up', null, '↑'], down: ['down', null, '↓'],
    do: ['interact', null, 'do'], sleep: ['sleep', 'player-sleep'], place_stone: ['place stone', 'stone'], place_table: ['place table', 'table'],
    place_furnace: ['place furnace', 'furnace'], place_plant: ['place plant', 'sapling'], make_wood_pickaxe: ['wood pickaxe', 'wood_pickaxe'],
    make_stone_pickaxe: ['stone pickaxe', 'stone_pickaxe'], make_iron_pickaxe: ['iron pickaxe', 'iron_pickaxe'],
    make_wood_sword: ['wood sword', 'wood_sword'], make_stone_sword: ['stone sword', 'stone_sword'], make_iron_sword: ['iron sword', 'iron_sword'],
  };
  W.actLabel = name => (W.ACT[name] ? W.ACT[name][0] : name);
  W.actIcon = (name, parent) => {
    const spec = W.ACT[name];
    if (spec && spec[1]) return W.html('img', { src: S(spec[1]), alt: '' }, parent);
    return W.html('span', { class: 'glyph' }, parent, spec ? spec[2] : '?');
  };
  // Plain text with _x / _{..} subscripts and ^x / ^{..} superscripts, built as DOM nodes (no innerHTML).
  W.rich = (parent, str) => {
    const re = /([_^])(\{[^}]*\}|[^\s{}()|,.;:]+?)(?=[\s{}()|,.;:]|$|[_^])/g;
    let last = 0, m;
    while ((m = re.exec(str))) {
      if (m.index > last) parent.appendChild(document.createTextNode(str.slice(last, m.index)));
      const body = m[2].startsWith('{') ? m[2].slice(1, -1) : m[2];
      W.html(m[1] === '_' ? 'sub' : 'sup', {}, parent, body);
      last = m.index + m[0].length;
    }
    if (last < str.length) parent.appendChild(document.createTextNode(str.slice(last)));
    return parent;
  };
  W.INV = ['health', 'food', 'drink', 'energy', 'sapling', 'wood', 'stone', 'coal', 'iron', 'diamond',
    'wood_pickaxe', 'stone_pickaxe', 'iron_pickaxe', 'wood_sword', 'stone_sword', 'iron_sword'];

  // ------------------------------------------------------------------ episode helpers
  // Bottleneck scores. 'table' (default) is the trained agent's rule: the boundary-modulated score
  // B_dual = B (omega1 + omega2 delta_t), taken as its maximum over the replays of the episode, because a stride
  // point enters T(ep) when it fires in any replay. 'eq5' is the raw B(t) of Eq. 5, also as its maximum over replays,
  // so the two modes differ only by the boundary head (which can attenuate a peak, never create one).
  W.bscore = (mode = 'table') => (mode === 'eq5' ? W.D.episode.stride_points.B_max : W.D.episode.stride_points.B_dual_max);
  // Bottleneck stride indices: score above mu_B + k * sigma_B (the trained agent uses k = 1).
  W.bottlenecks = (k = 1, mode = 'table') => {
    const E = W.D.episode, thr = E.mu_b + k * E.sigma_b;
    return W.bscore(mode).map((v, i) => (v > thr ? i : -1)).filter(i => i >= 0);
  };
  // The stride point the page opens on: the largest bottleneck score among states with exported probes and dreams.
  W.headline = () => {
    const E = W.D.episode, B = W.bscore();
    const keys = E.sequels.map(s => s.index);
    return keys.reduce((best, i) => (B[i] > B[best] ? i : best), keys[0]);
  };
  W.threshold = (k = 1) => W.D.episode.mu_b + k * W.D.episode.sigma_b;
  W.strideOf = t => Math.round(t / W.D.episode.stride);
  // The next tech-tree achievement unlocked within `ahead` steps of t (depth >= 1 first, else any).
  // An achievement first visible at frame s was produced by the action at s - 1, so it lies ahead of t iff s > t.
  W.nextUnlock = (t, ahead = 12) => {
    const E = W.D.episode;
    const soon = Object.entries(E.unlock).filter(([, s]) => s > t && s <= t + ahead).sort((a, b) => a[1] - b[1]);
    const deep = soon.filter(([n]) => E.depth[n] >= 1);
    return (deep[0] || soon[0] || [null])[0];
  };
  W.unlocksBetween = (t0, t1) => Object.entries(W.D.episode.unlock).filter(([, s]) => s >= t0 && s <= t1).sort((a, b) => a[1] - b[1]);

  // Return distributions P(G | do(A=a), s) per stride point and action, stored as uint8 (row max = 255).
  let dists = null;
  W.dists = () => {
    if (dists) return dists;
    const E = W.D.episode, R = E.returns;
    const raw = atob(R.q), u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const A = E.actions.length, B = R.bins.length;
    const get = (s, a) => {
      const out = new Float64Array(B);
      let sum = 0;
      for (let b = 0; b < B; b++) { out[b] = (u8[(s * A + a) * B + b] / 255) * R.scale[s][a]; sum += out[b]; }
      for (let b = 0; b < B; b++) out[b] /= sum || 1;
      return out;
    };
    const mixture = s => {
      const out = new Float64Array(B);
      for (let a = 0; a < A; a++) { const d = get(s, a); for (let b = 0; b < B; b++) out[b] += d[b] / A; }
      return out;
    };
    dists = { A, B, bins: R.bins, get, mixture };
    return dists;
  };

  // ------------------------------------------------------------------ tooltip
  const tip = () => document.getElementById('tooltip');
  W.tip = (x, y, build) => {
    const node = tip();
    W.clear(node);
    build(node);
    node.classList.add('show');
    const pad = 14, w = node.offsetWidth, h = node.offsetHeight;
    let left = x + pad, top = y + pad;
    if (left + w > window.innerWidth - 8) left = x - w - pad;
    if (top + h > window.innerHeight - 8) top = y - h - pad;
    node.style.left = Math.max(8, left) + 'px';
    node.style.top = Math.max(8, top) + 'px';
  };
  W.untip = () => tip().classList.remove('show');
  W.tipRow = (parent, color, value, label) => {
    const row = W.html('div', { class: 'row' }, parent);
    if (color) { const ln = W.html('span', { class: 'ln' }, row); ln.style.background = color; }
    W.html('span', { class: 'v' }, row, value);
    W.rich(W.html('span', {}, row), String(label));
    return row;
  };

  // SVG pointer position in viewBox units.
  W.svgPoint = (svg, evt) => {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  };

  // Run `start`/`stop` when a node enters/leaves the viewport (animations only run when visible).
  W.whenVisible = (node, start, stop) => {
    if (!('IntersectionObserver' in window)) { start(); return; }
    new IntersectionObserver(entries => entries.forEach(e => (e.isIntersecting ? start() : stop && stop())), { threshold: 0.15 }).observe(node);
  };

  // Segmented control: buttons with data-v, one pressed.
  W.segmented = (node, onChange) => {
    node.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
      node.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      onChange(btn.dataset.v);
    }));
  };

  // Re-render hooks for theme changes (charts read CSS variables at draw time).
  W.redraws = [];
  W.onTheme = fn => W.redraws.push(fn);
  W.setupTheme = () => {
    const btn = document.getElementById('theme-btn');
    const root = document.documentElement;
    const fromUrl = (location.search.match(/[?&]theme=(dark|light)\b/) || [])[1];
    const saved = fromUrl || (() => { try { return localStorage.getItem('wham-theme'); } catch (e) { return null; } })();
    if (saved) root.setAttribute('data-theme', saved);
    const isDark = () => root.getAttribute('data-theme') === 'dark' ||
      (!root.getAttribute('data-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const label = () => { btn.textContent = isDark() ? 'Light' : 'Dark'; };
    label();
    btn.addEventListener('click', () => {
      const next = isDark() ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('wham-theme', next); } catch (e) { /* storage unavailable */ }
      label();
      W.redraws.forEach(fn => fn());
    });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { label(); W.redraws.forEach(fn => fn()); });
    // frames are drawn at the size they have on screen (W.draw), so a new page width needs a redraw too
    let width = window.innerWidth, timer = null;
    window.addEventListener('resize', () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(() => W.redraws.forEach(fn => fn()), 150);
    });
  };
})();
