#!/usr/bin/env node
// Builds /blog from the public Notion blog. No dependencies.
//   node scripts/build-blog.mjs            fetch from Notion, then build
//   node scripts/build-blog.mjs --cached   rebuild from .notion-cache (after CSS/template edits)
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, rename, unlink, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.notion-cache');
const SITE = 'https://shreyaschavhan.github.io';
const NOTION = 'https://shreyaschavhan.notion.site';
const COLLECTION = '784d3d9c-f959-4e11-bbcc-53d009572cd4';
const VIEW = '13750bfb-3b6e-42b7-a1c4-6413abbc4664';
const SPACE = 'a740da8b-5411-49c8-b993-c03eb8fabe2b';
const TAGS = '[qH]';
const CACHED = process.argv.includes('--cached');

// Stable URLs. A post missing here gets a slug from its title.
const SLUGS = {
  '23aa53e4-3119-80c7-a977-f8ec019f2c0e': 'bit-shifting-blind-sqli',
  '225a53e4-3119-80fe-9d09-e7df5a522fec': 'top-hacker-interviews',
  '155a53e4-3119-800d-9eec-c7f747f4df14': 'a-bug-in-100-hours',
  '144a53e4-3119-800e-87e0-d1039235c6c9': '4m-methodology',
  '105a53e4-3119-812a-9861-cca325a646dd': 'h1-report-notes-shared',
  '4d22dc25-c265-458f-8826-d2d09820c050': 'bug-bounty-notes',
  '9ccb71a2-1f87-4d71-be9e-112a52620a80': 'year-in-bug-bounties',
  '940c4606-b9aa-4347-9fea-2b6f27468d9c': 'still-not-finding-bugs',
  '7a82ad8d-c27f-4b52-bc54-64e6db57dae3': 'study-methodology',
  '98b1b9ff-6216-45c0-b97d-1e774992f300': 'roadmap-first-8-months',
  '821862e4-7bea-4e1a-984f-dd2e11a57447': 'h1-report-notes',
};
// Hand-built article: listed in the index, never overwritten.
const HANDMADE = new Set(['year-in-bug-bounties']);

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const val = (v) => v?.value?.value ?? v?.value ?? {};
const exists = (p) => access(p).then(() => true, () => false);
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'section';
const plain = (rich) => (rich ?? []).map(([t, marks]) => {
  const lm = marks?.find((m) => m[0] === 'lm');
  return lm ? lm[1].title || lm[1].href : t === '‣' ? '' : t;
}).join('');
const notionUrl = (id) => `${NOTION}/${id.replaceAll('-', '')}`;

