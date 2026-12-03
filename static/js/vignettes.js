/* Figure 6: the paper's bottleneck vignettes (Figs. 9-11), re-rendered from the game states recovered from its frames. */
(function () {
  const W = window.W;

  W.vignettes = function () {
    const V = W.D.vignettes;
    if (!V || !V.length) return;
    const canvas = W.$('#vig-canvas'), frame = W.$('#vig-frame'), track = W.$('#vig-track'), tabs = W.$('#vig-tabs'), beats = W.$('#vig-beats');
    const sheets = {};
    let cur = V[0], i = 0, timer = null, playing = !W.reduced, hold = 0;

    V.forEach((v, j) => {
      const btn = W.html('button', { type: 'button', 'aria-pressed': String(j === 0) }, tabs, v.title);
      btn.dataset.v = v.key;
    });
    W.segmented(tabs, key => { cur = V.find(v => v.key === key); i = 0; pick(); });

    // the vignette's bottlenecks as a list: what is decided at each; a click jumps to its frame
    function pick() {
      W.clear(beats);
      W.$('#vig-title').textContent = cur.title;
      W.$('#vig-summary').textContent = cur.summary;
      Object.keys(cur.story).map(Number).sort((a, b) => a - b).forEach(t => {
        const btn = W.html('button', { type: 'button' }, W.html('li', {}, beats));
        W.html('b', {}, btn, 't = ' + t);
        btn.appendChild(document.createTextNode(cur.story[t]));
        btn.dataset.t = t;
        btn.addEventListener('click', () => { i = t - cur.t0; hold = 6; render(); });
      });
      render();
    }
    function render() {
      const t = cur.t0 + i;
      if (sheets[cur.key]) W.draw(canvas, sheets[cur.key], i);
      const bn = cur.bottlenecks.includes(t);
      frame.classList.toggle('flash', bn);
      W.$('#vig-t').textContent = 't ' + t + (bn ? ' · bottleneck' : '');
      // highlight the latest bottleneck reached
      const past = [...beats.querySelectorAll('button')].filter(b => +b.dataset.t <= t);
      beats.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === past[past.length - 1]));
      // track: 64 ticks, bottlenecks in red, playhead
      W.clear(track);
      const x = W.scale(0, cur.n - 1, 6, 334);
      for (let j = 0; j < cur.n; j++) {
        const isBn = cur.bottlenecks.includes(cur.t0 + j);
        W.svg('rect', { x: x(j) - 2, y: isBn ? 6 : 12, width: 4, height: isBn ? 22 : 10, rx: 1.5, fill: isBn ? W.css('--bn') : W.css('--rule') }, track);
      }
      W.svg('rect', { x: x(i) - 3, y: 2, width: 6, height: 30, rx: 2, fill: 'none', stroke: W.css('--ink'), 'stroke-width': 1.5 }, track);
    }
    function tick() {
      if (hold > 0) { hold -= 1; return; }
      i = (i + 1) % cur.n;
      if (cur.bottlenecks.includes(cur.t0 + i)) hold = 6;
      render();
    }
    const playBtn = W.$('#vig-play');
    function setPlaying(on) {
      playing = on; playBtn.textContent = on ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', String(on));
      clearInterval(timer); timer = null;
      if (on) timer = setInterval(tick, 200);
    }
    playBtn.addEventListener('click', () => setPlaying(!playing));
    if (W.reduced) { playBtn.textContent = 'Play'; playBtn.setAttribute('aria-pressed', 'false'); }
    W.$('#vig-step').addEventListener('click', () => { setPlaying(false); hold = 0; tick(); });
    track.addEventListener('click', evt => {
      const x = W.scale(0, cur.n - 1, 6, 334);
      i = W.clamp(Math.round(x.inv(W.svgPoint(track, evt).x)), 0, cur.n - 1);
      render();
    });
    pick();
    Promise.all(V.map(v => W.sheet(v).then(s => { sheets[v.key] = s; }))).then(() => {
      render();
      W.whenVisible(W.$('#vignettes'), () => { if (playBtn.getAttribute('aria-pressed') === 'true' && !W.reduced) setPlaying(true); }, () => { clearInterval(timer); timer = null; });
    });
    W.onTheme(render);
  };
})();
