(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* Index: filter */
  const q = $('#q');
  if (q) {
    $('.find').hidden = false;
    const rows = $$('.row').map((a) => ({ li: a.parentElement, text: `${a.textContent} ${$('time', a).dateTime}`.toLowerCase() }));
    q.addEventListener('input', () => {
      const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      rows.forEach((r) => { r.li.hidden = !words.every((w) => r.text.includes(w)); shown += !r.li.hidden; });
      $$('.year').forEach((y) => { y.hidden = !$('li:not([hidden])', y); });
      $('.none').hidden = shown > 0;
    });
    addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== q && !e.metaKey && !e.ctrlKey) { e.preventDefault(); q.focus(); }
      if (e.key === 'Escape' && document.activeElement === q) { q.value = ''; q.dispatchEvent(new Event('input')); q.blur(); }
    });
  }

  /* Index: the homepage's aurora. The falling bits spell the page title. */
  const canvas = $('#sky');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const pause = $('#pause');
    let seed = 1, w = 0, h = 0, d = 1, back, front, T = 20, last = 0, raf = 0, visible = true, on = !still.matches;
    const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const rr = (a, b) => a + R() * (b - a);
    const noise = () => {
      const v = Array.from({ length: 400 }, R);
      return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return v[(i % 400 + 400) % 400] * (1 - u) + v[((i + 1) % 400 + 400) % 400] * u; };
    };
    seed = 9081;
    const n1 = noise(), n2 = noise(), n3 = noise(), n4 = noise();
    const bits = [...$('.hero h1').textContent].map((c) => c.charCodeAt(0).toString(2).padStart(8, '0')).join('');
    const drops = [...bits].map((b, i) => ({ b, x: (i + 0.5) / bits.length, dx: rr(-8, 8), dy: 14 + R() ** 1.6 * 70, s: rr(13, 23), r: rr(-0.5, 0.5), p: rr(0, 6.3), a: rr(0.5, 1) }));
    const ray = (k) => {
      const c = document.createElement('canvas'); c.width = 16; c.height = 256;
      const g = c.getContext('2d'), v = g.createLinearGradient(0, 0, 0, 256), e = g.createLinearGradient(0, 0, 16, 0);
      [[0, 0], [0.55, 0.35], [0.88, 1], [1, 0]].forEach(([p, a]) => v.addColorStop(p, `rgba(${k},${a})`));
      g.fillStyle = v; g.fillRect(0, 0, 16, 256);
      e.addColorStop(0, 'transparent'); e.addColorStop(0.5, '#000'); e.addColorStop(1, 'transparent');
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = e; g.fillRect(0, 0, 16, 256);
      return c;
    };
    const rays = [[ray('255,60,75'), 1, 0.17, 0], [ray('255,120,70'), 1.3, 0.09, 40], [ray('190,60,220'), 1.75, 0.09, 90]];
    const layer = (f) => {
      const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
      const g = c.getContext('2d'); g.scale(d, d); f(g); return c;
    };
    const ridge = (g, base, amp, freq, off, top, bottom) => {
      const v = g.createLinearGradient(0, base - amp, 0, h); v.addColorStop(0, top); v.addColorStop(1, bottom);
      g.fillStyle = v; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w + 3; x += 3) {
        let y = 0, a = 1, f = freq;
        for (let k = 0; k < 5; k++) { y += (1 - Math.abs(2 * n4(x / 1280 * f + off + k * 37) - 1)) * a; a *= 0.48; f *= 2.1; }
        g.lineTo(x, base - amp * (y / 1.9 - 0.5));
      }
      g.lineTo(w + 3, h); g.fill();
    };
    const pine = (g, x, y, s) => {
      g.beginPath(); g.moveTo(x, y - s);
      for (let i = 1; i <= 12; i++) { const t = i / 12; g.lineTo(x + s * 0.2 * t * rr(0.75, 1.1), y - s + s * 0.95 * t); g.lineTo(x + s * 0.1 * t, y - s + s * 0.93 * t); }
      for (let i = 12; i > 0; i--) { const t = i / 12; g.lineTo(x - s * 0.1 * t, y - s + s * 0.93 * t); g.lineTo(x - s * 0.2 * t * rr(0.75, 1.1), y - s + s * 0.95 * t); }
      g.fill();
    };
    const size = () => {
      d = Math.min(devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * d; canvas.height = h * d;
      seed = 77;
      back = layer((g) => {
        const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#12040f'); v.addColorStop(0.55, '#260a2b'); v.addColorStop(1, '#3a1c40');
        g.fillStyle = v; g.fillRect(0, 0, w, h);
        for (let i = 0; i < w / 3.2; i++) { const y = R() ** 1.3 * h * 0.8; g.fillStyle = `rgba(255,245,250,${rr(0.2, 0.9) * (1 - y / h)})`; g.beginPath(); g.arc(R() * w, y, R() ** 4 * 1.4 + 0.35, 0, 7); g.fill(); }
      });
      front = layer((g) => {
        ridge(g, h * 0.76, 90, 3, 11, '#2b1d34', '#1c0f20'); ridge(g, h * 0.87, 60, 4, 52, '#26112a', '#10060f');
        g.fillStyle = '#0a0410';
        for (let i = 0; i < w / 45; i++) { const x = i % 3 ? rr(w * 0.68, w) : rr(0, w * 0.1); pine(g, x, h - 14, rr(45, 135)); }
        const v = g.createLinearGradient(0, h - 60, 0, h - 8); v.addColorStop(0, 'rgba(8,3,10,0)'); v.addColorStop(1, '#08030a');
        g.fillStyle = v; g.fillRect(0, h - 60, w, 60);
      });
    };
    const edge = (x) => h * 0.36 + (n1(x / 250 + T * 0.05) - 0.5) * h * 0.34 + (n1(x / 60 + 80 - T * 0.09) - 0.5) * 16;
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(back, 0, 0); ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      for (const [im, k, a, o] of rays) for (let x = -6; x < w + 6; x += 3) {
        const len = (30 + h * 0.36 * (0.55 + n2(x / 70 + o + T * 0.12))) * k;
        ctx.globalAlpha = Math.min(1, a * 0.8 * (0.35 + 1.2 * n3(x / 29 + o - T * 0.2)));
        ctx.drawImage(im, x - 6, edge(x) - o * 0.2 - len, 12, len * 1.14);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.textAlign = 'center';
      for (const q of w < 700 ? drops.filter((_, i) => i % 2) : drops) {
        const x = q.x * w + q.dx;
        ctx.save(); ctx.translate(x + Math.sin(T * 0.5 + q.p) * 4, edge(x) + q.dy + Math.sin(T * 0.7 + q.p) * 5); ctx.rotate(q.r);
        ctx.globalAlpha = q.a * (1 - q.dy / 140); ctx.fillStyle = q.b === '1' ? '#ff8f66' : '#ecdfe7'; ctx.font = `500 ${q.s}px Geist, system-ui, sans-serif`;
        ctx.fillText(q.b, 0, 0); ctx.restore();
      }
      ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(front, 0, 0);
    };
    const frame = (t) => {
      raf = requestAnimationFrame(frame);
      if (last && t - last < 40) return;
      T += last ? Math.min(0.1, (t - last) / 1000) : 0; last = t; draw();
    };
    const sync = () => {
      cancelAnimationFrame(raf); last = 0; pause.textContent = on ? 'Pause sky' : 'Move sky';
      if (on && visible && !document.hidden) raf = requestAnimationFrame(frame);
    };
    size(); draw(); pause.hidden = false; sync();
    document.fonts?.ready.then(draw);
    pause.addEventListener('click', () => { on = !on; sync(); });
    new ResizeObserver(() => { if (canvas.clientWidth !== w || canvas.clientHeight !== h) { size(); draw(); } }).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    still.addEventListener('change', () => { on = !still.matches; sync(); });
  }

  /* Post: reading position as one byte, 0x00 to 0xff */
  const offset = $('.offset');
  const toc = $$('.toc a');
  if ($('article')) {
    const heads = toc.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
    const update = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const n = max > 0 ? Math.round(Math.min(1, Math.max(0, scrollY / max)) * 255) : 255;
      offset.textContent = `0x${n.toString(16).padStart(2, '0')}`;
      let on = -1;
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < 140) on = i; });
      toc.forEach((a, i) => (i === on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    };
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
  }

  /* Post: copy and zoom */
  $$('.copy').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('code', b.parentElement).textContent); b.textContent = 'copied'; } catch { b.textContent = 'copy failed'; }
    setTimeout(() => { b.textContent = 'copy'; }, 1600);
  }));
  const dialog = $('#zoom');
  if (dialog) {
    $$('a.zoom').forEach((a) => a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      $('img', dialog).src = a.href; $('img', dialog).alt = $('img', a).alt;
      dialog.showModal();
    }));
    dialog.addEventListener('click', () => dialog.close());
  }
})();
