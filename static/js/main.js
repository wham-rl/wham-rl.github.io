/* Boot every figure, typeset the math, wire the small page chrome. */
(function () {
  const W = window.W;

  function safe(name, fn) {
    try { fn(); } catch (err) { console.error('[' + name + ']', err); }
  }

  // Wrap wide SVG figures so phones scroll them sideways at a readable size.
  function scrollWrap() {
    document.querySelectorAll('svg.chart, svg.pgm, svg.ex-fan').forEach(svg => {
      const width = svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal.width : 0;
      if (width < 600) return;
      // a figure with canvases laid over it (.stack) scrolls as one
      const node = svg.parentNode.classList.contains('stack') ? svg.parentNode : svg;
      const box = document.createElement('div');
      box.className = 'scroll-x';
      node.parentNode.insertBefore(box, node);
      box.appendChild(node);
      node.style.setProperty('--minw', Math.round(width * 0.72) + 'px');
    });
  }

  function boot() {
    scrollWrap();
    W.setupTheme();
    safe('hero', W.hero);
    safe('resCurves', W.resCurves);
    safe('resTable', W.resTable);
    safe('techtree', W.techtree);
    safe('levels', W.levels);
    safe('explorer', W.explorer);
    safe('chain', W.chain);
    safe('vignettes', W.vignettes);

    // BibTeX copy
    W.$('#bib-copy').addEventListener('click', () => {
      const text = W.$('#bib').textContent;
      const done = () => { W.$('#bib-copy').textContent = 'Copied'; setTimeout(() => { W.$('#bib-copy').textContent = 'Copy'; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => {});
    });

    // highlight the section in view
    const links = [...document.querySelectorAll('.topnav a')];
    const byId = Object.fromEntries(links.map(a => [a.getAttribute('href').slice(1), a]));
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting && byId[e.target.id]) { links.forEach(a => a.classList.remove('active')); byId[e.target.id].classList.add('active'); }
      }), { rootMargin: '-45% 0px -50% 0px' });
      Object.keys(byId).forEach(id => { const s = document.getElementById(id); if (s) io.observe(s); });
    }

  }

  // Episode-specific numbers in the prose, so the copy matches whichever checkpoint was exported.
  function fillText() {
    const E = W.D.episode;
    if (!E) return;
    const set = (key, value) => document.querySelectorAll(`[data-fill="${key}"]`).forEach(n => { n.textContent = value; });
    if (E.unlock.collect_diamond !== undefined) set('diamond-t', E.unlock.collect_diamond);
    const seed = (E.source.run.match(/_s(\d+)/) || [])[1];
    if (seed) set('run-seed', 's' + seed);
  }

  function typeset() {
    if (window.renderMathInElement) {
      window.renderMathInElement(document.body, {
        delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }],
        throwOnError: false,
      });
    }
  }

  boot();
  safe('fillText', fillText);
  // KaTeX loads with `defer`, so it is ready by DOMContentLoaded.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', typeset);
  else typeset();
})();