async function retry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i + 1 >= tries) throw e;
      await new Promise((r) => setTimeout(r, 800 * 2 ** i));
    }
  }
}
async function pool(items, size, fn) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}
const api = (endpoint, body) => retry(async () => {
  const r = await fetch(`${NOTION}/api/v3/${endpoint}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(`${endpoint}: HTTP ${r.status}`);
  return r.json();
});

/* ---------- fetch ---------- */
async function loadPage(id) {
  const blocks = {}; const collections = {};
  const merge = (map) => {
    for (const [k, v] of Object.entries(map.block ?? {})) if (val(v).type) blocks[k] = val(v);
    for (const [k, v] of Object.entries(map.collection ?? {})) collections[k] = val(v);
  };
  const pull = async (pageId) => {
    let cursor = { stack: [] };
    for (let chunkNumber = 0; chunkNumber < 40; chunkNumber++) {
      const d = await api('loadPageChunk', { pageId, limit: 100, cursor, chunkNumber, verticalColumns: false });
      merge(d.recordMap); cursor = d.cursor;
      if (!cursor.stack.length) return;
    }
    throw new Error(`${pageId}: too many chunks`);
  };
  await pull(id);
  const wanted = () => {
    const miss = new Set();
    const walk = (x, top) => {
      const b = blocks[x];
      if (!b) return miss.add(x);
      for (const r of Object.values(b.properties ?? {})) for (const s of r) for (const m of s[1] ?? []) if (m[0] === 'eoi' && !blocks[m[1]]) miss.add(m[1]);
      if (b.type === 'page' && !top) return;
      (b.content ?? []).forEach((c) => walk(c));
    };
    walk(id, true);
    return [...miss];
  };
  for (let round = 0, miss = wanted(); miss.length; miss = wanted()) {
    if (++round > 8) throw new Error(`${id}: unreachable blocks ${miss}`);
    for (const m of miss) await pull(m);
  }
  return { id, blocks, collections };
}

async function fetchAll() {
  const q = await api('queryCollection', {
    source: { type: 'collection', id: COLLECTION, spaceId: SPACE },
    collectionView: { id: VIEW, spaceId: SPACE },
    loader: { type: 'reducer', reducers: { collection_group_results: { type: 'results', limit: 500 } }, searchQuery: '', userTimeZone: 'UTC' },
  });
  const ids = q.result.reducerResults.collection_group_results.blockIds;
  const pages = await pool(ids, 4, loadPage);
  const urls = [...new Set(pages.flatMap((p) => Object.values(p.blocks)).filter((b) => b.type === 'tweet').map((b) => b.properties.source[0][0]))];
  const tweets = Object.fromEntries(await pool(urls, 4, async (u) => {
    try {
      return [u, await retry(async () => {
        const r = await fetch(`https://publish.x.com/oembed?omit_script=true&dnt=true&url=${encodeURIComponent(u)}`, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }, 3)];
    } catch (e) { console.warn(`tweet ${u}: ${e.message}, falling back to a link`); return [u, null]; }
  }));
  await mkdir(CACHE, { recursive: true });
  await writeFile(path.join(CACHE, 'blog.json'), JSON.stringify({ pages, tweets }));
}

/* ---------- images ---------- */
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' };
// Named by content identity, not position, so edits in Notion can never pair a figure with an old picture.
async function saveImage(source, blockId, slug) {
  const name = createHash('sha256').update(`${blockId} ${source}`).digest('hex').slice(0, 12);
  const dir = path.join(ROOT, 'assets', 'blog', slug);
  await mkdir(dir, { recursive: true });
  const have = (await readdir(dir)).find((f) => f.replace(/\.\w+$/, '') === name);
  if (have) return `/assets/blog/${slug}/${have}`;
  return retry(async () => {
    const r = await fetch(`${NOTION}/image/${encodeURIComponent(source)}?table=block&id=${blockId}&spaceId=${SPACE}&width=1600&cache=v2`, { signal: AbortSignal.timeout(40000) });
    const ext = EXT[r.headers.get('content-type')?.split(';')[0]];
    if (!r.ok || !ext) throw new Error(`image ${slug}/${name}: HTTP ${r.status} ${r.headers.get('content-type')}`);
    const file = path.join(dir, `${name}.${ext}`);
    await writeFile(`${file}.part`, Buffer.from(await r.arrayBuffer()));
    await rename(`${file}.part`, file);
    return `/assets/blog/${slug}/${name}.${ext}`;
  });
}

async function pruneImages(slug, keep) {
  const dir = path.join(ROOT, 'assets', 'blog', slug);
  if (!(await exists(dir))) return;
  for (const f of await readdir(dir)) {
    if (/^(?:[0-9a-f]{12}|\d\d|cover)\.\w+(?:\.part)?$/.test(f) && !keep.has(`/assets/blog/${slug}/${f}`)) await unlink(path.join(dir, f));
  }
}

