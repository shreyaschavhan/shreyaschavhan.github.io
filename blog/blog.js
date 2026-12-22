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

  /* Index: the hero is a hex dump of the post titles. The lens decodes it to ASCII. */
  const canvas = $('#hex');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const bytes = new TextEncoder().encode($$('.row-title').map((n) => n.textContent).join(' / ').replace(/[^\x20-\x7e]/g, ''));
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    const chr = Array.from(bytes, (b) => String.fromCharCode(b));
    const CW = 30, CH = 28;
    let w = 0, h = 0, pointer = null, x = 0, y = 0, raf = 0, visible = true, last = 0;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * d; canvas.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const cols = Math.ceil(w / CW) + 1, rows = Math.ceil(h / CH), R = Math.min(190, w * 0.3);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) % bytes.length, px = c * CW + 10, py = r * CH + 16;
        const near = Math.max(0, 1 - Math.hypot(px - x, py - y) / R);
        if (near > 0.3) {
          ctx.font = '700 17px "JetBrains Mono", monospace';
          ctx.fillStyle = `rgba(255, 122, 100, ${Math.min(1, 0.35 + near)})`;
          ctx.fillText(chr[i], px, py);
        } else {
          ctx.font = '400 12px "JetBrains Mono", monospace';
          ctx.fillStyle = `rgba(214, 200, 188, ${0.13 + near * 1.2})`;
          ctx.fillText(hex[i], px, py);
        }
      }
    };
    const rest = (t) => [w * (0.68 + 0.2 * Math.sin(t / 5200)), h * (0.36 + 0.16 * Math.sin(t / 3700))];
    const frame = (t) => {
      raf = requestAnimationFrame(frame);
      if (t - last < 32) return;
      last = t;
      const [tx, ty] = pointer || rest(t);
      x += (tx - x) * 0.14; y += (ty - y) * 0.14;
      draw();
    };
    const sync = () => {
      cancelAnimationFrame(raf); raf = 0;
      if (still.matches) { [x, y] = pointer || rest(0); draw(); } else if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    };
    size(); [x, y] = rest(0); sync();
    document.fonts?.ready.then(() => { if (still.matches) draw(); });
    new ResizeObserver(() => { size(); draw(); }).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    still.addEventListener('change', sync);
    const hero = canvas.parentElement;
    hero.addEventListener('pointermove', (e) => { const b = canvas.getBoundingClientRect(); pointer = [e.clientX - b.left, e.clientY - b.top]; if (still.matches) sync(); });
    hero.addEventListener('pointerleave', () => { pointer = null; });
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
