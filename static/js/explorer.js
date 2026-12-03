/* Figure 4: intervene on any action at any stride point. The real state fans out into the 17 interventions do(A=a),
   each line as thick as the change it makes to the critic's return distribution, and the selected one leads to the
   next state the world model imagines. Below: the return distributions, and the dream that follows. */
(function () {
  const W = window.W;

  W.explorer = function () {
    const E = W.D.episode;
    if (!E) return;
    const sp = E.stride_points, A = E.actions.length, D = W.dists();
    // The probes, KLs and distributions below come from one replay of the episode, so the I2 shown is that replay's.
    const i2 = sp.i2_first;
    const bns = W.bottlenecks();
    const sortedI2 = [...i2].sort((a, b) => a - b);
    const decisionLevel = 2 * sortedI2[Math.floor(sortedI2.length / 2)];
    const sequelAt = Object.fromEntries(E.sequels.map(s => [s.index, s]));
    const sheets = {};
    let s = W.headline();
    let a = E.step.action[sp.t[s]];

    // ---------------------------------------------------------------- presets
    const presets = W.$('#ex-presets');
    E.sequels.forEach(seq => {
      const next = W.nextUnlock(seq.t), bn = bns.includes(seq.index);
      const chip = W.html('button', { class: 'chip', type: 'button', 'aria-pressed': 'false' }, presets);
      if (next) W.html('img', { src: W.achSprite(next), alt: '' }, chip); else W.html('span', { class: 'dot' + (bn ? ' bn' : '') }, chip);
      chip.appendChild(document.createTextNode(next ? `t = ${seq.t} · ${W.achLabel(next).toLowerCase()}` : `t = ${seq.t} · ${bn ? 'bottleneck' : 'routine'}`));
      if (next) chip.title = `just before ${W.achLabel(next).toLowerCase()} is unlocked`;
      chip.dataset.index = seq.index;
      chip.addEventListener('click', () => select(seq.index, null));
    });

    // ---------------------------------------------------------------- timeline
    const tl = W.$('#ex-timeline');
    const x = W.scale(0, E.T, 40, 1050);
    const yI = W.scale(0, Math.max(...i2) * 1.05, 70, 10);
    let selRect;
    function drawTimeline() {
      W.clear(tl);
      const g = W.svg('g', {}, tl);
      W.text(g, 0, 12, 'I₂', { class: 'title' });
      W.svg('line', { x1: 40, x2: 1050, y1: yI(0), y2: yI(0), stroke: W.css('--rule') }, g);
      const bw = Math.max(4, (x(E.stride) - x(0)) * 0.7);
      selRect = W.svg('rect', { y: 2, height: 72, width: bw + 8, rx: 4, fill: W.css('--wham-bg') }, g);
      sp.t.forEach((t, i) => {
        W.svg('rect', { x: x(t) - bw / 2, y: yI(i2[i]), width: bw, height: yI(0) - yI(i2[i]), rx: 1.5,
          fill: bns.includes(i) ? W.css('--bn') : W.css('--wham'), opacity: sequelAt[i] ? 1 : 0.55 }, g);
        if (sequelAt[i]) W.svg('circle', { cx: x(t), cy: 80, r: 3, fill: W.css('--ink2') }, g);
      });
      W.svg('rect', { class: 'hit', x: 40, y: 0, width: 1010, height: 92 }, g);
      selRect.setAttribute('x', x(sp.t[s]) - bw / 2 - 4);
    }
    const strideAt = evt => W.clamp(Math.round(x.inv(W.svgPoint(tl, evt).x) / E.stride), 0, sp.t.length - 1);
    tl.addEventListener('click', evt => select(strideAt(evt), null));
    tl.addEventListener('pointermove', evt => {
      const i = strideAt(evt);
      W.tip(evt.clientX, evt.clientY, node => {
        W.html('div', { class: 'v' }, node, 't = ' + sp.t[i]);
        W.tipRow(node, W.css('--wham'), W.fmt(i2[i], 3), 'causal affordance');
        if (bns.includes(i)) W.html('div', {}, node, 'bottleneck state');
      });
    });
    tl.addEventListener('pointerleave', W.untip);

    // ---------------------------------------------------------------- the fan: real state -> 17 interventions -> imagined next state
    const fan = W.$('#ex-fan');
    const NX = 432, NW = 226, NH = 22, ROW = 26.5, FS = 300, LX = 20, RX = 1040 - FS, FY = 92;
    const rowY = i => 24 + i * ROW;
    const realFrame = W.frameOver(fan, LX, FY, FS, 'ring'), nextFrame = W.frameOver(fan, RX, FY, FS, 'ring-sel');
    function drawFan() {
      W.clear(fan);
      const g = W.svg('g', {}, fan);
      const t = sp.t[s], kl = sp.kl[s], maxKl = Math.max(...kl, 1e-6), taken = E.step.action[t];
      const wham = W.css('--wham');
      // headers
      W.text(g, LX, FY - 30, 'Real state s_t', { class: 'title' });
      W.text(g, LX, FY - 12, `t = ${t} · the agent took ${W.actLabel(E.actions[taken])}`, { class: 'lbl' });
      W.text(g, NX + NW / 2, 12, 'do(A = a): line width = KL to the mixture', { class: 'lbl', 'text-anchor': 'middle' });
      W.text(g, RX, FY - 30, 'Imagined next state ŝ_{t+1}', { class: 'title' });
      W.text(g, RX, FY - 12, `under do(${W.actLabel(E.actions[a])}), decoded from the world model`, { class: 'lbl' });
      // frames (canvases over the chart)
      W.draw(realFrame, sheets.hires, t);
      W.draw(nextFrame, sheets.do, s * A + a);
      // fan lines, the selected one last so it stays on top
      const sx = LX + FS, sy = FY + FS / 2;
      const curve = (x0, y0, x1, y1) => `M${x0},${y0} C${(x0 + x1) / 2},${y0} ${(x0 + x1) / 2},${y1} ${x1},${y1}`;
      [...Array(A).keys()].sort((p, q) => (p === a) - (q === a)).forEach(k => {
        const u = kl[k] / maxKl, y = rowY(k) + NH / 2, on = k === a;
        W.svg('path', { d: curve(sx, sy, NX, y), fill: 'none', stroke: wham, 'stroke-width': on ? 3 : 0.8 + 7 * u, opacity: on ? 1 : 0.12 + 0.8 * u }, g);
        if (on) W.svg('path', { d: curve(NX + NW, y, RX, sy), fill: 'none', stroke: wham, 'stroke-width': 3 }, g);
      });
      // action nodes
      E.actions.forEach((name, k) => {
        const y = rowY(k), u = kl[k] / maxKl, on = k === a;
        const node = W.svg('g', { class: 'ex-node' + (on ? ' on' : ''), tabindex: 0, role: 'button', 'aria-label': `do ${W.actLabel(name)}, KL ${kl[k].toFixed(3)}` }, g);
        W.svg('rect', { x: NX, y, width: NW, height: NH, rx: NH / 2, fill: on ? W.css('--wham-bg') : W.css('--card'),
          stroke: k === taken ? W.css('--ink') : on ? wham : W.css('--edge'), 'stroke-width': k === taken || on ? 2 : 1 }, node);
        W.svg('rect', { x: NX + NH / 2, y: y + NH - 4, width: (NW - NH) * u, height: 3, rx: 1.5, fill: wham, opacity: 0.85 }, node);
        const spec = W.ACT[name];
        if (spec && spec[1]) W.svg('image', { href: W.sprite(spec[1]), x: NX + 7, y: y + 3, width: 16, height: 16, style: 'image-rendering:pixelated' }, node);
        else W.text(node, NX + 15, y + 15, spec ? spec[2] : '?', { 'text-anchor': 'middle', style: `font-weight:700;fill:${W.css('--ink2')}` });
        W.text(node, NX + 30, y + 15, W.actLabel(name) + (k === taken ? '  (taken)' : ''), { style: `font-size:13px;fill:${W.css('--ink')}` });
        W.text(node, NX + NW - 10, y + 15, W.fmt(kl[k], 2), { 'text-anchor': 'end', style: `font-size:12px;fill:${W.css(on ? '--ink' : '--muted')}` });
        node.addEventListener('click', () => select(s, k));
        node.addEventListener('keydown', evt => { if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); select(s, k); } });
        node.addEventListener('pointermove', evt => W.tip(evt.clientX, evt.clientY, tip => {
          W.html('div', { class: 'v' }, tip, 'do(' + W.actLabel(name) + ')');
          W.tipRow(tip, wham, W.fmt(kl[k], 3), 'KL to the mixture');
          W.tipRow(tip, null, W.fmt(sp.q[s][k], 2), 'critic value after the step');
        }));
        node.addEventListener('pointerleave', W.untip);
      });
    }

    // ---------------------------------------------------------------- distribution chart
    const dsvg = W.$('#ex-dist');
    const xb = W.scale(0, D.B - 1, 46, 508);
    function drawDist() {
      W.clear(dsvg);
      const g = W.svg('g', {}, dsvg);
      const sel = D.get(s, a), mix = D.mixture(s), fact = D.get(s, E.step.action[sp.t[s]]);
      let peak = Math.max(...mix, ...sel, ...fact);
      for (let k = 0; k < A; k++) peak = Math.max(peak, ...D.get(s, k));
      const y = W.scale(0, peak * 1.08, 262, 32);
      W.yAxis(g, y, W.niceTicks(0, peak * 1.08, 4), 46, 508, v => String(+v.toFixed(2)));
      for (let k = 0; k < A; k++) {
        if (k === a) continue;
        W.svg('path', { d: W.line([...D.get(s, k)].map((v, i) => [xb(i), y(v)])), fill: 'none', stroke: W.css('--faint'), 'stroke-width': 1, opacity: 0.35 }, g);
      }
      W.svg('path', { d: W.area([...mix].map((v, i) => [xb(i), y(v)]), y(0)), fill: W.css('--panel'), stroke: W.css('--muted'), 'stroke-width': 1 }, g);
      W.svg('path', { d: W.line([...fact].map((v, i) => [xb(i), y(v)])), fill: 'none', stroke: W.css('--ink'), 'stroke-width': 1.4 }, g);
      W.svg('path', { d: W.line([...sel].map((v, i) => [xb(i), y(v)])), fill: 'none', stroke: W.css('--wham'), 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, g);
      // x ticks at readable return values
      const used = new Set();
      [0, 1, 2, 5, 10, 20].forEach(v => {
        let best = 0;
        D.bins.forEach((b, i) => { if (Math.abs(b - v) < Math.abs(D.bins[best] - v)) best = i; });
        if (used.has(best) || Math.abs(D.bins[best] - v) > 0.15 * Math.max(1, v)) return;
        used.add(best);
        W.text(g, xb(best), 280, String(v), { 'text-anchor': 'middle' });
        W.svg('line', { x1: xb(best), x2: xb(best), y1: 262, y2: 266, stroke: W.css('--rule') }, g);
      });
      W.text(g, 508, 297, 'return G after the step (symlog bins of the critic)', { 'text-anchor': 'end' });
      W.text(g, 46, 12, 'probability', { 'text-anchor': 'start' });
      // legend: one row above the plot, laid out from the right edge
      let lx = 508;
      [[W.css('--muted'), 'mixture', 1], [W.css('--ink'), 'action taken', 1.4], [W.css('--wham'), 'do(' + W.actLabel(E.actions[a]) + ')', 2.4]].forEach(([c, t, w]) => {
        const label = W.text(g, 0, 12, t, { class: 'lbl' });
        lx -= label.getComputedTextLength();
        label.setAttribute('x', lx);
        W.svg('line', { x1: lx - 18, x2: lx - 4, y1: 8.5, y2: 8.5, stroke: c, 'stroke-width': w }, g);
        lx -= 32;
      });
      const hit = W.svg('rect', { class: 'hit', x: 46, y: 24, width: 462, height: 238 }, g);
      hit.addEventListener('pointermove', evt => {
        const i = W.clamp(Math.round(xb.inv(W.svgPoint(dsvg, evt).x)), 0, D.B - 1);
        W.tip(evt.clientX, evt.clientY, node => {
          W.html('div', { class: 'v' }, node, 'G ≈ ' + W.fmt(D.bins[i], 2));
          W.tipRow(node, W.css('--wham'), W.fmt(sel[i], 3), 'do(' + W.actLabel(E.actions[a]) + ')');
          W.tipRow(node, W.css('--ink'), W.fmt(fact[i], 3), 'action taken');
          W.tipRow(node, W.css('--muted'), W.fmt(mix[i], 3), 'mixture');
        });
      });
      hit.addEventListener('pointerleave', W.untip);
    }

    // ---------------------------------------------------------------- the dream that follows (context): a short looping clip
    const clip = W.$('#ex-clip'), dots = W.$('#ex-dots');
    let k = 0, clipTimer = null;
    function showClip() {
      const sq = sequelAt[s];
      W.clear(dots);
      if (!sq || !sheets.sequel) {
        W.draw(clip, sheets.do, s * A + a);
        W.$('#ex-clip-k').textContent = 'k 1';
        W.$('#ex-clip-lab').textContent = 'Dreams are exported at the states marked with a dot on the timeline; shown: the first imagined step.';
        return;
      }
      W.$('#ex-clip-lab').textContent = `${E.sequel_steps} imagined steps after do(${W.actLabel(E.actions[a])}), decoded from the world model, for context`;
      W.draw(clip, sheets.sequel, sq.offset + a * E.sequel_steps + Math.min(k, E.sequel_steps - 1));
      W.$('#ex-clip-k').textContent = 'k ' + (Math.min(k, E.sequel_steps - 1) + 1);
      for (let i = 0; i < E.sequel_steps; i++) W.html('i', { class: i <= k ? 'on' : '' }, dots);
    }
    function drawDream() {
      k = 0;
      showClip();
      clearInterval(clipTimer);
      if (!W.reduced && sequelAt[s]) clipTimer = setInterval(() => { k = (k + 1) % (E.sequel_steps + 4); showClip(); }, 450);
    }

    function select(index, action) {
      s = index;
      a = action === null || action === undefined ? E.step.action[sp.t[s]] : action;
      const kl = sp.kl[s];
      presets.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(+c.dataset.index === s)));
      W.$('#ex-i2').textContent = W.fmt(i2[s], 3);
      const pill = W.$('#ex-pill');
      const state = bns.includes(s) ? 'bottleneck' : i2[s] > decisionLevel ? 'decision' : 'routine';
      pill.className = 'state-pill ' + state;
      pill.textContent = state === 'decision' ? 'decision point' : state;
      pill.title = state === 'bottleneck' ? 'detected bottleneck state (red in Figure 1)' : state === 'decision' ? 'I₂ above twice the episode median' : '';
      const order = kl.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]);
      W.$('#ex-dist-cap').textContent = `At t = ${sp.t[s]}, do(${W.actLabel(E.actions[a])}) moves the return distribution by KL ${W.fmt(kl[a], 3)}. ` +
        `Largest effects: ${order.slice(0, 3).map(([v, i]) => `${W.actLabel(E.actions[i])} (${W.fmt(v, 2)})`).join(', ')}. I₂ is the average over all 17 actions.`;
      drawTimeline();
      drawFan();
      drawDist();
      drawDream();
    }

    Promise.all(['hires', 'do', 'sequel'].map(k => W.sheet(E.sprites[k]).then(sh => { sheets[k] = sh; }))).then(() => select(s, a));
    select(s, a);
    W.onTheme(() => select(s, a));
  };
})();
