/* Figure 2 and the full table: Crafter results over 10 seeds per method. */
(function () {
  const W = window.W;
  const METRICS = [['achievements_score', 'Score', '%'], ['make_iron_pickaxe', 'Iron pickaxe', '%'], ['collect_diamond', 'Diamond', '%']];

  const val = (R, group, metric) => R.final[group][metric];

  // ------------------------------------------------------------------ Figure 2: learning curves
  W.resCurves = function () {
    const R = W.D.results, svg = W.$('#res-curves');
    if (!R) return;
    function draw() {
      W.clear(svg);
      const g = W.svg('g', {}, svg);
      METRICS.forEach(([m, label, unit], p) => {
        const x0 = 36 + p * 350, x1 = x0 + 280;   // leaves room for the end labels right of each panel
        const x = W.scale(1, 10, x0, x1);
        const max = m === 'collect_diamond' ? 20 : 100;
        const y = W.scale(0, max, 210, 30);
        W.text(g, x0, 16, label + (unit ? ' (%)' : ''), { class: 'title' });
        W.yAxis(g, y, W.niceTicks(0, max, 4), x0, x1, v => v);
        W.xAxis(g, x, [1, 4, 7, 10], 210, v => v + 'M');
        // the human expert reference reported with the benchmark
        const human = R.reference.human[m];
        W.svg('line', { x1: x0, x2: x1, y1: y(human), y2: y(human), stroke: W.css('--muted'), 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }, g);
        W.text(g, x0 + 4, y(human) - 5, 'human ' + W.fmt(human, 1), { class: 'lbl' });
        ['emerald', 'wham'].forEach(group => {
          const pts = R.curves[group][m];
          const color = W.css('--' + group);
          const xs = pts.map(q => x(q[0]));
          // shaded: minimum to maximum across seeds, as in the paper's Figure 2(b)  (q = [step, iqm, mean, min, max, ci_lo, ci_hi])
          W.svg('path', { d: W.band(xs, pts.map(q => y(q[3])), pts.map(q => y(q[4]))), fill: color, opacity: 0.14 }, g);
          W.svg('path', { d: W.line(pts.map(q => [x(q[0]), y(q[1])])), fill: 'none', stroke: color, 'stroke-width': 2.2 }, g);
          const lastPt = pts[pts.length - 1];
          W.svg('circle', { cx: x(lastPt[0]), cy: y(lastPt[1]), r: 4, fill: color, stroke: W.css('--card'), 'stroke-width': 2 }, g);
          W.text(g, x1 + 8, y(lastPt[1]) + 4, W.fmt(lastPt[1], 1), { class: 'lbl-strong' });
        });
        const hit = W.svg('rect', { class: 'hit', x: x0, y: 24, width: x1 - x0, height: 190 }, g);
        hit.addEventListener('pointermove', evt => {
          const step = W.clamp(Math.round(x.inv(W.svgPoint(svg, evt).x)), 1, 10);
          W.tip(evt.clientX, evt.clientY, node => {
            W.html('div', { class: 'v' }, node, label + ' at ' + step + 'M steps');
            ['wham', 'emerald'].forEach(group => {
              const q = R.curves[group][m].find(r => r[0] === step);
              if (q) W.tipRow(node, W.css('--' + group), W.fmt(q[1], 1), `${group === 'wham' ? 'WHAM' : 'EMERALD'} · seeds ${W.fmt(q[3], 1)} to ${W.fmt(q[4], 1)}`);
            });
          });
        });
        hit.addEventListener('pointerleave', W.untip);
      });
      const lg = W.svg('g', { transform: 'translate(380,250)' }, g);
      [['wham', 'WHAM'], ['emerald', 'EMERALD'], ['muted', 'human expert (reported)']].forEach(([k, lab], i) => {
        W.svg('line', { x1: i * 96, x2: i * 96 + 14, y1: 0, y2: 0, stroke: W.css('--' + k), 'stroke-width': k === 'muted' ? 1.2 : 2.2,
          'stroke-dasharray': k === 'muted' ? '5 4' : null }, lg);
        W.text(lg, i * 96 + 18, 3.5, lab, { class: 'lbl' });
      });
    }
    draw();
    W.onTheme(draw);
  };

  // ------------------------------------------------------------------ full table
  W.resTable = function () {
    const R = W.D.results, table = W.$('#res-table');
    if (!R) return;
    const head = W.html('thead', {}, table), tr = W.html('tr', {}, head);
    ['D', 'Achievement', 'Human', 'DreamerV3 M', 'DreamerV3 XL', 'Δ-IRIS', 'EMERALD IQM [95% CI]', 'WHAM IQM [95% CI]', 'Δ IQM'].forEach(h => W.html('th', {}, tr, h));
    const body = W.html('tbody', {}, table);
    R.order.forEach(m => {
      const row = W.html('tr', { class: m === 'achievements_score' ? 'score' : '' }, body);
      W.html('td', {}, row, m === 'achievements_score' ? '' : String(R.depth[m]));
      const name = W.html('td', {}, row);
      if (m !== 'achievements_score') W.html('img', { src: W.achSprite(m), alt: '' }, name);
      name.appendChild(document.createTextNode(m === 'achievements_score' ? 'Score' : W.achLabel(m)));
      ['human', 'dreamer_m', 'dreamer_xl', 'delta_iris'].forEach(k => W.html('td', {}, row, W.fmt(R.reference[k][m], 1)));
      const e = val(R, 'emerald', m), w = val(R, 'wham', m);
      W.html('td', {}, row, `${W.fmt(e.iqm, 1)} [${W.fmt(e.ci[0], 1)}, ${W.fmt(e.ci[1], 1)}]`);
      W.html('td', {}, row, `${W.fmt(w.iqm, 1)} [${W.fmt(w.ci[0], 1)}, ${W.fmt(w.ci[1], 1)}]`);
      const d = w.iqm - e.iqm;
      W.html('td', { class: d > 2 ? 'up' : '' }, row, (d >= 0 ? '+' : '') + W.fmt(d, 1));
    });
  };
})();
