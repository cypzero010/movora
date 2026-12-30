/* Yhden sarjan pylväs- ja viivakaaviot kosketusvihjeellä ja taulukkonäkymällä. */
(function () {
  'use strict';
  const W = 340, H = 200, T = 34, B = 24, LFT = 40, R = 8;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  function ticks(lo, hi) {
    const raw = (hi - lo || 1) / 3, p = 10 ** Math.floor(Math.log10(raw));
    const st = [1, 2, 2.5, 5, 10].find((x) => x * p >= raw) * p, out = [];
    for (let v = Math.floor(lo / st) * st; ; v += st) { out.push(Math.round(v * 1e6) / 1e6); if (v >= hi - st * 1e-6) break; }
    return out;
  }
  /* o: {type:'bar'|'line', points:[{x,v,label}], fmt, axis, invert, title, head} */
  function chart(o) {
    const vs = o.points.map((p) => p.v), hi = Math.max(...vs);
    let lo = o.type === 'bar' ? 0 : Math.min(...vs);
    if (o.type === 'line') { const pad = (hi - lo) * 0.1 || hi * 0.05 || 1; lo = Math.max(0, lo - pad); }
    const tk = ticks(lo, hi || 1), a = tk[0], b = tk[tk.length - 1];
    const Y = (v) => { const f = (v - a) / (b - a); return o.invert ? T + f * (H - T - B) : H - B - f * (H - T - B); };
    const n = o.points.length, bw = (W - LFT - R) / n;
    const xs = o.points.map((p) => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const X = (p, i) => (o.type === 'bar' ? LFT + bw * (i + 0.5) : LFT + 10 + (x1 === x0 ? 0.5 : (p.x - x0) / (x1 - x0)) * (W - LFT - R - 20));
    const pos = o.points.map((p, i) => [X(p, i), Y(p.v)]);
    let g = tk.map((v) => `<line class="ax" x1="${LFT}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${LFT - 8}" y="${Y(v) + 4}" text-anchor="end">${esc((o.axis || o.fmt)(v))}</text>`).join('');
    if (o.type === 'bar') {
      const w = Math.min(28, Math.max(3, bw - 2));
      pos.forEach(([x, y], i) => {
        const h = H - B - y, r = Math.min(4, h, w / 2);
        if (h > 0) g += `<path class="bar" data-i="${i}" d="M${x - w / 2} ${H - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
      });
    } else {
      g += `<path class="ln" d="M${pos.map((p) => p.join(' ')).join('L')}"/>`;
      if (n <= 40) g += pos.map(([x, y], i) => `<circle class="pt" data-i="${i}" cx="${x}" cy="${y}" r="${n > 20 ? 4 : 5}"/>`).join('');
    }
    let lastX = -99;
    pos.forEach(([x], i) => {
      const t = o.points[i].tick, half = t ? t.length * 3.4 : 0;
      if (t && x - lastX > 52 && x + half < W + 2) { g += `<text x="${x}" y="${H - 7}" text-anchor="middle">${esc(t)}</text>`; lastX = x; }
    });
    const tips = o.points.map((p, i) => [pos[i][0] / W, `${p.label}: ${o.fmt(p.v)}`]);
    return `<div class="chart" data-tips="${esc(JSON.stringify(tips))}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title)}">${g}<line class="hair" y1="${T}" y2="${H - B}" visibility="hidden"/></svg><div class="tip" hidden></div></div>
      <details><summary>Näytä taulukkona</summary><table><tr>${o.head.map((h, i) => `<th class="${i ? 'n' : ''}">${esc(h)}</th>`).join('')}</tr>${o.points.map((p) => `<tr><td>${esc(p.label)}</td><td class="n">${esc(o.fmt(p.v))}</td></tr>`).join('')}</table></details>`;
  }
  function point(ev) {
    const el = ev.target.closest && ev.target.closest('.chart');
    document.querySelectorAll('.chart').forEach((c) => { if (c !== el) hide(c); });
    if (!el || !ev.target.closest('svg')) return;
    const box = el.getBoundingClientRect(), f = (ev.clientX - box.left) / box.width, tips = JSON.parse(el.dataset.tips);
    let k = 0; tips.forEach((t, i) => { if (Math.abs(t[0] - f) < Math.abs(tips[k][0] - f)) k = i; });
    hide(el);
    const tip = el.querySelector('.tip'), hair = el.querySelector('.hair');
    tip.textContent = tips[k][1]; tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = Math.max(half, Math.min(box.width - half, tips[k][0] * box.width)) + 'px';
    hair.setAttribute('x1', tips[k][0] * W); hair.setAttribute('x2', tips[k][0] * W); hair.setAttribute('visibility', 'visible');
    const m = el.querySelector(`[data-i="${k}"]`); if (m) m.classList.add('on');
  }
  function hide(c) { c.querySelector('.tip').hidden = true; c.querySelector('.hair').setAttribute('visibility', 'hidden'); c.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); }
  document.addEventListener('pointermove', point); document.addEventListener('pointerdown', point);
  window.Chart = { chart };
})();
