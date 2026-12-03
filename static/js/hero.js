/* Figure 1: the WHAM agent plays one episode; its bottleneck score and bottleneck value run in sync. */
(function () {
  const W = window.W;

  W.hero = function () {
    const E = W.D.episode;
    if (!E) return;
    const T = E.T;                       // actions; frames are 0..T
    const sp = E.stride_points;
    const svg = W.$('#hero-chart'), canvas = W.$('#hero-canvas'), frameBox = W.$('#hero-frame');
    const bns = W.bottlenecks();
    const bnT = bns.map(i => sp.t[i]);
    const B = W.bscore(), thr = W.threshold(1);
    const unlocks = Object.entries(E.unlock).sort((a, b) => a[1] - b[1]);
    const sheets = {};
    let view = 'hires', cur = 0, playing = false, speed = 1, acc = 0, last = 0, hold = 0, dragging = false;
    const FPS = 6;

    // ---------------------------------------------------------------- chart (static parts)
    const x = W.scale(0, T, 52, 708);
    const yD = W.scale(0, 7, 156, 30);   // 18 px per depth: icons of neighbouring depths do not cover each other
    // bottleneck score on a square-root axis: the peaks that cross the threshold stay readable next to the many small ones
    const bmax = Math.max(...B, thr) * 1.05;
    const yB = v => 320 - 110 * Math.sqrt(Math.max(0, v) / bmax);
    const vchi = E.step.v_chi, vpsi = E.step.v_psi;
    const vmin = Math.min(...vchi, ...vpsi), vmax = Math.max(...vchi, ...vpsi);
    const yV = W.scale(Math.min(0, vmin), vmax * 1.05, 428, 358);
    let playhead, phLabel, achNodes = [];

    function drawChart() {
      W.clear(svg);
      const g = W.svg('g', { transform: 'translate(0,16)' }, svg);
      // depth grid
      [0, 2, 4, 6].forEach(d => {
        W.svg('line', { x1: 52, x2: 708, y1: yD(d), y2: yD(d), stroke: W.css('--rule') }, g);
        W.text(g, 44, yD(d) + 4.5, d, { 'text-anchor': 'end' });
      });
      // staircase of the deepest achievement so far
      let depth = 0;
      const stair = [[x(0), yD(0)]];
      unlocks.forEach(([name, t]) => {
        const d = E.depth[name];
        if (d > depth) { stair.push([x(t), yD(depth)], [x(t), yD(d)]); depth = d; }
      });
      stair.push([x(T), yD(depth)]);
      W.svg('path', { d: W.line(stair), fill: 'none', stroke: W.css('--wham'), 'stroke-width': 2, 'stroke-linejoin': 'round', opacity: 0.55 }, g);
      achNodes = unlocks.map(([name, t]) => {
        const node = W.svg('image', { href: W.achSprite(name), x: x(t) - 9, y: yD(E.depth[name]) - 9, width: 18, height: 18, style: 'image-rendering:pixelated' }, g);
        node.dataset.t = t;
        return node;
      });
      // bottleneck score B(t) (Eq. 5 with the boundary head, max over replays) and the agent's threshold
      W.svg('line', { x1: 52, x2: 708, y1: yB(0), y2: yB(0), stroke: W.css('--rule') }, g);
      bns.forEach(i => W.svg('rect', { x: x(sp.t[i]) - 6, y: 204, width: 12, height: 118, fill: W.css('--bn-bg'), rx: 3 }, g));
      sp.t.forEach((t, i) => {
        const bn = bns.includes(i), color = bn ? W.css('--bn') : W.css('--faint');
        W.svg('line', { x1: x(t), x2: x(t), y1: yB(0), y2: yB(B[i]), stroke: color, 'stroke-width': bn ? 2.4 : 1.4 }, g);
        W.svg('circle', { cx: x(t), cy: yB(B[i]), r: bn ? 4.5 : 2.2, fill: color, stroke: bn ? W.css('--card') : 'none', 'stroke-width': 2 }, g);
      });
      W.svg('line', { x1: 52, x2: 708, y1: yB(thr), y2: yB(thr), class: 'thresh' }, g);
      // values
      W.niceTicks(0, vmax, 3).forEach(v => {
        W.svg('line', { x1: 52, x2: 708, y1: yV(v), y2: yV(v), stroke: W.css('--rule') }, g);
        W.text(g, 44, yV(v) + 4.5, v, { 'text-anchor': 'end' });
      });
      const pts = arr => arr.map((v, t) => [x(t), yV(v)]);
      W.svg('path', { d: W.line(pts(vpsi)), fill: 'none', stroke: W.css('--faint'), 'stroke-width': 1.5 }, g);
      W.svg('path', { d: W.line(pts(vchi)), fill: 'none', stroke: W.css('--chi'), 'stroke-width': 2, 'stroke-linejoin': 'round' }, g);
      bnT.forEach(t => W.svg('circle', { cx: x(t), cy: yV(vchi[t]), r: 4, fill: W.css('--bn'), stroke: W.css('--card'), 'stroke-width': 2 }, g));
      // time axis
      W.xAxis(g, x, W.niceTicks(0, T, 7), 432, v => v);
      W.text(g, 380, 465, 'environment step', { 'text-anchor': 'middle' });
      playhead = W.svg('line', { class: 'playhead', y1: -4, y2: 432 }, g);
      phLabel = W.text(svg, 0, 11, '', { class: 'lbl-strong', 'text-anchor': 'middle' });
      // track labels and the legend of the value track sit above the playhead (.halo cuts the line around them)
      W.text(g, 4, 16, 'tech-tree depth', { class: 'title halo' });
      W.text(g, 4, 200, 'bottleneck score B(t)', { class: 'title halo' });
      W.text(g, 4, 352, 'bottleneck value', { class: 'title halo' });
      W.text(g, 56, yB(thr) - 5, 'threshold μ_B + σ_B', { class: 'lbl halo' });
      const lg = W.svg('g', { transform: 'translate(560,350)' }, g);
      W.svg('line', { x1: 0, x2: 14, y1: 0, y2: 0, stroke: W.css('--chi'), 'stroke-width': 2 }, lg);
      W.text(lg, 18, 4, 'V_χ bottleneck critic', { class: 'lbl halo' });
      W.svg('line', { x1: 0, x2: 14, y1: 17, y2: 17, stroke: W.css('--faint'), 'stroke-width': 1.5 }, lg);
      W.text(lg, 18, 21, 'V_ψ critic', { class: 'lbl halo' });
      W.svg('rect', { class: 'hit', x: 52, y: -16, width: 656, height: 468 }, g);
      update(false);
    }

    // ---------------------------------------------------------------- frame + HUD
    const tEl = W.$('#hero-t'), stateEl = W.$('#hero-state'), actEl = W.$('#hero-act'), tick = W.$('#hero-ticker');

    function stateAt(t) {
      const s = Math.min(Math.floor(t / E.stride), sp.t.length - 1);
      return bns.includes(s) && t - sp.t[s] < E.stride ? 'bottleneck' : 'routine';
    }

    function update(redrawFrame = true) {
      const sheet = sheets[view];
      if (sheet) W.draw(canvas, sheet, cur);
      tEl.textContent = 't ' + cur;
      const state = stateAt(cur);
      stateEl.textContent = state;
      stateEl.className = state === 'bottleneck' ? 'bn' : '';
      frameBox.classList.toggle('flash', state === 'bottleneck');
      actEl.textContent = cur < T ? 'action · ' + W.actLabel(E.actions[E.step.action[cur]]) : 'end of clip';
      // achievements so far
      const got = unlocks.filter(([, t]) => t <= cur);
      W.clear(tick);
      if (got.length) {
        const [name, t] = got[got.length - 1];
        tick.appendChild(document.createTextNode(`${got.length} achievement${got.length > 1 ? 's' : ''} · latest `));
        W.html('b', {}, tick, W.achLabel(name));
        tick.appendChild(document.createTextNode(` at t = ${t} (depth ${E.depth[name]})`));
      } else tick.textContent = 'No achievement yet.';
      achNodes.forEach(n => n.setAttribute('opacity', +n.dataset.t <= cur ? 1 : 0.18));
      if (playhead) {
        playhead.setAttribute('x1', x(cur)); playhead.setAttribute('x2', x(cur));
        phLabel.setAttribute('x', W.clamp(x(cur), 70, 690)); phLabel.textContent = 't = ' + cur;
      }
      if (!redrawFrame) return;
    }

    // ---------------------------------------------------------------- playback
    function loop(now) {
      if (!playing) return;
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      if (hold > 0) hold -= dt;
      else {
        acc += dt * FPS * speed * (stateAt(cur) === 'bottleneck' ? 0.35 : 1);
        while (acc >= 1) {
          acc -= 1;
          if (cur >= T) { cur = 0; hold = 0.6; break; }
          cur += 1;
          if (cur === T) hold = 1.6;
        }
        update();
      }
      requestAnimationFrame(loop);
    }
    const playBtn = W.$('#hero-play');
    function setPlaying(on) {
      playing = on;
      playBtn.textContent = on ? 'Pause' : 'Play';
      playBtn.setAttribute('aria-pressed', String(on));
      if (on) { last = 0; requestAnimationFrame(loop); }
    }
    let userPaused = false;  // a manual pause sticks when the player scrolls back into view
    playBtn.addEventListener('click', () => { userPaused = playing; setPlaying(!playing); });
    W.segmented(W.$('#hero-speed'), v => { speed = +v; });
    W.segmented(W.$('#hero-view'), v => { view = v; update(); });
    function nextBottleneck() {
      const nxt = bnT.find(t => t > cur);
      cur = nxt === undefined ? bnT[0] : nxt;
      update();
    }
    W.$('#hero-next').addEventListener('click', nextBottleneck);

    // scrubbing + hover tooltip
    const setFromEvent = evt => {
      const p = W.svgPoint(svg, evt);
      cur = Math.round(W.clamp(x.inv(p.x), 0, T));
      update();
    };
    svg.addEventListener('pointerdown', evt => { dragging = true; svg.setPointerCapture(evt.pointerId); setFromEvent(evt); });
    svg.addEventListener('pointermove', evt => {
      if (dragging) setFromEvent(evt);
      const p = W.svgPoint(svg, evt);
      const t = Math.round(W.clamp(x.inv(p.x), 0, T));
      const s = Math.min(Math.floor(t / E.stride), sp.t.length - 1);
      W.tip(evt.clientX, evt.clientY, node => {
        W.html('div', { class: 'v' }, node, 't = ' + t);
        W.tipRow(node, W.css('--bn'), W.fmt(B[s], 4), 'B(t) at t = ' + sp.t[s] + (bns.includes(s) ? ' · bottleneck' : ''));
        W.tipRow(node, W.css('--wham'), W.fmt(sp.i2[s], 3), 'I₂, the causal affordance behind it (mean of 8 replays)');
        W.tipRow(node, W.css('--chi'), W.fmt(vchi[t], 2), 'V_χ');
        W.tipRow(node, W.css('--faint'), W.fmt(vpsi[t], 2), 'V_ψ');
        W.unlocksBetween(t - 3, t + 3).forEach(([name, s2]) => W.html('div', {}, node, '+ ' + W.achLabel(name) + ' at t = ' + s2));
      });
    });
    svg.addEventListener('pointerup', () => { dragging = false; });
    svg.addEventListener('pointerleave', () => { W.untip(); });

    document.addEventListener('keydown', evt => {
      if (evt.target.closest('input, textarea, select')) return;
      const rect = W.$('#hero-player').getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) return;
      if (evt.code === 'Space') { evt.preventDefault(); setPlaying(!playing); }
      else if (evt.key === 'ArrowRight') { cur = Math.min(T, cur + 1); update(); }
      else if (evt.key === 'ArrowLeft') { cur = Math.max(0, cur - 1); update(); }
      else if (evt.key === 'b' || evt.key === 'B') nextBottleneck();
    });

    Promise.all(['hires', 'real', 'recon'].map(k => W.sheet(E.sprites[k]).then(s => { sheets[k] = s; }))).then(() => {
      update();
      if (!W.reduced) W.whenVisible(W.$('#hero-player'), () => { if (!playing && !dragging && !userPaused) setPlaying(true); }, () => setPlaying(false));
    });
    drawChart();
    W.onTheme(drawChart);
  };
})();