/* ---------- render ---------- */
let localPages = new Map(); // undashed Notion id -> slug
function href(url) {
  const s = String(url);
  const id = /notion\.(?:site|so)|^\//.test(s) && s.split(/[?#]/)[0].match(/([0-9a-f]{32})$/)?.[1];
  if (id && localPages.has(id)) return `/blog/${localPages.get(id)}/`;
  if (id && s.startsWith('/')) return `${NOTION}/${id}`;
  return /^(https?:|mailto:)/i.test(s) ? s : null;
}
function link(url, html, cls = '', local = true) {
  const u = local ? href(url) : url;
  if (!u) return html;
  return `<a${cls ? ` class="${cls}"` : ''} href="${esc(u)}"${u.startsWith('/') ? '' : ' target="_blank" rel="noopener noreferrer"'}>${html}</a>`;
}
function linkify(text) {
  let out = ''; let last = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
    out += esc(text.slice(last, m.index)) + link(m[0], esc(m[0]));
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}
function inline(rich, blocks) {
  return (rich ?? []).map(([text, marks = []]) => {
    const get = (k) => marks.find((m) => m[0] === k);
    if (get('lm')) return link(get('lm')[1].href, esc(get('lm')[1].title || get('lm')[1].href));
    if (get('eoi')) {
      const u = blocks[get('eoi')[1]]?.format?.original_url;
      if (!u) throw new Error(`unresolved embed ${get('eoi')[1]}`);
      return link(u, esc(u.replace(/^https?:\/\/(www\.)?|\/$/g, '')));
    }
    if (text === '‣') throw new Error(`unknown mention ${JSON.stringify(marks)}`);
    let h = (get('a') || get('c') ? esc(text) : linkify(text)).replace(/\n/g, '<br>');
    if (get('c')) h = `<code>${h}</code>`;
    if (get('b')) h = `<strong>${h}</strong>`;
    if (get('i')) h = `<em>${h}</em>`;
    if (get('_')) h = `<u>${h}</u>`;
    if (get('s')) h = `<s>${h}</s>`;
    if (get('h')) h = `<mark>${h}</mark>`;
    if (get('a')) h = link(get('a')[1], h);
    return h;
  }).join('');
}

