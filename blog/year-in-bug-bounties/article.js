(() => {
  'use strict';

  const data = window.BLOG_DATA;
  if (!data) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  function svgElement(tag, attributes = {}, text = '') {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    if (text) node.textContent = text;
    return node;
  }

  function add(parent, tag, attributes, text) {
    const node = svgElement(tag, attributes, text);
    parent.appendChild(node);
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function linePath(points) {
    return points.map(([x, y], index) => `${index ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
  }

  function shortMonth(label) {
    return String(label).slice(0, 3);
  }

  function bindTooltip(element, tooltip, text, shell) {
    const show = (event) => {
      tooltip.textContent = text;
      tooltip.hidden = false;
      const shellBox = shell.getBoundingClientRect();
      const targetBox = element.getBoundingClientRect();
      const pointerX = event?.clientX || targetBox.left + targetBox.width / 2;
      const pointerY = event?.clientY || targetBox.top;
      tooltip.style.left = `${Math.max(4, Math.min(shellBox.width - 130, pointerX - shellBox.left + 10))}px`;
      tooltip.style.top = `${Math.max(4, pointerY - shellBox.top - 44)}px`;
    };
    const hide = () => { tooltip.hidden = true; };
    element.addEventListener('pointerenter', show);
    element.addEventListener('pointermove', show);
    element.addEventListener('pointerleave', hide);
    element.addEventListener('focus', show);
    element.addEventListener('blur', hide);
  }

  function renderHeroSpark() {
    const svg = document.getElementById('heroSpark');
    if (!svg) return;
    clear(svg);
    const width = 520;
    const height = 96;
    const baseline = 83;
    const values = data.monthly.map((item) => item.bounty);
    const max = Math.max(...values, 1);
    const points = values.map((value, index) => [18 + index * ((width - 36) / (values.length - 1)), baseline - (value / max) * 63]);
    const defs = add(svg, 'defs');
    const gradient = add(defs, 'linearGradient', { id: 'heroGradient', x1: '0', y1: '0', x2: '0', y2: '1' });
    add(gradient, 'stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': '0.34' });
    add(gradient, 'stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': '0' });
    add(svg, 'path', { d: `${linePath(points)} L ${points.at(-1)[0]} ${baseline} L ${points[0][0]} ${baseline} Z`, fill: 'url(#heroGradient)' });
    add(svg, 'path', { d: linePath(points), fill: 'none', stroke: 'var(--accent)', 'stroke-width': '2', 'vector-effect': 'non-scaling-stroke' });
    points.forEach(([x, y], index) => {
      if (values[index] > 0) add(svg, 'circle', { cx: x, cy: y, r: index === 8 ? 4 : 2.5, fill: index === 8 ? 'var(--fg)' : 'var(--accent)' });
    });
    add(svg, 'text', { x: 18, y: 92, fill: 'var(--fg-faint)', 'font-family': 'var(--font-mono)', 'font-size': '8' }, 'JUL 23');
    add(svg, 'text', { x: width - 48, y: 92, fill: 'var(--fg-faint)', 'font-family': 'var(--font-mono)', 'font-size': '8' }, 'JUN 24');
  }

  const metricConfig = {
    hours: { key: 'hours', label: 'hours', format: (value) => `${value.toFixed(1)}h`, spoken: (value) => `${value.toFixed(1)} hours` },
    reports: { key: 'reports', label: 'reports', format: (value) => String(value) },
    valid: { key: 'valid', label: 'valid reports', format: (value) => String(value) },
    bounty: { key: 'bounty', label: 'paid bounty', format: (value) => money.format(value) },
  };

  function renderOverview(metric = 'hours') {
    const svg = document.getElementById('overviewChart');
    const tooltip = document.getElementById('overviewTooltip');
    if (!svg || !tooltip) return;
    const config = metricConfig[metric] || metricConfig.hours;
    const values = data.monthly.map((item) => item[config.key]);
    const width = 900;
    const height = 330;
    const margin = { top: 25, right: 24, bottom: 46, left: 50 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const max = Math.max(...values, 1) * 1.08;
    clear(svg);

    const defs = add(svg, 'defs');
    const gradient = add(defs, 'linearGradient', { id: 'areaGradient', x1: '0', y1: '0', x2: '0', y2: '1' });
    add(gradient, 'stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': '0.54' });
    add(gradient, 'stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': '0' });

    for (let step = 0; step <= 4; step += 1) {
      const y = margin.top + innerHeight - step * innerHeight / 4;
      add(svg, 'line', { class: 'grid-line', x1: margin.left, y1: y, x2: width - margin.right, y2: y });
      add(svg, 'text', { x: margin.left - 9, y: y + 3, 'text-anchor': 'end' }, config.format(max * step / 4));
    }
    add(svg, 'line', { class: 'axis-line', x1: margin.left, y1: margin.top + innerHeight, x2: width - margin.right, y2: margin.top + innerHeight });

    const stepX = innerWidth / data.monthly.length;
    const barWidth = Math.min(38, stepX * 0.5);
    const points = [];
    data.monthly.forEach((item, index) => {
      const value = item[config.key];
      const x = margin.left + stepX * index + stepX / 2;
      const y = margin.top + innerHeight - (value / max) * innerHeight;
      points.push([x, y]);
      const bar = add(svg, 'rect', {
        class: 'bar',
        x: x - barWidth / 2,
        y,
        width: barWidth,
        height: Math.max(0.5, margin.top + innerHeight - y),
        rx: 2,
        tabindex: '0',
        role: 'graphics-symbol',
        'aria-label': `${item.month}: ${config.spoken ? config.spoken(value) : `${config.format(value)} ${config.label}`}`,
      });
      bindTooltip(bar, tooltip, `${item.month} · ${config.format(value)}`, svg.parentElement);
      add(svg, 'text', { x, y: height - 17, 'text-anchor': 'middle' }, shortMonth(item.month));
    });
    add(svg, 'path', { class: 'data-line', d: linePath(points) });
    points.forEach(([x, y]) => add(svg, 'circle', { cx: x, cy: y, r: 2.6, fill: 'var(--accent)' }));
    svg.setAttribute('aria-label', `Monthly ${config.label} from July 2023 through June 2024`);
  }

  function initMetricSwitch() {
    const switcher = document.getElementById('metricSwitch');
    if (!switcher) return;
    switcher.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-metric]');
      if (!button) return;
      switcher.querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      renderOverview(button.dataset.metric);
    });
  }

  function renderDays() {
    const chart = document.getElementById('daysChart');
    if (!chart) return;
    const fragment = document.createDocumentFragment();
    data.monthly.forEach((item) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'month-bar';
      const percentage = item.daysAvailable ? item.days / item.daysAvailable * 100 : 0;
      wrapper.innerHTML = `<div class="month-bar-track" title="${item.month}: ${item.days} of ${item.daysAvailable} days"><div class="month-bar-fill" style="--fill:${percentage.toFixed(2)}%"></div></div><strong>${item.days}/${item.daysAvailable}</strong><span>${shortMonth(item.month)}</span>`;
      fragment.appendChild(wrapper);
    });
    chart.replaceChildren(fragment);
  }

  function renderEffort() {
    const svg = document.getElementById('effortChart');
    const tooltip = document.getElementById('effortTooltip');
    const legend = document.getElementById('effortLegend');
    if (!svg || !tooltip || !legend) return;
    const categories = [
      ['automation', 'automation', 'var(--accent)'],
      ['recon', 'recon', 'var(--cyan)'],
      ['testing', 'testing', 'var(--ok)'],
      ['reporting', 'reporting', 'var(--warn)'],
      ['other', 'other', 'var(--violet)'],
    ];
    legend.innerHTML = `${categories.map(([, label, color]) => `<span><i style="--legend-color:${color}"></i>${label}</span>`).join('')}<span><i style="--legend-color:var(--fg)"></i>cyber study</span>`;
    clear(svg);
    const width = 900;
    const height = 360;
    const margin = { top: 24, right: 24, bottom: 48, left: 46 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const max = Math.max(...data.effort.map((item) => Math.max(item.bugBounty, item.cyberStudy)), 1) * 1.08;
    for (let step = 0; step <= 4; step += 1) {
      const y = margin.top + innerHeight - step * innerHeight / 4;
      add(svg, 'line', { class: 'grid-line', x1: margin.left, y1: y, x2: width - margin.right, y2: y });
      add(svg, 'text', { x: margin.left - 8, y: y + 3, 'text-anchor': 'end' }, `${Math.round(max * step / 4)}h`);
    }
    const stepX = innerWidth / data.effort.length;
    const barWidth = Math.min(38, stepX * 0.54);
    const cyberPoints = [];
    data.effort.forEach((item, index) => {
      const x = margin.left + index * stepX + stepX / 2;
      let currentY = margin.top + innerHeight;
      categories.forEach(([key, label, color]) => {
        const value = item[key];
        if (value <= 0) return;
        const barHeight = value / max * innerHeight;
        currentY -= barHeight;
        const bar = add(svg, 'rect', {
          x: x - barWidth / 2,
          y: currentY,
          width: barWidth,
          height: Math.max(0.5, barHeight),
          rx: 1.5,
          fill: color,
          opacity: '0.78',
          tabindex: '0',
          role: 'graphics-symbol',
          'aria-label': `${item.month}: ${value.toFixed(1)} hours ${label}`,
        });
        bindTooltip(bar, tooltip, `${shortMonth(item.month)} · ${label} ${value.toFixed(1)}h`, svg.parentElement);
      });
      const cyberY = margin.top + innerHeight - item.cyberStudy / max * innerHeight;
      cyberPoints.push([x, cyberY]);
      add(svg, 'text', { x, y: height - 18, 'text-anchor': 'middle' }, shortMonth(item.month));
    });
    add(svg, 'path', { d: linePath(cyberPoints), fill: 'none', stroke: 'var(--fg)', 'stroke-width': '1.5', 'stroke-dasharray': '4 5', opacity: '0.78', 'vector-effect': 'non-scaling-stroke' });
    cyberPoints.forEach(([x, y], index) => {
      const point = add(svg, 'circle', { cx: x, cy: y, r: 3, fill: 'var(--bg-sunk)', stroke: 'var(--fg)', 'stroke-width': '1.5', tabindex: '0', role: 'graphics-symbol', 'aria-label': `${data.effort[index].month}: ${data.effort[index].cyberStudy.toFixed(1)} hours cyber study` });
      bindTooltip(point, tooltip, `${shortMonth(data.effort[index].month)} · study ${data.effort[index].cyberStudy.toFixed(1)}h`, svg.parentElement);
    });
  }

  function renderCadenceChart(svgId, averageId, entries) {
    const svg = document.getElementById(svgId);
    const average = document.getElementById(averageId);
    if (!svg || !average || !entries.length) return;
    clear(svg);
    const width = 420;
    const height = 220;
    const margin = { top: 14, right: 12, bottom: 34, left: 34 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const max = Math.max(...entries.map((item) => item.hours), 1) * 1.1;
    const stepX = innerWidth / entries.length;
    const barWidth = Math.max(5, Math.min(15, stepX * 0.58));
    for (let step = 0; step <= 3; step += 1) {
      const y = margin.top + innerHeight - step * innerHeight / 3;
      add(svg, 'line', { class: 'grid-line', x1: margin.left, y1: y, x2: width - margin.right, y2: y });
      add(svg, 'text', { x: margin.left - 6, y: y + 3, 'text-anchor': 'end' }, `${Math.round(max * step / 3)}h`);
    }
    entries.forEach((item, index) => {
      const barHeight = item.hours / max * innerHeight;
      const x = margin.left + index * stepX + stepX / 2;
      add(svg, 'rect', { class: 'bar', x: x - barWidth / 2, y: margin.top + innerHeight - barHeight, width: barWidth, height: Math.max(1, barHeight), rx: 1, tabindex: '0', role: 'graphics-symbol', 'aria-label': `${item.report}: ${item.label}` });
      if (index === 0 || index === entries.length - 1) add(svg, 'text', { x, y: height - 12, 'text-anchor': 'middle' }, item.report);
    });
    const avg = entries.reduce((sum, item) => sum + item.hours, 0) / entries.length;
    average.textContent = `avg ${avg.toFixed(1)}h`;
    const avgY = margin.top + innerHeight - avg / max * innerHeight;
    add(svg, 'line', { x1: margin.left, y1: avgY, x2: width - margin.right, y2: avgY, stroke: 'var(--fg)', 'stroke-width': '1', 'stroke-dasharray': '4 4', opacity: '0.75' });
  }

  function renderWeekly() {
    const svg = document.getElementById('weeklyChart');
    const readout = document.getElementById('weeklyReadout');
    if (!svg || !readout || !data.weekly.length) return;
    clear(svg);
    const width = 900;
    const height = 300;
    const margin = { top: 22, right: 18, bottom: 38, left: 42 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const max = Math.max(...data.weekly.map((item) => item.hours), 1) * 1.08;
    const points = data.weekly.map((item, index) => [margin.left + index * innerWidth / (data.weekly.length - 1), margin.top + innerHeight - item.hours / max * innerHeight]);
    const defs = add(svg, 'defs');
    const gradient = add(defs, 'linearGradient', { id: 'weeklyGradient', x1: '0', y1: '0', x2: '0', y2: '1' });
    add(gradient, 'stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': '0.38' });
    add(gradient, 'stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': '0' });
    for (let step = 0; step <= 4; step += 1) {
      const y = margin.top + innerHeight - step * innerHeight / 4;
      add(svg, 'line', { class: 'grid-line', x1: margin.left, y1: y, x2: width - margin.right, y2: y });
      add(svg, 'text', { x: margin.left - 7, y: y + 3, 'text-anchor': 'end' }, `${Math.round(max * step / 4)}h`);
    }
    add(svg, 'path', { d: `${linePath(points)} L ${points.at(-1)[0]} ${margin.top + innerHeight} L ${points[0][0]} ${margin.top + innerHeight} Z`, fill: 'url(#weeklyGradient)' });
    add(svg, 'path', { class: 'data-line', d: linePath(points) });
    data.weekly.forEach((item, index) => {
      const [x, y] = points[index];
      const point = add(svg, 'circle', { class: 'data-point', cx: x, cy: y, r: 3.2, tabindex: '0', role: 'graphics-symbol', 'aria-label': `${item.week}, ${item.date}: ${item.hours.toFixed(1)} hours` });
      const show = () => { readout.textContent = `${item.week} · ${item.date} · ${item.hours.toFixed(1)}h`; };
      point.addEventListener('pointerenter', show);
      point.addEventListener('focus', show);
    });
    [1, 13, 26, 39, 52].forEach((week) => {
      const index = week - 1;
      add(svg, 'text', { x: points[index][0], y: height - 12, 'text-anchor': 'middle' }, `W${week}`);
    });
  }

  function initEmotionConsole() {
    const steps = document.getElementById('emotionSteps');
    const panel = document.getElementById('emotionPanel');
    if (!steps || !panel) return;
    steps.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-phase]');
      if (!button) return;
      steps.querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      const copy = steps.querySelector(`template[data-phase-copy="${button.dataset.phase}"]`);
      panel.textContent = copy?.content.textContent || '';
    });
  }

  function initLessonSearch() {
    const input = document.getElementById('lessonSearch');
    const count = document.getElementById('lessonCount');
    const lessons = [...document.querySelectorAll('[data-lesson]')];
    if (!input || !count || !lessons.length) return;
    const update = () => {
      const query = input.value.trim().toLocaleLowerCase();
      let visible = 0;
      lessons.forEach((lesson) => {
        const matches = !query || lesson.textContent.toLocaleLowerCase().includes(query);
        lesson.hidden = !matches;
        if (matches) visible += 1;
      });
      count.textContent = `${visible} ${visible === 1 ? 'note' : 'notes'}`;
    };
    input.addEventListener('input', update);
    update();
  }

  function initLightbox() {
    const dialog = document.getElementById('lightbox');
    const image = document.getElementById('lightboxImage');
    const caption = document.getElementById('lightboxCaption');
    const close = dialog?.querySelector('.lightbox-close');
    if (!dialog || !image || !caption || !close) return;
    document.addEventListener('click', (event) => {
      const button = event.target.closest('.media-open[data-full]');
      if (!button) return;
      image.src = button.dataset.full;
      image.alt = button.dataset.caption || 'Expanded article image';
      caption.textContent = button.dataset.caption || '';
      dialog.showModal();
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      image.removeAttribute('src');
      caption.textContent = '';
    });
  }

  function initReveal() {
    const elements = document.querySelectorAll('.reveal');
    if (reducedMotion || !('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('in'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.04 });
    elements.forEach((element) => observer.observe(element));
  }

  function initProgressAndToc() {
    const progress = document.getElementById('readProgress');
    const percent = document.getElementById('tocPercent');
    const nav = document.getElementById('tocNav');
    if (progress && percent) {
      let ticking = false;
      const update = () => {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const value = Math.max(0, Math.min(100, window.scrollY / max * 100));
        progress.style.width = `${value.toFixed(2)}%`;
        percent.textContent = `${Math.round(value)}%`;
        ticking = false;
      };
      window.addEventListener('scroll', () => {
        if (!ticking) requestAnimationFrame(update);
        ticking = true;
      }, { passive: true });
      update();
    }
    if (!nav || !('IntersectionObserver' in window)) return;
    const links = [...nav.querySelectorAll('a')];
    const sections = links.map((link) => document.querySelector(link.getAttribute('href'))).filter(Boolean);
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (!visible.length) return;
      const id = visible[0].target.id;
      links.forEach((link) => {
        if (link.getAttribute('href') === `#${id}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }, { rootMargin: '-18% 0px -70% 0px', threshold: 0 });
    sections.forEach((section) => observer.observe(section));
  }

  function initReadingTime() {
    const output = document.getElementById('readTime');
    const article = document.getElementById('article');
    if (!output || !article) return;
    const words = article.textContent.trim().split(/\s+/).filter(Boolean).length;
    output.textContent = `${Math.max(1, Math.ceil(words / 220))} min read`;
  }

  function showToast(message) {
    const toast = document.getElementById('shareToast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.setTimeout(() => toast.classList.remove('show'), 1800);
  }

  function initShare() {
    const button = document.getElementById('shareButton');
    if (!button) return;
    button.addEventListener('click', async () => {
      const shareData = { title: document.title, text: document.querySelector('meta[name="description"]')?.content || '', url: location.href };
      try {
        if (navigator.share) await navigator.share(shareData);
        else {
          await navigator.clipboard.writeText(location.href);
          showToast('link copied');
        }
      } catch (error) {
        if (error?.name !== 'AbortError') showToast('copy failed');
      }
    });
  }

  function init() {
    document.getElementById('year').textContent = new Date().getFullYear();
    renderHeroSpark();
    renderOverview();
    initMetricSwitch();
    renderDays();
    renderEffort();
    renderCadenceChart('privateCadence', 'privateAverage', data.cadence.privateProgram);
    renderCadenceChart('quoraCadence', 'quoraAverage', data.cadence.quora);
    renderWeekly();
    initEmotionConsole();
    initLessonSearch();
    initLightbox();
    initProgressAndToc();
    initReadingTime();
    initShare();
    initReveal();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
