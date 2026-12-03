/* Figure 5: one episode coarse-grained into its chain of bottleneck states, and the bottleneck critic's targets
   (Eq. 6) built backwards along it: reward collected until the next bottleneck + discounted value there. */
(function () {
  const W = window.W;

  W.chain = function () {
    const C = W.D.chain;
    if (!C) return;
    const svg = W.$('#chain-chart'), read = W.$('#chain-read'), btn = W.$('#chain-play');
    const ev = C.chain, n = ev.length, g0 = C.gamma;
    const x = W.scale(0, C.T, 40, 1020);
    const FS = Math.min(190, 760 / n), cx = i => 40 + (i + 0.5) * (980 / n), FY = 150;
    const vmax = Math.max(...ev.map(e => Math.max(e.v_chi, e.target || 0))) * 1.05;
    const bar = v => FS * Math.max(0, v) / vmax;
    // links i -> i+1, newest first: value starts at the last bottleneck and flows back to the first
    let shown = W.reduced ? n - 1 : 0, timer = null, sheet = null;
    const unlocksIn = (t0, t1) => Object.entries(C.unlock).filter(([, s]) => s > t0 && s <= t1).sort((a, b) => a[1] - b[1]);

    svg.setAttribute('viewBox', `0 0 1060 ${FY + FS + 116}`);
    const frames = ev.map((e, i) => W.frameOver(svg, cx(i) - FS / 2, FY, FS, 'ring-bn'));

    function draw() {
      W.clear(svg);
      frames.forEach((canvas, i) => W.draw(canvas, sheet, i));
      const g = W.svg('g', {}, svg);
      // the episode as a line: unlocks above, bottleneck states in red
      W.text(g, 40, 18, `the episode: ${C.T} steps`, { class: 'title' });
      W.svg('line', { x1: 40, x2: 1020, y1: 78, y2: 78, stroke: W.css('--faint'), 'stroke-width': 2 }, g);
      Object.entries(C.unlock).forEach(([name, s]) => W.svg('image', { href: W.achSprite(name), x: x(s) - 9, y: 44, width: 18, height: 18, style: 'image-rendering:pixelated' }, g));
      ev.forEach((e, i) => {
        W.svg('path', { d: `M${x(e.t)},84 C${x(e.t)},120 ${cx(i)},112 ${cx(i)},${FY - 4}`, fill: 'none', stroke: W.css('--bn'), 'stroke-width': 2, 'stroke-dasharray': '6 4' }, g);
        W.svg('circle', { cx: x(e.t), cy: 78, r: 6, fill: W.css('--bn'), stroke: W.css('--card'), 'stroke-width': 2 }, g);
      });
      // step labels sit on top of the dashed connectors (.halo cuts the line around them)
      W.xAxis(W.svg('g', { class: 'halo' }, g), x, W.niceTicks(0, C.T, 8), 84, v => v, { tick: false });
      // the chain: one frame per bottleneck, one arrow per training pair of Eq. 6
      ev.forEach((e, i) => {
        W.text(g, cx(i), FY + FS + 20, `t = ${e.t}` + (e.next ? ` · before ${W.achLabel(e.next).toLowerCase()}` : ''), { 'text-anchor': 'middle', class: 'lbl-strong' });
        if (i === n - 1) return;
        const k = n - 2 - i, live = k < shown, now = k === shown - 1;
        const x0 = cx(i) + FS / 2 + 8, x1 = cx(i + 1) - FS / 2 - 8, y = FY + FS / 2;
        W.svg('line', { x1: x0, x2: x1 - 8, y1: y, y2: y, stroke: live ? W.css('--chi') : W.css('--faint'), 'stroke-width': now ? 4 : 2.2 }, g);
        W.svg('polygon', { points: `${x1},${y} ${x1 - 10},${y - 5} ${x1 - 10},${y + 5}`, fill: live ? W.css('--chi') : W.css('--faint') }, g);
        W.text(g, (x0 + x1) / 2, y - 12, `Δ = ${e.gap} steps`, { 'text-anchor': 'middle', class: 'lbl-strong' });
        const got = unlocksIn(e.t, ev[i + 1].t);
        got.forEach(([name], j) => W.svg('image', { href: W.achSprite(name), x: (x0 + x1) / 2 - got.length * 10 + j * 20, y: y + 8, width: 18, height: 18, style: 'image-rendering:pixelated' }, g));
        W.text(g, (x0 + x1) / 2, y + 42, `reward ${W.fmt(e.reward_sum, 2)}`, { 'text-anchor': 'middle', class: 'lbl' });
        if (now && !W.reduced) {  // value travelling backwards along this link
          const dot = W.svg('circle', { cx: x1, cy: y, r: 6, fill: W.css('--chi') }, g);
          dot.appendChild(W.svg('animate', { attributeName: 'cx', from: x1, to: x0, dur: '1.2s', fill: 'freeze' }));
        }
      });
      // values: V_chi at every bottleneck and, once value has arrived, its Eq. 6 target
      const vy = FY + FS + 44;
      W.text(g, 40, vy - 6, 'value', { class: 'title' });
      ev.forEach((e, i) => {
        const x0 = cx(i) - FS / 2, k = n - 2 - i, live = i === n - 1 || k < shown;
        W.svg('rect', { x: x0, y: vy + 4, width: bar(e.v_chi), height: 14, rx: 3, fill: W.css('--chi') }, g);
        W.text(g, x0 + bar(e.v_chi) + 6, vy + 15, `V_χ ${W.fmt(e.v_chi, 2)}`, { class: 'lbl-strong' });
        if (i === n - 1) {
          // the last bottleneck has no successor: its target is the return until the episode ends, without bootstrap
          W.svg('rect', { x: x0, y: vy + 24, width: bar(e.target), height: 14, rx: 3, fill: 'none', stroke: W.css('--chi'), 'stroke-width': 1.6, 'stroke-dasharray': '4 2' }, g);
          W.text(g, x0 + bar(e.target) + 6, vy + 35, `target ${W.fmt(e.target, 2)}`, { class: 'lbl' });
          W.text(g, x0, vy + 58, '= return until the episode ends', { class: 'lbl' });
          return;
        }
        if (!live) return;
        W.svg('rect', { x: x0, y: vy + 24, width: bar(e.target), height: 14, rx: 3, fill: 'none', stroke: W.css('--chi'), 'stroke-width': 1.6, 'stroke-dasharray': '4 2' }, g);
        W.text(g, x0 + bar(e.target) + 6, vy + 35, `target ${W.fmt(e.target, 2)}`, { class: 'lbl' });
        W.text(g, x0, vy + 58, `= ${W.fmt(e.reward_sum, 2)} + ${g0}^${e.gap} × ${W.fmt(ev[i + 1].v_chi, 2)}`, { class: 'lbl' });
      });
      describe();
    }

    function describe() {
      W.clear(read);
      if (shown === 0) { W.rich(read, `The last bottleneck, t = ${ev[n - 1].t}: V_χ = ${W.fmt(ev[n - 1].v_chi, 2)}. Press the button to send value backward.`); return; }
      const i = n - 1 - shown, e = ev[i];
      W.rich(read, `Link t = ${e.t} → ${ev[i + 1].t}: ${W.fmt(e.reward_sum, 2)} reward over ${e.gap} steps, plus ${g0}^${e.gap} × ${W.fmt(ev[i + 1].v_chi, 2)} ` +
        `= ${W.fmt(e.target, 2)}. V_χ at t = ${e.t} predicts ${W.fmt(e.v_chi, 2)}.` + (shown === n - 1 ? ' One step per decision instead of one per frame.' : ''));
    }

    function step() {
      shown = shown >= n - 1 ? 0 : shown + 1;
      draw();
      if (shown >= n - 1) stop();
    }
    function stop() { clearInterval(timer); timer = null; btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Propagate value'; }
    btn.addEventListener('click', () => {
      if (timer) { stop(); return; }
      if (shown >= n - 1) { shown = 0; draw(); }
      btn.setAttribute('aria-pressed', 'true');
      btn.textContent = 'Pause';
      step();
      timer = setInterval(step, 1800);
    });
    W.sheet(C.sprite).then(sh => { sheet = sh; draw(); });
    draw();
    W.onTheme(draw);
  };
})();
