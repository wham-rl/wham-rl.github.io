/* Crafter's tech tree (Craftax-Classic rules): which achievement requires which, with each one's tech-tree depth
   and the step at which the agent of Figure 1 first unlocked it.
   The chain to the diamond runs along one row, one achievement per depth. Everything else hangs off the chain link
   whose left end it requires: coal and the furnace above (the iron tools need both), the off-chain tools below. */
(function () {
  const W = window.W;
  const COL = d => 70 + d * 132;
  const Y = { side: 62, chain: 166, leaf: 274, free: 376 };
  const CHAIN = ['collect_wood', 'place_table', 'make_wood_pickaxe', 'collect_stone', 'make_stone_pickaxe', 'collect_iron', 'make_iron_pickaxe', 'collect_diamond'];
  // [achievement, the chain link it branches from (2.5 = between depth 2 and 3), sideways offset]
  const SIDE = [['collect_coal', 2.5, 0], ['place_furnace', 3.5, 0]];
  const LEAF = [['make_wood_sword', 1.5, 0], ['make_stone_sword', 3.5, -48], ['place_stone', 3.5, 48], ['make_iron_sword', 5.5, 0]];
  // not needed for the diamond: the plant line (each needs the one before) and five achievements without requirements
  const FREE = ['collect_sapling', 'place_plant', 'eat_plant', 'collect_drink', 'eat_cow', 'defeat_zombie', 'defeat_skeleton', 'wake_up'];

  W.techtree = function () {
    const E = W.D.episode, svg = W.$('#tt-chart');
    if (!svg || !E) return;

    function draw() {
      W.clear(svg);
      const g = W.svg('g', {}, svg);
      const faint = W.css('--faint'), wham = W.css('--wham');
      const head = (x, y, dx, dy, color) => W.svg('polygon', { points: `${x},${y} ${x - dx * 14 - dy * 7},${y - dy * 14 + dx * 7} ${x - dx * 14 + dy * 7},${y - dy * 14 - dx * 7}`, fill: color }, g);
      // icon with its name and unlock step; `above` puts the text over the icon (for nodes entered from below)
      const item = (name, x, y, above = false) => {
        const onChain = CHAIN.includes(name), t = E.unlock[name];
        if (onChain) W.svg('circle', { cx: x, cy: y, r: 20, fill: W.css('--wham-bg') }, g);
        W.svg('image', { href: W.achSprite(name), x: x - 14, y: y - 14, width: 28, height: 28, style: 'image-rendering:pixelated' }, g);
        W.text(g, x, above ? y - 34 : y + 32, W.achLabel(name), { 'text-anchor': 'middle', class: onChain ? 'lbl-strong' : 'lbl' });
        W.text(g, x, above ? y - 21 : y + 45, `depth ${E.depth[name]} · ${t === undefined ? 'not unlocked' : 't = ' + t}`, { 'text-anchor': 'middle', style: 'font-size:11.5px' });
      };
      // a branch off the chain: straight up or down from the middle of a link, then sideways if the item sits beside it
      const branch = (link, off, y1) => {
        const x = COL(link), dir = Math.sign(y1 - Y.chain), bend = Y.chain + dir * 50;
        const d = off ? `M${x},${Y.chain} V${bend} C${x},${bend + dir * 22} ${x + off},${bend + dir * 10} ${x + off},${y1 - dir * 8}` : `M${x},${Y.chain} V${y1 - dir * 8}`;
        W.svg('path', { d, fill: 'none', stroke: faint, 'stroke-width': 1.4 }, g);
        head(x + off, y1, 0, dir, faint);
      };

      // branches first, the chain over them
      SIDE.forEach(([, link, off]) => branch(link, off, Y.side + 21));
      LEAF.forEach(([, link, off]) => branch(link, off, Y.leaf - 21));
      // coal and the furnace together unlock the iron tools
      const bx0 = COL(2.5) - 50, bx1 = COL(3.5) + 52, by = Y.side - 6, ex = COL(6);
      W.svg('rect', { x: bx0, y: Y.side - 52, width: bx1 - bx0, height: 82, rx: 12, fill: 'none', stroke: faint, 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }, g);
      W.svg('path', { d: `M${bx1},${by} H${ex - 18} Q${ex},${by} ${ex},${by + 18} V${Y.chain - 31}`, fill: 'none', stroke: faint, 'stroke-width': 1.4 }, g);
      head(ex, Y.chain - 23, 0, 1, faint);
      W.text(g, (bx1 + ex) / 2, by - 7, 'the iron tools also need coal and a furnace', { 'text-anchor': 'middle', class: 'lbl' });
      CHAIN.slice(1).forEach((name, i) => {
        W.svg('line', { x1: COL(i) + 21, x2: COL(i + 1) - 31, y1: Y.chain, y2: Y.chain, stroke: wham, 'stroke-width': 2.6 }, g);
        head(COL(i + 1) - 23, Y.chain, 1, 0, wham);
      });
      SIDE.concat(LEAF).forEach(([, link]) => W.svg('circle', { cx: COL(link), cy: Y.chain, r: 3.2, fill: faint }, g));

      CHAIN.forEach((name, d) => item(name, COL(d), Y.chain));
      SIDE.forEach(([name, link, off]) => item(name, COL(link) + off, Y.side, true));
      LEAF.forEach(([name, link, off]) => item(name, COL(link) + off, Y.leaf));
      // the row that the diamond does not depend on
      W.svg('line', { x1: 38, x2: 1022, y1: Y.free - 46, y2: Y.free - 46, stroke: W.css('--rule') }, g);
      W.text(g, 38, Y.free - 30, 'not needed for the diamond', { class: 'lbl' });
      FREE.forEach((name, i) => item(name, COL(i), Y.free + 6));
      [0, 1].forEach(i => {
        W.svg('line', { x1: COL(i) + 21, x2: COL(i + 1) - 31, y1: Y.free + 6, y2: Y.free + 6, stroke: faint, 'stroke-width': 1.4 }, g);
        head(COL(i + 1) - 23, Y.free + 6, 1, 0, faint);
      });
    }
    draw();
    W.onTheme(draw);
  };
})();
