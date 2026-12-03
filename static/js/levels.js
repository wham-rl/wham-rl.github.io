/* Figure 3: the three questions WHAM asks its world model, one per rung of Pearl's ladder, at any moment
   of the episode in Figure 1. Level 1 compares what the model expected with what it perceived (I1),
   level 2 intervenes on the action (I2), level 3 inpaints part of the state and checks whether the
   predicted return moves (I3). The timeline shows all three signals and the replay priority p(t) they form. */
(function () {
  const W = window.W;
  const COLOR = { 1: '--obs', 2: '--wham', 3: '--lat' };  // level -> signal colour
  const rgba = (hex, a) => {
    const h = hex.replace('#', ''), n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
  const PLACE = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];

  W.levels = function () {
    const E = W.D.episode;
    if (!E || !E.stride_points.i3) return;
    const sp = E.stride_points, S = sp.t.length, A = E.actions.length;
    // all three signals from the same replay of the episode (the one whose probes and inpaintings are exported)
    const i1 = E.step.i1, i2 = sp.i2_first, i3 = sp.i3;
    // p(t), Eq. 4, with each signal normalised by its mean over this episode (training uses running means).
    const m1 = mean(i1.slice(1)), m2 = mean(i2), m3 = mean(i3);
    const [a1, a2, a3] = E.alpha;
    const prio = sp.t.map((t, s) => Math.max(a1 * i1[t] / m1 + a2 * i2[s] / m2 + a3 * i3[s] / m3 + E.epsilon, E.epsilon));
    const bns = W.bottlenecks();
    const inpaintAt = Object.fromEntries(E.inpaint.map(p => [p.index, p]));
    const sheets = {};
    // Each level opens on a moment where its signal fires: the largest surprise while the agent is awake, the
    // headline bottleneck, the exported state with the largest I3. Once the reader picks a moment, it is kept.
    const sleeping = E.meta_keys.indexOf('sleeping');
    const awake = [...Array(E.T).keys()].filter(k => k > 0 && !E.step.meta[k][sleeping]);
    const defaults = {
      1: awake.reduce((b, k) => (i1[k] > i1[b] ? k : b), awake[0]),
      2: sp.t[W.headline()],
      3: E.inpaint.reduce((b, p) => (i3[p.index] > i3[b.index] ? p : b), E.inpaint[0]).t,
    };
    // heat overlays share one scale per signal over the episode, so a quiet moment looks quiet
    const scale1 = quantile(E.step.i1_map.slice(1).flat(), 0.98), scale3 = quantile(sp.i3_map.flat(), 0.98);
    let level = 1, t = defaults[1], picked = false, patch = null, showHeat = true;

    // ---------------------------------------------------------------- level switch and key moments
    W.segmented(W.$('#lv-level'), v => {
      level = +v;
      t = picked ? (level > 1 ? sp.t[W.clamp(W.strideOf(t), 0, S - 1)] : t) : defaults[level];
      patch = null;
      render();
    });
    const chips = W.$('#lv-presets');
    E.inpaint.forEach(p => {
      const next = W.nextUnlock(p.t), bn = bns.includes(p.index);
      const chip = W.html('button', { class: 'chip', type: 'button', 'aria-pressed': 'false' }, chips);
      if (next) W.html('img', { src: W.achSprite(next), alt: '' }, chip); else W.html('span', { class: 'dot' + (bn ? ' bn' : '') }, chip);
      chip.appendChild(document.createTextNode(next ? `t = ${p.t} · ${W.achLabel(next).toLowerCase()}` : `t = ${p.t} · ${bn ? 'bottleneck' : 'routine'}`));
      if (next) chip.title = `just before ${W.achLabel(next).toLowerCase()} is unlocked`;
      chip.dataset.t = p.t;
      chip.addEventListener('click', () => { t = p.t; picked = true; patch = null; render(); });
    });

    // ---------------------------------------------------------------- timeline: I1, I2, I3 and p(t)
    const tl = W.$('#lv-timeline');
    const x = W.scale(0, E.T, 104, 1050);
    const rows = [
      { key: 1, label: 'I_1 seeing', values: i1, per: 'step', color: '--obs', top: 4 },
      { key: 2, label: 'I_2 doing', values: i2, per: 'stride', color: '--wham', top: 44 },
      { key: 3, label: 'I_3 imagining', values: i3, per: 'stride', color: '--lat', top: 84 },
      { key: 0, label: 'p(t) priority', values: prio, per: 'stride', color: '--det', top: 124 },
    ];
    function drawTimeline() {
      W.clear(tl);
      const g = W.svg('g', {}, tl);
      const bw = Math.max(2, (x(E.stride) - x(0)) * 0.62);
      rows.forEach(row => {
        const h = 32, base = row.top + h, cap = quantile(row.values, 0.985) || 1;
        const y = v => base - (h - 2) * Math.min(1, v / cap);
        // the selected level's signal and the priority are drawn in full, the other two signals recede
        const active = row.key === level || row.key === 0;
        const rg = W.svg('g', { opacity: active ? 1 : 0.3 }, g);
        W.text(rg, 0, row.top + 21, row.label, { class: row.key === level ? 'lbl-strong' : 'lbl' });
        W.svg('line', { x1: 104, x2: 1050, y1: base, y2: base, stroke: W.css('--rule') }, rg);
        const color = W.css(row.color);
        if (row.per === 'step') {
          W.svg('path', { d: W.area(row.values.map((v, k) => [x(k), y(v)]), base), fill: rgba(color, 0.22), stroke: color, 'stroke-width': 1 }, rg);
        } else {
          row.values.forEach((v, s) => W.svg('rect', { x: x(sp.t[s]) - bw / 2, y: y(v), width: bw, height: base - y(v), rx: 1,
            fill: row.key === 2 && bns.includes(s) ? W.css('--bn') : color }, rg));
        }
        row.values.forEach((v, k) => { if (v > cap) W.svg('path', { d: `M${x(row.per === 'step' ? k : sp.t[k]) - 3},${row.top + 3}l3,-3l3,3`, fill: 'none', stroke: color }, rg); });
      });
      E.inpaint.forEach(p => W.svg('circle', { cx: x(p.t), cy: 165, r: 2.8, fill: W.css('--ink2') }, g));
      Object.entries(E.unlock).forEach(([name, s]) => {
        if (E.depth[name] < 2) return;
        W.svg('image', { href: W.achSprite(name), x: x(s) - 10, y: 172, width: 20, height: 20, style: 'image-rendering:pixelated' }, g);
      });
      W.svg('line', { x1: x(t), x2: x(t), y1: 0, y2: 160, class: 'playhead' }, g);
      W.svg('rect', { class: 'hit', x: 104, y: 0, width: 946, height: 200 }, g);
    }
    const pick = evt => {
      const raw = W.clamp(Math.round(x.inv(W.svgPoint(tl, evt).x)), 0, E.T - 1);
      return level === 1 ? raw : sp.t[W.clamp(W.strideOf(raw), 0, S - 1)];
    };
    tl.addEventListener('click', evt => { t = pick(evt); picked = true; patch = null; render(); });
    tl.addEventListener('pointermove', evt => {
      const tt = pick(evt), s = W.clamp(W.strideOf(tt), 0, S - 1);
      W.tip(evt.clientX, evt.clientY, node => {
        W.html('div', { class: 'v' }, node, 't = ' + tt);
        W.tipRow(node, W.css('--obs'), W.fmt(i1[tt], 2), 'I_1 (nats per token cell)');
        W.tipRow(node, W.css('--wham'), W.fmt(i2[s], 3), 'I_2 at t = ' + sp.t[s]);
        W.tipRow(node, W.css('--lat'), W.fmt(i3[s], 3), 'I_3 at t = ' + sp.t[s]);
        W.tipRow(node, W.css('--det'), W.fmt(prio[s], 2), 'p(t)');
      });
    });
    tl.addEventListener('pointerleave', W.untip);

    // ---------------------------------------------------------------- graphical model of the active level
    // Variables are circles (latents) or squares (memory h); the model parts that compute them are pills on the way:
    // f_φ the TSSM, p_φ the dynamics predictor, q_φ the encoder, V_ψ the critic, MaskGIT the inpainting predictor.
    const gm = W.$('#lv-pgm');
    const nodes = {};
    let back;  // group boxes go behind everything else
    function node(id, kind, cx, cy, text, opt = {}) {
      const g = W.svg('g', { class: 'n ' + kind }, gm);
      const rect = kind.startsWith('det') || kind.startsWith('box');
      const w = opt.w || 40, h = opt.h || 40, r = opt.r || 20;
      if (rect) W.svg('rect', { x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: kind.startsWith('det') ? 4 : 9 }, g);
      else W.svg('circle', { cx, cy, r }, g);
      W.svgRich(W.svg('text', { x: cx, y: cy }, g), text);
      // caption below the node, or above it with opt.above, or at an explicit height opt.capY
      const capY = opt.capY ?? (opt.above ? cy - (rect ? h / 2 : r) - 8 : cy + (rect ? h / 2 : r) + 16);
      if (opt.cap) W.svgRich(W.svg('text', { x: cx, y: capY, class: 'elabel' }, g), opt.cap);
      nodes[id] = { cx, cy, r, w, h, rect };
    }
    function fn(id, cx, cy, text, w = 46, cls = '') {
      const g = W.svg('g', { class: 'fn ' + cls }, gm);
      W.svg('rect', { x: cx - w / 2, y: cy - 12, width: w, height: 24, rx: 12 }, g);
      W.svgRich(W.svg('text', { x: cx, y: cy + 4.5 }, g), text);
      nodes[id] = { cx, cy, w, h: 24, rect: true };
    }
    // a rounded box around (z, h): the model state s
    function group(id, members, label) {
      const ext = members.map(m => nodes[m]).map(n => (n.rect ? [n.cx - n.w / 2, n.cy - n.h / 2, n.cx + n.w / 2, n.cy + n.h / 2] : [n.cx - n.r, n.cy - n.r, n.cx + n.r, n.cy + n.r]));
      const x0 = Math.min(...ext.map(e => e[0])) - 11, y0 = Math.min(...ext.map(e => e[1])) - 11;
      const x1 = Math.max(...ext.map(e => e[2])) + 11, y1 = Math.max(...ext.map(e => e[3])) + 11;
      W.svg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 14, class: 'sbox' }, back);
      W.svgRich(W.svg('text', { x: x0 + 4, y: y0 - 6, class: 'slabel' }, back), label);
      nodes[id] = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, rect: true, group: true };
    }
    function edge(from, to, cls = '', label = '') {
      let a = nodes[from];
      const b = nodes[to];
      const end = (n, ux, uy) => {
        const k = n.rect ? Math.min(Math.abs(ux) > 1e-6 ? n.w / 2 / Math.abs(ux) : 1e9, Math.abs(uy) > 1e-6 ? n.h / 2 / Math.abs(uy) : 1e9) : n.r;
        return [n.cx + ux * (k + 2), n.cy + uy * (k + 2)];
      };
      // out of a state box: leave it straight towards the target when the target sits beside the box
      if (a.group && Math.abs(b.cy - a.cy) < a.h / 2) a = { ...a, cy: b.cy, h: 0 };
      if (a.group && Math.abs(b.cx - a.cx) < a.w / 2) a = { ...a, cx: b.cx, w: 0 };
      const dx = b.cx - a.cx, dy = b.cy - a.cy, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const [sx, sy] = end(a, ux, uy), [ex, ey] = end(b, -ux, -uy);
      const bx = ex - ux * 8, by = ey - uy * 8;
      W.svg('path', { d: `M${sx},${sy} L${bx},${by}`, class: 'e ' + cls }, gm);
      const color = cls.includes('inf') ? '--lat' : cls.includes('act') ? '--wham' : cls.includes('rew') ? '--rew' : /cut|faint/.test(cls) ? '--faint' : '--ink2';
      W.svg('polygon', { points: `${ex},${ey} ${bx - uy * 4},${by + ux * 4} ${bx + uy * 4},${by - ux * 4}`, fill: W.css(color) }, gm);
      const mx = (sx + ex) / 2, my = (sy + ey) / 2, vertical = Math.abs(dy) > Math.abs(dx);
      // the cut of an intervention sits on the edge; a label goes above a horizontal edge, left of a vertical one
      if (cls.includes('cut')) W.svg('text', { x: mx, y: my + 5.5, class: 'cutmark' }, gm).textContent = '✕';
      if (label) W.svgRich(W.svg('text', { x: vertical ? mx - 8 : mx, y: vertical ? my + 4 : my - 8, class: 'elabel', 'text-anchor': vertical ? 'end' : 'middle' }, gm), label);
    }
    function signal(id, cx, cy, text, color) {
      const g = W.svg('g', {}, gm);
      const w = Math.max(100, 8.2 * text.replace(/[_{}]/g, '').length + 30);
      W.svg('rect', { x: cx - w / 2, y: cy - 19, width: w, height: 38, rx: 19, fill: rgba(W.css(color), 0.14), stroke: W.css(color), 'stroke-width': 1.8 }, g);
      W.svgRich(W.svg('text', { x: cx, y: cy + 5, 'text-anchor': 'middle', 'font-size': 15, fill: W.css('--ink'), 'font-family': 'var(--sans)', 'font-weight': 700 }, g), text);
      nodes[id] = { cx, cy, w, h: 38, rect: true };
    }
    function legend(text) { W.svgRich(W.svg('text', { x: 235, y: 330, class: 'legend' }, gm), text); }

    function drawModel() {
      W.clear(gm);
      Object.keys(nodes).forEach(k => delete nodes[k]);
      back = W.svg('g', {}, gm);
      // Every level is laid out on straight rows and columns; the moving dashes mark the path the question follows.
      if (level === 1) {
        // top row: what memory expects (prior); bottom row: what the image says (posterior); the KL sits between them
        node('z0', 'lat post', 42, 52, 'z_{t-1}');
        node('a0', 'act', 42, 132, 'a_{t-1}');
        fn('f', 128, 92, 'f_φ');
        node('h', 'det', 212, 92, 'h_t');
        fn('p', 296, 92, 'p_φ');
        node('zp', 'lat', 386, 92, 'ẑ_t', { cap: 'expected', above: true });
        node('o', 'obs', 42, 252, 'o_t', { cap: 'image' });
        fn('q', 212, 252, 'q_φ');
        node('zq', 'lat post', 386, 252, 'z_t', { cap: 'perceived' });
        signal('i', 386, 172, 'I_1 = KL(q ‖ p)', '--obs');
        edge('z0', 'f'); edge('a0', 'f', 'act'); edge('f', 'h');
        edge('h', 'p', 'flow'); edge('p', 'zp', 'flow');
        edge('o', 'q', 'inf flow'); edge('q', 'zq', 'inf flow');
        edge('zp', 'i', 'flow'); edge('zq', 'i', 'flow');
        legend('f_φ TSSM · p_φ dynamics predictor · q_φ encoder');
      } else if (level === 2) {
        // do(A = a) cuts the policy's edge into the action; one model step and the critic give P(G | do(a))
        node('z', 'lat post', 50, 60, 'z_t');
        node('h', 'det', 50, 140, 'h_t');
        group('s', ['z', 'h'], 's_t');
        fn('f', 178, 100, 'f_φ, p_φ', 76);
        node('z1', 'lat', 304, 64, 'ẑ_{t+1}', { r: 24 });
        node('h1', 'det', 304, 140, 'h_{t+1}', { w: 56 });
        group('s1', ['z1', 'h1'], 'ŝ_{t+1}');
        fn('v', 400, 100, 'V_ψ');
        node('g', 'rew', 400, 180, 'G');
        signal('i', 400, 262, 'I_2 = 𝔼_a KL', '--wham');
        node('pi', 'box', 50, 262, 'π', { w: 40, h: 36, cap: 'policy' });
        node('a', 'act', 178, 262, 'A_t', { cap: 'do(A = a), each of 17 actions' });
        edge('s', 'pi', 'faint'); edge('pi', 'a', 'cut');
        edge('s', 'f'); edge('a', 'f', 'act flow'); edge('f', 's1', 'flow');
        edge('s1', 'v', 'rew flow'); edge('v', 'g', 'rew flow');
        edge('g', 'i', 'flow', 'P(G | do(a))');
        legend('f_φ TSSM · p_φ dynamics predictor · V_ψ critic');
      } else {
        // left column: the factual state; right column: the same state with one patch redrawn; both take the factual action
        node('z', 'lat post', 62, 56, 'z_t');
        node('h', 'det', 62, 136, 'h_t');
        group('s', ['z', 'h'], 's_t');
        fn('m', 235, 56, 'MaskGIT', 84, 'up');
        node('zt', 'lat', 408, 56, 'z̃_t');
        node('h2', 'det', 408, 136, 'h_t');
        group('s2', ['zt', 'h2'], 's̃_t');
        node('a', 'act', 235, 214, 'a_t', { cap: 'factual action', above: true });
        fn('f1', 62, 214, 'f_φ, p_φ, V_ψ', 104);
        fn('f2', 408, 214, 'f_φ, p_φ, V_ψ', 104);
        node('g', 'rew', 62, 284, 'G');
        node('gt', 'rew', 408, 284, 'G′');
        signal('i', 235, 284, 'I_3 = KL(G ‖ G′)', '--lat');
        edge('s', 'm', 'flow', 'mask 2×2'); edge('m', 'zt', 'flow', 'inpaint');
        edge('s', 'f1'); edge('s2', 'f2', 'flow');
        edge('a', 'f1', 'act'); edge('a', 'f2', 'act');
        edge('f1', 'g', 'rew'); edge('f2', 'gt', 'rew flow');
        edge('g', 'i', 'flow'); edge('gt', 'i', 'flow');
        legend('one model step (f_φ TSSM, p_φ dynamics) and the critic V_ψ');
      }
    }

    // ---------------------------------------------------------------- frames
    const panels = W.$('#lv-panels');
    function frameBox(parent, title, sub) {
      const box = W.html('div', { class: 'lv-frame' }, parent);
      const wrap = W.html('div', { class: 'frame' }, box);
      const canvas = W.html('canvas', { class: 'px', width: 64, height: 64 }, wrap);
      const cap = W.html('div', { class: 'cap' }, box);
      W.rich(W.html('b', {}, cap), title);
      if (sub) { cap.appendChild(document.createElement('br')); W.rich(W.html('span', {}, cap), sub); }
      return { canvas, cap, box };
    }
    // Shade the 4x4 token cells of a 64x64 frame by `values` (`top` and above -> alpha 0.5) and outline `outline` = [r, c, size].
    function overlay(canvas, values, top, color, outline) {
      const ctx = canvas.getContext('2d');
      if (values) values.forEach((v, k) => { ctx.fillStyle = rgba(color, 0.5 * Math.min(1, v / top)); ctx.fillRect((k % 4) * 16, Math.floor(k / 4) * 16, 16, 16); });
      if (outline) {
        ctx.strokeStyle = color; ctx.lineWidth = 1.5;
        ctx.strokeRect(outline[1] * 16 + 0.75, outline[0] * 16 + 0.75, outline[2] * 16 - 1.5, outline[2] * 16 - 1.5);
      }
    }
    const read = W.$('#lv-read');
    // a 4x4 token cell in words; the bottom row of tokens covers the inventory bar
    function region(k) {
      const r = Math.floor(k / 4), c = k % 4;
      if (r === 3) return 'the inventory bar at the bottom';
      return `the ${['top', 'upper middle', 'lower middle'][r]} ${['left', 'center-left', 'center-right', 'right'][c]} cell of the view`;
    }

    function drawLevel1() {
      const map = E.step.i1_map[t], k = map.indexOf(Math.max(...map));
      const f1 = frameBox(panels, 'Image o_t', 'what the agent sees');
      const f2 = frameBox(panels, 'Expected: mode of p_φ(z_t | h_t)', 'decoded, from memory alone');
      const f3 = frameBox(panels, 'Perceived: z_t ~ q_φ(z_t | o_t)', 'decoded, after seeing o_t');
      W.draw(f1.canvas, sheets.real, t);
      if (showHeat) overlay(f1.canvas, map, scale1, W.css('--obs'));
      const toggle = W.html('label', { class: 'lv-toggle' }, f1.box);
      const box = W.html('input', { type: 'checkbox' }, toggle);
      box.checked = showHeat;
      toggle.appendChild(document.createTextNode(' shade the surprise per token'));
      box.addEventListener('change', () => { showHeat = box.checked; render(); });
      W.draw(f2.canvas, sheets.prior, t);
      W.draw(f3.canvas, sheets.recon, t);
      const med = quantile(i1.slice(1), 0.5);
      read.textContent = '';
      W.rich(read, `I_1(t = ${t}) = ${W.fmt(i1[t], 2)} nats per token cell, ${W.fmt(i1[t] / med, 1)}× the episode median. ` +
        (t === 0 ? 'At the first frame the memory is empty, so everything is a surprise. ' :
          `Most of it comes from ${region(k)} (shaded). `) +
        'Large where the image is unexpected: a mob appears, new terrain comes into view, a block is mined, the inventory changes. A Level-1 signal: it notices surprise, not whether the agent caused it.');
    }

    function drawLevel2() {
      const s = W.strideOf(t), kl = sp.kl[s], taken = E.step.action[t];
      const top = kl.map((v, a) => [v, a]).sort((p, q) => q[0] - p[0]).slice(0, 3).map(p => p[1]);
      const f0 = frameBox(panels, 'State s_t', `the agent took ${W.actLabel(E.actions[taken])}`);
      W.draw(f0.canvas, sheets.real, t);
      top.forEach(a => {
        const f = frameBox(panels, `do(${W.actLabel(E.actions[a])})`, `KL to the mixture ${W.fmt(kl[a], 2)}`);
        W.draw(f.canvas, sheets.do, s * A + a);
        f.box.classList.toggle('taken', a === taken);
      });
      read.textContent = '';
      W.rich(read, `I_2(t = ${t}) = ${W.fmt(i2[s], 3)}, the average over all 17 actions of how far the critic's return distribution after do(A = a) ` +
        `moves from the mixture. Shown: the imagined next states of the three actions that move it most. ` +
        (bns.includes(s) ? 'This stride point is a bottleneck state (red in Figure 1). ' : '') + 'Every action and its distribution: Figure 4.');
    }

    function drawLevel3() {
      const s = W.strideOf(t), map = sp.i3_map[s], ip = inpaintAt[s];
      if (patch === null) patch = map.indexOf(Math.max(...map));
      const [pr, pc] = E.patches[patch];
      // per-cell sensitivity: mean over the patch placements that cover the cell
      const cell = new Array(16).fill(0), cnt = new Array(16).fill(0);
      E.patches.forEach(([r, c], p) => { for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) { cell[(r + dr) * 4 + c + dc] += map[p]; cnt[(r + dr) * 4 + c + dc] += 1; } });
      const heat = cell.map((v, k) => v / cnt[k]);
      const f0 = frameBox(panels, ip ? 'Factual z_t' : 'State s_t', 'shaded: where the return is sensitive');
      if (ip) W.draw(f0.canvas, sheets.inpaint, ip.offset); else W.draw(f0.canvas, sheets.real, t);
      overlay(f0.canvas, heat, scale3, W.css('--lat'), [pr, pc, 2]);
      const pickBox = W.html('div', { class: 'lv-patches', role: 'group', 'aria-label': 'Patch to inpaint' }, f0.box);
      map.forEach((v, p) => {
        const b = W.html('button', { type: 'button', 'aria-pressed': String(p === patch), title: `${PLACE[p]} patch: KL ${v.toFixed(3)}` }, pickBox);
        b.style.background = rgba(W.css('--lat'), 0.1 + 0.85 * Math.min(1, v / scale3));
        b.addEventListener('click', () => { patch = p; render(); });
      });
      if (ip) {
        for (let k = 0; k < E.inpaint_shown; k++) {
          const f = frameBox(panels, `Inpainted z̃_t (${k + 1})`, k ? '' : `${PLACE[patch]} patch resampled`);
          W.draw(f.canvas, sheets.inpaint, ip.offset + 1 + patch * E.inpaint_shown + k);
          overlay(f.canvas, null, 1, W.css('--lat'), [pr, pc, 2]);
        }
      } else {
        W.html('p', { class: 'muted lv-note' }, panels, 'Inpainted states are exported at the marked moments (dots on the timeline, chips above).');
      }
      read.textContent = '';
      W.rich(read, `I_3(t = ${t}) = ${W.fmt(i3[s], 3)} (episode median ${W.fmt(quantile(i3, 0.5), 3)}): MaskGIT resamples one 2×2 patch of the 4×4 token grid from the rest of z_t and h_t, ` +
        `both states take the factual action for one model step, and the critic's return distributions are compared (KL), ` +
        `here averaged over all 9 patch placements, ${E.i3_samples} inpaintings each (training draws the patch at random). The ${PLACE[patch]} patch moves it by ${W.fmt(map[patch], 3)}. ` +
        'Inpaintings are samples: where the model is sure, they barely differ from the factual state.');
    }

    function render() {
      W.$('#lv-level').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === level)));
      chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(+c.dataset.t === t)));
      ['#levels', '#lv-cap'].forEach(sel => W.$(sel).style.setProperty('--lv', W.css(COLOR[level])));
      document.querySelectorAll('#lv-cap li').forEach(li => li.classList.toggle('on', +li.dataset.level === level));
      drawTimeline();
      drawModel();
      W.clear(panels);
      if (!sheets.real) return;
      panels.className = 'lv-panels n' + (level === 1 ? 3 : level === 2 ? 4 : 5);
      [drawLevel1, drawLevel2, drawLevel3][level - 1]();
    }

    Promise.all(['real', 'prior', 'recon', 'do', 'inpaint'].map(k => W.sheet(E.sprites[k]).then(sh => { sheets[k] = sh; }))).then(render);
    render();
    W.onTheme(render);
  };
})();