const HEADS = ['header', 'sub_header', 'sub_sub_header'];
async function renderPost(page, post, tweets) {
  const { blocks } = page; const root = blocks[page.id];
  const toc = []; const ids = new Set(); const jobs = []; let figure = 0; let section = post.title;
  const used = []; const scan = (id) => { const b = blocks[id]; used.push(b.type); if (b.type !== 'page' || id === page.id) (b.content ?? []).forEach(scan); };
  scan(page.id);
  // Posts that open mid-level would skip h2, so they get one flat level.
  const levels = HEADS.filter((h) => used.includes(h));
  const flat = used.find((t) => HEADS.includes(t)) !== levels[0];

  const card = (url, title, note, local = true) => link(url, `<span>${esc(title)}</span><small>${esc(note)}</small>`, 'card', local);
  const kids = (b) => list(b.content ?? []);
  function list(idsIn) {
    let out = ''; let open = '';
    for (const id of idsIn) {
      const b = blocks[id];
      const tag = b.type === 'bulleted_list' ? 'ul' : b.type === 'numbered_list' ? 'ol' : '';
      if (tag !== open) { if (open) out += `</${open}>`; if (tag) out += tag === 'ol' && b.format?.list_start_index > 1 ? `<ol start="${Number(b.format.list_start_index)}">` : `<${tag}>`; open = tag; }
      out += block(id, b);
    }
    return open ? `${out}</${open}>` : out;
  }
  function block(id, b) {
    const p = b.properties ?? {}; const t = inline(p.title, blocks);
    if (HEADS.includes(b.type)) {
      const text = plain(p.title).trim();
      if (!text) return '';
      let a = slugify(text); while (ids.has(a)) a += '-x'; ids.add(a);
      const n = flat ? 2 : 2 + levels.indexOf(b.type);
      section = text; toc.push({ a, text, n });
      return `<h${n} id="${a}"><a class="anchor" href="#${a}">${t.replace(/<\/?(u|a)\b[^>]*>/g, '')}</a></h${n}>${kids(b)}`;
    }
    switch (b.type) {
      case 'text': return (t.trim() ? `<p>${t}</p>` : '') + (b.content?.length ? `<div class="indent">${kids(b)}</div>` : '');
      case 'bulleted_list': case 'numbered_list': return `<li>${t}${kids(b)}</li>`;
      case 'quote': return `<blockquote>${t ? `<p>${t}</p>` : ''}${kids(b)}</blockquote>`;
      case 'callout': return `<aside class="callout">${t ? `<p>${t}</p>` : ''}${kids(b)}</aside>`;
      case 'toggle': {
        if ((b.content ?? []).every((c) => blocks[c].type === 'table_of_contents')) return ''; // replaced by the sidebar
        return `<details><summary>${t}</summary>${kids(b)}</details>`;
      }
      case 'divider': return '<hr>';
      case 'code': {
        const src = plain(p.title);
        return `<div class="code"><button type="button" class="copy">copy</button><pre tabindex="0"><code>${esc(src)}</code></pre></div>`;
      }
      case 'image': {
        const n = ++figure; const key = `@@IMG${n}@@`; const f = b.format ?? {};
        jobs.push({ key, source: p.source[0][0], id });
        const w = Math.round(f.block_width || 0); const h = Math.round(w * (f.block_aspect_ratio || 0));
        const cap = inline(p.caption, blocks);
        return `<figure><a href="${key}" class="zoom"><img src="${key}" alt="${esc(plain(p.caption) || `Figure ${n}: ${section}`)}"${w && h ? ` width="${w}" height="${h}"` : ''} loading="lazy" decoding="async"></a>${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
      }
      case 'column_list': return `<div class="cols cols-${b.content.length}">${kids(b)}</div>`;
      case 'column': return `<div>${kids(b)}</div>`;
      case 'table': {
        const order = b.format.table_block_column_order; const head = b.format.table_block_column_header;
        const rows = b.content.map((r, i) => { const c = head && i === 0 ? 'th' : 'td'; return `<tr>${order.map((k) => `<${c}>${inline(blocks[r].properties?.[k], blocks)}</${c}>`).join('')}</tr>`; });
        return `<div class="table" tabindex="0"><table>${head ? `<thead>${rows.shift()}</thead>` : ''}<tbody>${rows.join('')}</tbody></table></div>`;
      }
      case 'bookmark': return card(p.link[0][0], plain(p.title) || p.link[0][0], href(p.link[0][0]).startsWith('/') ? 'on this blog' : new URL(p.link[0][0]).hostname);
      case 'external_object_instance': return card(b.format.original_url, b.format.original_url.replace(/^https?:\/\/|\/$/g, ''), b.format.domain);
      case 'video': return card(p.source[0][0], b.format?.link_title || 'Watch video', b.format?.link_provider || 'video');
      case 'tweet': {
        const u = p.source[0][0]; const o = tweets[u];
        const body = o?.html?.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1];
        const date = o?.html?.match(/<a [^>]*>([^<]*)<\/a>\s*<\/blockquote>/)?.[1] ?? '';
        if (!body) return card(u, 'View post', 'x.com');
        const text = body.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')
          .replace(/&(lt|gt|quot|#39|nbsp|mdash|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ', mdash: '—', amp: '&' })[e]);
        return `<blockquote class="tweet"><p>${esc(text).replace(/\n/g, '<br>')}</p><footer>${esc(o.author_name)} · ${link(u, `${esc(date) || 'post'} on X`)}</footer></blockquote>`;
      }
      case 'collection_view': {
        const cid = b.collection_id ?? b.format?.collection_pointer?.id;
        return card(notionUrl(page.id), plain(page.collections[cid]?.name) || 'Database', 'browse on Notion', false); // the rows only exist on Notion
      }
      case 'page': return card(notionUrl(id), plain(p.title), 'open on Notion');
      case 'table_of_contents': return ''; // replaced by the sidebar
      case 'transclusion_reference': return ''; // shared "connect with me" block, lives in the footer
      default: throw new Error(`${post.slug}: unsupported block "${b.type}"`);
    }
  }
  let body = list(root.content ?? []);
  body = body.replace(/(?:<hr>)+$/, '');
  await pool(jobs, 5, async (j) => { j.url = await saveImage(j.source, j.id, post.slug); });
  body = body.replace(/@@IMG(\d+)@@/g, (_, n) => jobs[n - 1].url);
  const cover = root.format?.page_cover ? await saveImage(root.format.page_cover, page.id, post.slug) : null;
  if (body.includes(`href="/blog/${post.slug}/"`)) throw new Error(`${post.slug}: links to itself`);
  return { body, toc, cover, figures: figure, images: new Set([cover, ...jobs.map((j) => j.url)]) };
}

/* ---------- templates ---------- */
const FAV = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%23191614'/%3E%3Ctext x='32' y='42' font-family='monospace' font-size='28' font-weight='700' text-anchor='middle' fill='%23f5f1ec'%3ESC%3C/text%3E%3C/svg%3E";
const REACTIONS = 'https://blog-reactions.h1-3989880-research.workers.dev'; // same URL as blog/reactions.js
const CSP = `default-src 'none'; connect-src ${REACTIONS}; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; base-uri 'none'; form-action 'none'`;
const SOCIAL = [['X', 'https://twitter.com/shreyas_chavhan'], ['Instagram', 'https://www.instagram.com/its.me.shreyas'], ['LinkedIn', 'https://www.linkedin.com/in/shreyaschavhan/'], ['HackerOne', 'https://hackerone.com/shreyaschavhan'], ['PayPal', 'https://paypal.me/shreyaschavhan']];
const day = (d, o = { day: '2-digit', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'Asia/Kolkata' }).format(d);

const shell = ({ title, desc, url, image, type, cls, main }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="#150414">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${url}">
${image ? `<meta property="og:image" content="${SITE}${image}">\n<meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}
<meta name="twitter:creator" content="@shreyas_chavhan">
<link rel="icon" type="image/svg+xml" href="${FAV}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&amp;family=Newsreader:ital,opsz,wght@0,6..72,400;1,6..72,400&amp;family=JetBrains+Mono:wght@400;500&amp;display=swap">
<link rel="stylesheet" href="/blog/blog.css">
<script src="/blog/blog.js" defer></script>${cls === 'post' ? '\n<link rel="stylesheet" href="/blog/reactions.css">\n<script src="/blog/reactions.js" defer></script>' : ''}
</head>
<body class="${cls}">
<a class="skip" href="#main">Skip to content</a>
<nav class="nav" aria-label="Primary"><div class="wrap">
<a class="brand" href="/">Shreyas Chavhan</a><a href="/blog/"${cls === 'index' ? ' aria-current="page"' : ''}>Blog</a>
${cls === 'index' ? '<button id="pause" type="button" hidden>Pause sky</button>' : '<span class="offset" aria-hidden="true"></span>'}
</div></nav>
${main}
<footer class="foot"><div class="wrap"><p>Connect with me</p><ul>${SOCIAL.map(([n, u]) => `<li>${link(u, n)}</li>`).join('')}</ul></div></footer>
</body>
</html>
`;

const row = (p) => `<li><a class="row" href="/blog/${p.slug}/"><time datetime="${p.date.toISOString().slice(0, 10)}">${day(p.date, { day: '2-digit', month: 'short' })}</time><span class="row-title">${esc(p.title)}</span><span class="row-meta">${esc([...p.tags, `${p.minutes} min`].join(' · '))}</span></a></li>`;

function indexPage(posts) {
  const years = [...new Set(posts.map((p) => p.date.getUTCFullYear()))];
  return shell({
    title: 'Field notes — Shreyas Chavhan', type: 'website', url: '/blog/', cls: 'index', image: posts.find((p) => p.cover)?.cover,
    desc: 'Bug bounty methods, techniques and lessons by Shreyas Chavhan, written as I learn them.',
    main: `<header class="hero"><canvas id="sky" aria-hidden="true"></canvas><div class="wrap">
<h1>Field notes</h1>
<p>Bug bounty methods, techniques and lessons, written as I learn them.</p>
</div></header>
<main id="main" class="wrap">
<div class="find" hidden><label for="q">Filter posts</label><input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="sql, notes, 2024"><kbd>/</kbd></div>
${years.map((y) => `<section class="year"><h2>${y}</h2><ol>${posts.filter((p) => p.date.getUTCFullYear() === y).map(row).join('\n')}</ol></section>`).join('\n')}
<p class="none" role="status" hidden>No posts match that filter.</p>
</main>`,
  });
}

// Shown by blog/reactions.js once the counts load. The hand-built article has its own copy.
const likeButton = (slug) => `<div class="like" data-post="${slug}" hidden><button type="button" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.2 12.9a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1z"/></svg><span>Like this post</span><span></span></button><small role="status"></small></div>`;

function postPage(p, newer, older) {
  const near = (q, label) => (q ? `<a href="/blog/${q.slug}/"><small>${label}</small><span>${esc(q.title)}</span></a>` : '<span></span>');
  return shell({
    title: `${p.title} — Shreyas Chavhan`, type: 'article', url: `/blog/${p.slug}/`, cls: 'post', image: p.cover, desc: p.desc,
    main: `<header class="head wrap">
<p class="meta"><time datetime="${p.date.toISOString().slice(0, 10)}">${day(p.date)}</time>${p.tags.map((t) => `<span>${esc(t)}</span>`).join('')}<span>${p.minutes} min read</span><span class="views" hidden></span></p>
<h1${p.title.length > 75 ? ' class="long"' : ''}>${esc(p.title)}</h1>
</header>
${p.cover ? `<div class="cover"><img src="${p.cover}" alt="" decoding="async"></div>` : ''}
<div class="wrap body${p.toc.length > 1 ? '' : ' no-toc'}">
${p.toc.length > 1 ? `<nav class="toc" aria-label="On this page"><ol>${p.toc.map((h) => `<li class="l${h.n}"><a href="#${h.a}">${esc(h.text)}</a></li>`).join('')}</ol></nav>` : ''}
<main id="main"><article>${p.body}</article>${likeButton(p.slug)}</main>
</div>
<nav class="near wrap" aria-label="More posts">${near(newer, 'Newer')}${near(older, 'Older')}</nav>
<dialog id="zoom" aria-label="Expanded image"><button type="button">close</button><img alt=""></dialog>`,
  });
}

/* ---------- build ---------- */
if (!CACHED || !(await exists(path.join(CACHE, 'blog.json')))) await fetchAll();
const { pages, tweets } = JSON.parse(await readFile(path.join(CACHE, 'blog.json'), 'utf8'));
const posts = pages.map((page) => {
  const b = page.blocks[page.id]; const title = plain(b.properties.title).trim();
  return { page, title, slug: SLUGS[page.id] ?? slugify(title), date: new Date(b.created_time), tags: plain(b.properties[TAGS]).split(',').filter(Boolean).map((t) => t.toLowerCase()) };
}).sort((a, b) => b.date - a.date);
if (new Set(posts.map((p) => p.slug)).size !== posts.length) throw new Error('duplicate slug: add one to SLUGS');
localPages = new Map(posts.map((p) => [p.page.id.replaceAll('-', ''), p.slug]));

for (const p of posts) {
  const text = [];
  const walk = (id) => { const b = p.page.blocks[id]; if (!b) return; if (id !== p.page.id) for (const [k, r] of Object.entries(b.properties ?? {})) if (b.type === 'table_row' || k === 'title' && b.type !== 'image') text.push(plain(r)); if (b.type !== 'page' || id === p.page.id) (b.content ?? []).forEach(walk); };
  walk(p.page.id);
  p.minutes = Math.max(1, Math.round(text.join(' ').split(/\s+/).length / 220));
  const lead = Object.values((p.page.blocks[p.page.id].content ?? []).map((id) => p.page.blocks[id])).filter((b) => b.type === 'text').map((b) => plain(b.properties?.title).trim()).find((t) => t.length > 60) ?? p.title;
  p.desc = lead.replace(/\s+/g, ' ').replace(/^(.{0,155})(\s.*|$)/, (_, a, r) => a + (r.trim() ? '…' : ''));
  if (!HANDMADE.has(p.slug)) Object.assign(p, await renderPost(p.page, p, tweets));
}
for (const [i, p] of posts.entries()) {
  if (HANDMADE.has(p.slug)) continue;
  const dir = path.join(ROOT, 'blog', p.slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), postPage(p, posts[i - 1], posts[i + 1]));
  console.log(`${p.slug}: ${p.figures} images, ${p.toc.length} headings, ${p.minutes} min`);
}
await writeFile(path.join(ROOT, 'blog', 'index.html'), indexPage(posts));
for (const p of posts) if (p.images) await pruneImages(p.slug, p.images); // only after every page is written
console.log(`index: ${posts.length} posts`);
