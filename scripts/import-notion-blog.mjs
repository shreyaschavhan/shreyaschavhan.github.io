#!/usr/bin/env node

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PAGE_ID = '9ccb71a2-1f87-4d71-be9e-112a52620a80';
const SOURCE_URL = 'https://shreyaschavhan.notion.site/Year-in-Bug-Bounties-from-0-to-25-700-in-12-months-Stats-Graphs-Learnings-Experiences-Plan-9ccb71a21f874d71be9e112a52620a80';
const API_ROOT = 'https://www.notion.so/api/v3';
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const ARTICLE_DIR = path.join(ROOT, 'blog', 'year-in-bug-bounties');
const ASSET_DIR = path.join(ROOT, 'assets', 'blog', 'year-in-bug-bounties');
const ARTICLE_PATH = path.join(ARTICLE_DIR, 'index.html');
const DATA_PATH = path.join(ARTICLE_DIR, 'article-data.js');

const TABLE_IDS = {
  halfYear: 'ea895dcf-9429-4c06-8354-f654d2fe9e28',
  quarterly3: '0e516e4d-bbeb-458e-9590-38827567b9dc',
  quarterly4: '9dea346e-6fcb-44db-ad02-5cfa21acd383',
  monthly: 'a5af1ac9-72d1-4ad1-8308-823d29f6d75c',
  effort: 'b679b8a4-9670-4cc3-b496-d336ca191814',
  cadencePrivate: '8f1636d7-0351-4d0c-a80e-bc7154a36364',
  cadenceQuora: '0a2ad87b-45f2-406f-a04c-c5349f2bb490',
  weekly: '2bd3bf75-5de7-49d5-a19a-05f196525e1b',
  mistakes: '9d2664ad-654e-4042-94a9-d6b8839f6c0e',
};

const TWEET_MEDIA = {
  '1776934133815496994': 'https://pbs.twimg.com/media/GKjwLWAXUAAmfmD?format=jpg&name=900x900',
  '1763451572141408655': 'https://pbs.twimg.com/card_img/2082982693814382592/boFCVnlC?format=jpg&name=small',
  '1772799609586557180': 'https://pbs.twimg.com/media/GJo_1-oWEAA8iWI?format=jpg&name=medium',
  '1793151229033640197': 'https://pbs.twimg.com/media/GOKNOvYXcAA6QfO?format=jpg&name=small',
  '1753668854989951209': 'https://pbs.twimg.com/media/GFZIMTbWgAAPI8d?format=png&name=900x900',
  '1784412741949907135': 'https://pbs.twimg.com/media/GMOB7ntX0AA_WVz?format=jpg&name=900x900',
  '1773943354612744330': 'https://pbs.twimg.com/media/GJ5QFGgWwAAl17z?format=jpg&name=small',
  '1810570528446361800': 'https://pbs.twimg.com/media/GSBwTMkWkAAi9EB?format=jpg&name=medium',
};

const COPY_FIXES = [
  [/\bin into\b/gi, 'into'],
  [/How much time did I spent hacking vs learning\?/gi, 'How much time did I spend hacking vs learning?'],
  [/How has been my emotions for the last 12 months\? How do I deal with Emotional Highs and Emotional lows in Bug Bounties\?/gi, 'How have my emotions changed over the last 12 months? How do I deal with emotional highs and lows in bug bounties?'],
  [/What mistakes did I do\? What corrections did I make that bring me results\?/gi, 'What mistakes did I make? What corrections brought results?'],
  [/\bBountes\b/g, 'Bounties'],
  [/\bminial\b/gi, 'menial'],
  [/\bimportat\b/gi, 'important'],
  [/both emotional highs and lows causes/gi, 'both emotional highs and lows cause'],
  [/both emotional lows and emotional highs affects/gi, 'both emotional lows and emotional highs affect'],
  [/\bworse case scenario\b/gi, 'worst-case scenario'],
];

const blocks = {};
const collections = {};
const assetByBlock = new Map();
const assetInfoByBlock = new Map();
const tweetByUrl = new Map();
const usedHeadingIds = new Set();
let lessonBlockIds = new Set();

function cleanText(value = '') {
  return COPY_FIXES.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), String(value));
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttr(value = '') {
  return escapeHtml(value).replaceAll('\n', ' ');
}

function decodeHtml(value = '') {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&#x27;', "'")
    .replaceAll('&#8217;', '’')
    .replaceAll('&mdash;', '—')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function richPlain(value) {
  if (!Array.isArray(value)) return '';
  return cleanText(value.map((part) => Array.isArray(part) ? (part[0] || '') : '').join('')).trim();
}

function blockTitle(block) {
  return richPlain(block?.properties?.title);
}

function renderRich(value) {
  if (!Array.isArray(value)) return '';
  return value.map((part) => {
    if (!Array.isArray(part)) return '';
    let rendered = escapeHtml(cleanText(part[0] || '')).replaceAll('\n', '<br />');
    for (const annotation of part[1] || []) {
      if (!Array.isArray(annotation)) continue;
      const [kind, data] = annotation;
      if (kind === 'b') rendered = `<strong>${rendered}</strong>`;
      if (kind === 'i') rendered = `<em>${rendered}</em>`;
      if (kind === '_') rendered = `<u>${rendered}</u>`;
      if (kind === 's') rendered = `<s>${rendered}</s>`;
      if (kind === 'c') rendered = `<code>${rendered}</code>`;
      if (kind === 'lm' && data?.href) {
        const label = cleanText(part[0] || '').trim() === '‣'
          ? escapeHtml(data.title || data.link_provider || data.href)
          : rendered;
        rendered = `<a href="${escapeAttr(data.href)}" target="_blank" rel="noopener">${label}</a>`;
      }
    }
    return rendered;
  }).join('');
}

function slugify(value) {
  return cleanText(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64) || 'section';
}

function preferredHeadingId(text) {
  const lower = cleanText(text).toLowerCase();
  if (lower.includes('table of content')) return 'source-toc';
  if (lower.includes('why am i writing')) return 'why';
  if (lower.includes('the review')) return 'year-review';
  if (lower.includes('time audit')) return 'time-audit';
  if (lower.includes('how many days')) return 'days-worked';
  if (lower.includes('hacking vs learning')) return 'work-mix';
  if (lower.includes('time between every consecutive')) return 'report-cadence';
  if (lower.includes('effort') && lower.includes('weekly')) return 'weekly-effort';
  if (lower.includes('how have my emotions') || lower.includes('how has been my emotions')) return 'emotional-cycle';
  if (lower.includes('learnings from feeling')) return 'emotional-learnings';
  if (lower.includes('what mistakes')) return 'mistakes';
  if (lower.includes('what to expect emotionally')) return 'beginner-journey';
  if (lower.includes('all my learnings')) return 'lessons';
  if (lower.includes('top 8 tweets')) return 'top-tweets';
  if (lower.includes('thank you very much')) return 'thanks';
  if (lower.includes('connect with me')) return 'connect';
  let id = slugify(text);
  const base = id;
  let suffix = 2;
  while (usedHeadingIds.has(id)) id = `${base}-${suffix++}`;
  return id;
}

function getBlock(id) {
  return blocks[id]?.value?.value || null;
}

async function postJson(endpoint, body) {
  const response = await fetch(`${API_ROOT}/${endpoint}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${endpoint}: HTTP ${response.status}`);
  return response.json();
}

async function loadPage() {
  let cursor = { stack: [] };
  let chunkNumber = 0;
  do {
    const data = await postJson('loadCachedPageChunk', {
      pageId: PAGE_ID,
      limit: 100,
      cursor,
      chunkNumber,
      verticalColumns: false,
    });
    Object.assign(blocks, data.recordMap?.block || {});
    Object.assign(collections, data.recordMap?.collection || {});
    cursor = data.cursor || { stack: [] };
    chunkNumber += 1;
  } while (cursor.stack?.length && chunkNumber < 50);
  if (cursor.stack?.length) throw new Error('Notion import stopped before final chunk');
  return chunkNumber;
}

function extensionFor(source, contentType = '') {
  const url = new URL(source);
  const requested = url.searchParams.get('format');
  if (requested && /^[a-z0-9]+$/i.test(requested)) return `.${requested.toLowerCase().replace('jpeg', 'jpg')}`;
  const fromPath = path.extname(decodeURIComponent(url.pathname)).toLowerCase();
  if (/^\.(png|jpe?g|gif|webp|svg)$/.test(fromPath)) return fromPath.replace('.jpeg', '.jpg');
  const mime = contentType.split(';')[0].trim();
  return ({
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'image/svg+xml': '.svg',
  })[mime] || '.png';
}

function imageDimensions(buffer, extension) {
  if (extension === '.png' && buffer.length >= 24 && buffer.subarray(1, 4).toString() === 'PNG') {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (extension === '.jpg' && buffer.length >= 10 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    const startOfFrame = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue; }
      const marker = buffer[offset + 1];
      if (startOfFrame.has(marker)) {
        return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
      }
      if (marker === 0xd8 || marker === 0xd9) { offset += 2; continue; }
      const size = buffer.readUInt16BE(offset + 2);
      if (size < 2) break;
      offset += size + 2;
    }
  }
  return {};
}

function dimensionAttributes(info = {}) {
  return Number.isFinite(info.width) && Number.isFinite(info.height)
    ? ` width="${info.width}" height="${info.height}"`
    : '';
}

async function writeIfChanged(target, contents) {
  const next = Buffer.isBuffer(contents) ? contents : Buffer.from(contents);
  try {
    const current = await readFile(target);
    if (current.equals(next)) return false;
  } catch {}
  await writeFile(target, next);
  return true;
}

async function signedUrls(items) {
  const output = [];
  for (let index = 0; index < items.length; index += 50) {
    const batch = items.slice(index, index + 50);
    const result = await postJson('getSignedFileUrls', {
      urls: batch.map((item) => ({
        url: item.source,
        permissionRecord: { table: 'block', id: item.permissionId },
      })),
    });
    if (result.signedUrls?.length !== batch.length) throw new Error('Notion returned incomplete signed URL batch');
    output.push(...result.signedUrls);
  }
  return output;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  }));
  return results;
}

async function importSourceImages() {
  const root = getBlock(PAGE_ID);
  const imageBlocks = Object.values(blocks)
    .map((record) => record?.value?.value)
    .filter((block) => block?.type === 'image');
  const items = imageBlocks.map((block, index) => ({
    key: block.id,
    permissionId: block.id,
    source: richPlain(block.properties?.source),
    caption: richPlain(block.properties?.caption),
    index: index + 1,
    kind: 'source',
  }));
  items.push(
    { key: 'page-icon', permissionId: PAGE_ID, source: root.format?.page_icon, caption: 'Original calendar icon', kind: 'icon' },
    { key: 'page-cover', permissionId: PAGE_ID, source: root.format?.page_cover, caption: 'Original credited article cover', kind: 'cover' },
  );
  const valid = items.filter((item) => item.source);
  const urls = await signedUrls(valid);
  return mapLimit(valid, 6, async (item, index) => {
    const response = await fetch(urls[index]);
    if (!response.ok) throw new Error(`Asset ${item.key}: HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const extension = extensionFor(item.source, response.headers.get('content-type') || '');
    let filename;
    if (item.kind === 'icon') filename = `article-icon${extension}`;
    else if (item.kind === 'cover') filename = `original-cover${extension}`;
    else {
      const label = slugify(item.caption || `source-visual-${item.index}`).slice(0, 42);
      filename = `${String(item.index).padStart(2, '0')}-${label}-${item.key.slice(0, 6)}${extension}`;
    }
    await writeIfChanged(path.join(ASSET_DIR, filename), buffer);
    assetByBlock.set(item.key, filename);
    const dimensions = imageDimensions(buffer, extension);
    assetInfoByBlock.set(item.key, { filename, ...dimensions });
    return { id: item.key, filename, source: item.source, caption: item.caption, bytes: buffer.length, kind: item.kind, ...dimensions };
  });
}

function tweetIdFromUrl(url) {
  return url.match(/status\/(\d+)/)?.[1] || '';
}

function parseTweetEmbed(html) {
  const paragraph = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '';
  const text = decodeHtml(paragraph
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<a[^>]*>([\s\S]*?)<\/a>/gi, '$1')
    .replace(/<[^>]+>/g, ''))
    .replace(/\s+pic\.twitter\.com\/\S+\s*$/i, '')
    .trim();
  const date = decodeHtml(html.match(/status\/\d+[^>]*>([^<]+)<\/a>\s*<\/blockquote>/i)?.[1] || '');
  return { text, date };
}

async function importTweets() {
  const tweetBlocks = Object.values(blocks)
    .map((record) => record?.value?.value)
    .filter((block) => block?.type === 'tweet');
  return mapLimit(tweetBlocks, 4, async (block) => {
    const url = richPlain(block.properties?.source);
    const id = tweetIdFromUrl(url);
    const oembedUrl = `https://publish.x.com/oembed?url=${encodeURIComponent(url)}&omit_script=true&dnt=true`;
    const oembedResponse = await fetch(oembedUrl);
    if (!oembedResponse.ok) throw new Error(`Tweet ${id} oEmbed: HTTP ${oembedResponse.status}`);
    const oembed = await oembedResponse.json();
    const parsed = parseTweetEmbed(oembed.html || '');
    let media = '';
    let dimensions = {};
    if (TWEET_MEDIA[id]) {
      const response = await fetch(TWEET_MEDIA[id]);
      if (!response.ok) throw new Error(`Tweet ${id} media: HTTP ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      const extension = extensionFor(TWEET_MEDIA[id], response.headers.get('content-type') || '');
      media = `tweet-${id}${extension}`;
      await writeIfChanged(path.join(ASSET_DIR, media), buffer);
      dimensions = imageDimensions(buffer, extension);
    }
    const tweet = { id, url, text: cleanText(parsed.text), date: parsed.date, media, ...dimensions };
    tweetByUrl.set(url, tweet);
    return tweet;
  });
}

function tableObjects(id) {
  const table = getBlock(id);
  if (!table || table.type !== 'table') return [];
  const order = table.format?.table_block_column_order || [];
  const rows = (table.content || []).map(getBlock).filter(Boolean);
  if (!rows.length) return [];
  const headers = order.map((column) => richPlain(rows[0].properties?.[column]));
  return rows.slice(1).map((row) => Object.fromEntries(order.map((column, index) => [headers[index], richPlain(row.properties?.[column])])));
}

function parseDuration(value) {
  const hours = Number(String(value).match(/([\d.]+)\s*hr/i)?.[1] || 0);
  const minutes = Number(String(value).match(/([\d.]+)\s*min/i)?.[1] || 0);
  return Number((hours + minutes / 60).toFixed(4));
}

function parseCurrency(value) {
  return Number(String(value).replace(/[^\d.-]/g, '')) || 0;
}

function parseInteger(value) {
  return Number.parseInt(String(value).replace(/[^\d-]/g, ''), 10) || 0;
}

function buildData(tweets) {
  const monthlyRows = tableObjects(TABLE_IDS.monthly).filter((row) => !/^total$/i.test(row['Time Span'] || ''));
  const effortRows = tableObjects(TABLE_IDS.effort).filter((row) => !/^total$/i.test(row.Month || ''));
  const weeklyRows = tableObjects(TABLE_IDS.weekly).filter((row) => /^Week ([1-9]|[1-4]\d|5[0-2])$/.test(row.Week || ''));
  const cadence = (id) => tableObjects(id).map((row) => ({
    report: row['Bugs Reported'],
    label: row.Time,
    hours: Number(row['Time (Decimal)']) || parseDuration(row.Time),
  }));
  return {
    source: {
      url: SOURCE_URL,
      pageId: PAGE_ID,
      lastEdited: new Date(getBlock(PAGE_ID).last_edited_time).toISOString(),
      blocks: Object.values(blocks).filter((record) => record?.value?.value).length,
      images: Object.values(blocks).filter((record) => record?.value?.value?.type === 'image').length,
      tables: Object.values(blocks).filter((record) => record?.value?.value?.type === 'table').length,
      tweets: tweets.length,
    },
    monthly: monthlyRows.map((row) => {
      const [worked, available] = String(row['Days Worked'] || '').split('/').map(parseInteger);
      return {
        month: row['Time Span'],
        hours: parseDuration(row['Time Spent']),
        days: worked || 0,
        daysAvailable: available || 0,
        reports: parseInteger(row['Bugs Reported']),
        info: parseInteger(row.Info),
        duplicate: parseInteger(row.Dupe),
        noResponse: parseInteger(row['No Response']),
        selfClosed: parseInteger(row['Self closed or NA']),
        valid: parseInteger(row.Valid),
        paidReports: parseInteger(row.Paid),
        pendingReports: parseInteger(row['Pending bounty']),
        bounty: parseCurrency(row['Bounties (USD)']),
      };
    }),
    effort: effortRows.map((row) => ({
      month: row.Month,
      automation: parseDuration(row.Automation),
      recon: parseDuration(row.Recon),
      testing: parseDuration(row.Testing),
      reporting: parseDuration(row.Reporting),
      other: parseDuration(row.Other),
      cyberStudy: parseDuration(row['CyberStudy (Total)']),
      bugBounty: parseDuration(row['Bug Bounty (Total)']),
    })),
    weekly: weeklyRows.map((row) => ({
      week: row.Week,
      date: row.Date,
      hours: Number(row['Time (Decimal)']) || parseDuration(`${row.hr} hr ${row.min} min`),
    })),
    cadence: {
      privateProgram: cadence(TABLE_IDS.cadencePrivate),
      quora: cadence(TABLE_IDS.cadenceQuora),
    },
    mistakes: tableObjects(TABLE_IDS.mistakes).map((row) => ({
      number: parseInteger(row['Sr. no']),
      mistake: cleanText(row['Mistakes that happened']),
      correction: cleanText(row['Correction Made']),
    })),
    phases: Object.values(blocks)
      .map((record) => record?.value?.value)
      .filter((block) => block?.type === 'numbered_list')
      .map((block) => blockTitle(block)),
    tweets,
  };
}

function overviewMarkup() {
  return `
    <section class="viz-card reveal" aria-labelledby="overview-title">
      <div class="viz-head">
        <div><span class="viz-kicker mono">interactive audit</span><h3 id="overview-title">Twelve months, four ways to read them.</h3></div>
        <div class="metric-switch mono" id="metricSwitch" aria-label="Chart metric">
          <button type="button" data-metric="hours" aria-pressed="true">hours</button>
          <button type="button" data-metric="reports" aria-pressed="false">reports</button>
          <button type="button" data-metric="valid" aria-pressed="false">valid</button>
          <button type="button" data-metric="bounty" aria-pressed="false">paid $</button>
        </div>
      </div>
      <div class="chart-shell"><svg id="overviewChart" class="chart" viewBox="0 0 900 330" role="img" aria-labelledby="overview-title overview-desc"></svg><div class="chart-tooltip mono" id="overviewTooltip" hidden></div></div>
      <p class="viz-note" id="overview-desc">Switch metric to compare monthly effort, reports, valid findings, and paid bounty. Values come from original monthly audit.</p>
    </section>`;
}

function daysMarkup() {
  return `
    <section class="viz-card compact reveal" aria-labelledby="days-title">
      <div class="viz-head"><div><span class="viz-kicker mono">attendance log</span><h3 id="days-title">Showing up was uneven. That is part of record.</h3></div><strong class="viz-total serif">185 days</strong></div>
      <div class="month-bars" id="daysChart" role="img" aria-label="Days worked each month from July 2023 through June 2024"></div>
    </section>`;
}

function effortMarkup() {
  return `
    <section class="viz-card reveal" aria-labelledby="effort-title">
      <div class="viz-head"><div><span class="viz-kicker mono">time allocation</span><h3 id="effort-title">Recon fell. Manual testing took over.</h3></div><div class="legend mono" id="effortLegend"></div></div>
      <div class="chart-shell"><svg id="effortChart" class="chart" viewBox="0 0 900 360" role="img" aria-labelledby="effort-title effort-desc"></svg><div class="chart-tooltip mono" id="effortTooltip" hidden></div></div>
      <p class="viz-note" id="effort-desc">Stacked bars show bug-bounty work categories. Dotted line shows separate cyber-study time.</p>
    </section>`;
}

function cadenceMarkup() {
  return `
    <section class="viz-card reveal" aria-labelledby="cadence-title">
      <div class="viz-head"><div><span class="viz-kicker mono">report cadence</span><h3 id="cadence-title">Time between consecutive reports.</h3></div></div>
      <div class="cadence-grid">
        <div class="mini-chart"><div class="mini-head mono"><span>private program</span><strong id="privateAverage">—</strong></div><svg id="privateCadence" viewBox="0 0 420 220" role="img" aria-label="Hours between reports on private program"></svg></div>
        <div class="mini-chart"><div class="mini-head mono"><span>quora</span><strong id="quoraAverage">—</strong></div><svg id="quoraCadence" viewBox="0 0 420 220" role="img" aria-label="Hours between reports on Quora"></svg></div>
      </div>
    </section>`;
}

function weeklyMarkup() {
  return `
    <section class="viz-card reveal" aria-labelledby="weekly-title">
      <div class="viz-head"><div><span class="viz-kicker mono">52-week signal</span><h3 id="weekly-title">Momentum was never a straight line.</h3></div><div class="weekly-readout mono" id="weeklyReadout">hover or focus a point</div></div>
      <div class="chart-shell"><svg id="weeklyChart" class="chart" viewBox="0 0 900 300" role="img" aria-labelledby="weekly-title weekly-desc"></svg></div>
      <p class="viz-note" id="weekly-desc">Weekly hours expose sprints, stalls, recovery, and long valleys hidden by yearly totals.</p>
    </section>`;
}

function emotionMarkup(data) {
  const buttons = data.phases.map((phase, index) => {
    const [name, ...rest] = phase.split(':');
    return `<button type="button" data-phase="${index}" aria-pressed="${index === 0}"><span>${String(index + 1).padStart(2, '0')}</span>${escapeHtml(name.trim())}</button><template data-phase-copy="${index}">${escapeHtml(rest.join(':').trim() || phase)}</template>`;
  }).join('');
  return `
    <section class="emotion-console reveal" aria-labelledby="emotion-title">
      <div class="emotion-steps" id="emotionSteps">${buttons}</div>
      <div class="emotion-copy"><span class="mono">cycle state</span><p id="emotionPanel">${escapeHtml(data.phases[0]?.split(':').slice(1).join(':').trim() || '')}</p></div>
    </section>`;
}

function mistakesMarkup(data) {
  return `
    <div class="mistake-grid reveal" id="mistakesCards">
      ${data.mistakes.map((item) => `<article class="mistake-card"><div class="mistake-index mono">${String(item.number).padStart(2, '0')}</div><div><span class="card-label bad mono">wrong turn</span><p>${escapeHtml(item.mistake)}</p></div><div class="correction"><span class="card-label good mono">course correction</span><p>${escapeHtml(item.correction)}</p></div></article>`).join('')}
    </div>`;
}

function lessonsToolsMarkup() {
  return `
    <div class="lesson-tools reveal">
      <label class="lesson-search"><span class="mono">search notes</span><input id="lessonSearch" type="search" placeholder="momentum, rest, targets…" autocomplete="off" /></label>
      <span class="lesson-count mono" id="lessonCount">— notes</span>
    </div>`;
}

function renderHeading(block, data) {
  const text = blockTitle(block);
  const id = preferredHeadingId(text);
  usedHeadingIds.add(id);
  if (id === 'source-toc') return '';
  const level = block.type === 'sub_header' ? 2 : 2;
  let extra = '';
  if (id === 'year-review') extra = overviewMarkup();
  if (id === 'days-worked') extra = daysMarkup();
  if (id === 'work-mix') extra = effortMarkup();
  if (id === 'report-cadence') extra = cadenceMarkup();
  if (id === 'weekly-effort') extra = weeklyMarkup();
  if (id === 'emotional-cycle') extra = emotionMarkup(data);
  if (id === 'mistakes') extra = mistakesMarkup(data);
  if (id === 'lessons') extra = lessonsToolsMarkup();
  return `<h${level} class="source-heading reveal" id="${id}" data-source-block="${block.id}">${renderRich(block.properties?.title)}</h${level}>${extra}`;
}

function renderTable(block) {
  const order = block.format?.table_block_column_order || [];
  const rows = (block.content || []).map(getBlock).filter(Boolean);
  if (!rows.length) return '';
  const hasHeader = block.format?.table_block_column_header !== false;
  const body = rows.map((row, rowIndex) => {
    const tag = hasHeader && rowIndex === 0 ? 'th' : 'td';
    return `<tr>${order.map((column) => `<${tag}>${renderRich(row.properties?.[column]) || '—'}</${tag}>`).join('')}</tr>`;
  }).join('');
  const dataRows = Math.max(0, rows.length - (hasHeader ? 1 : 0));
  return `<details class="raw-table reveal" data-source-table="${block.id}"><summary><span>raw source table</span><small class="mono">${dataRows} rows × ${order.length} columns</small></summary><div class="table-scroll"><table>${body}</table></div></details>`;
}

function renderImage(block) {
  const filename = assetByBlock.get(block.id);
  if (!filename) return '';
  const dimensions = dimensionAttributes(assetInfoByBlock.get(block.id));
  const caption = richPlain(block.properties?.caption);
  const alt = caption || 'Original article source visual';
  return `<figure class="source-figure reveal" data-source-image="${block.id}"><button class="media-open" type="button" data-full="../../assets/blog/year-in-bug-bounties/${escapeAttr(filename)}" data-caption="${escapeAttr(caption || alt)}" aria-label="Open image: ${escapeAttr(alt)}"><img src="../../assets/blog/year-in-bug-bounties/${escapeAttr(filename)}" alt="${escapeAttr(alt)}"${dimensions} loading="lazy" decoding="async" /></button>${caption ? `<figcaption class="mono">${escapeHtml(caption)}</figcaption>` : ''}</figure>`;
}

function autoLinkTweetText(text) {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/(https?:\/\/[^\s<]+)/g, '<span class="tweet-url">$1</span>')
    .replace(/(^|\s)(#[A-Za-z0-9_]+)/g, '$1<span class="hashtag">$2</span>')
    .replaceAll('\n', '<br />');
}

function renderTweet(block) {
  const url = richPlain(block.properties?.source);
  const tweet = tweetByUrl.get(url);
  if (!tweet) return `<a class="tweet-card" data-source-tweet="${block.id}" href="${escapeAttr(url)}" target="_blank" rel="noopener">View post on X ↗</a>`;
  return `<article class="tweet-card reveal" data-source-tweet="${block.id}">
    <div class="tweet-top"><div class="tweet-avatar">SC</div><div><strong>Shreyas Chavhan</strong><span>@shreyas_chavhan</span></div><span class="x-mark">𝕏</span></div>
    <p>${autoLinkTweetText(tweet.text)}</p>
    ${tweet.media ? `<button class="media-open tweet-media" type="button" data-full="../../assets/blog/year-in-bug-bounties/${escapeAttr(tweet.media)}" data-caption="Media from original post"><img src="../../assets/blog/year-in-bug-bounties/${escapeAttr(tweet.media)}" alt="Media attached to original post"${dimensionAttributes(tweet)} loading="lazy" decoding="async" /></button>` : ''}
    <div class="tweet-foot mono"><time>${escapeHtml(tweet.date)}</time><a href="${escapeAttr(tweet.url)}" target="_blank" rel="noopener">view on X ↗</a></div>
  </article>`;
}

function renderListItem(block, data, ordered = false) {
  const children = renderChildren(block.content || [], data, { nested: true });
  const tag = ordered ? 'li' : 'li';
  return `<${tag} data-source-block="${block.id}">${renderRich(block.properties?.title)}${children}</${tag}>`;
}

function containsOnlyMedia(ids) {
  const types = ids.flatMap((id) => {
    const block = getBlock(id);
    if (!block) return [];
    if (block.type === 'column') return (block.content || []).map((child) => getBlock(child)?.type).filter(Boolean);
    return [block.type];
  });
  return types.length > 0 && types.every((type) => type === 'image');
}

function renderChildren(ids, data, context = {}) {
  let html = '';
  for (let index = 0; index < ids.length; index += 1) {
    const block = getBlock(ids[index]);
    if (!block) continue;
    if (lessonBlockIds.has(block.id)) {
      const lessonIds = [];
      while (index < ids.length && lessonBlockIds.has(ids[index])) lessonIds.push(ids[index++]);
      index -= 1;
      html += `<ol class="lesson-grid">${lessonIds.map((id) => {
        const lesson = getBlock(id);
        return `<li class="lesson-card reveal" data-lesson data-source-block="${lesson.id}"><span>${renderRich(lesson.properties?.title)}</span></li>`;
      }).join('')}</ol>`;
      continue;
    }
    if (block.type === 'bulleted_list' || block.type === 'numbered_list') {
      const type = block.type;
      const grouped = [];
      while (index < ids.length && getBlock(ids[index])?.type === type && !lessonBlockIds.has(ids[index])) grouped.push(ids[index++]);
      index -= 1;
      const tag = type === 'numbered_list' ? 'ol' : 'ul';
      html += `<${tag} class="source-list ${type === 'numbered_list' ? 'numbered' : ''}">${grouped.map((id) => renderListItem(getBlock(id), data, type === 'numbered_list')).join('')}</${tag}>`;
      continue;
    }
    html += renderBlock(block, data, context);
  }
  return html;
}

function renderBlock(block, data, context = {}) {
  const title = renderRich(block.properties?.title);
  if (block.type === 'text') {
    if (!title && !block.content?.length) return '';
    return `<div class="source-text${title ? '' : ' child-only'}" data-source-block="${block.id}">${title ? `<p>${title}</p>` : ''}${renderChildren(block.content || [], data, { nested: true })}</div>`;
  }
  if (block.type === 'sub_header' || block.type === 'sub_sub_header' || block.type === 'header') return renderHeading(block, data);
  if (block.type === 'divider') return '<hr class="source-divider" />';
  if (block.type === 'quote') return `<blockquote class="source-quote" data-source-block="${block.id}">${title}${renderChildren(block.content || [], data, { nested: true })}</blockquote>`;
  if (block.type === 'image') return renderImage(block);
  if (block.type === 'table') return renderTable(block);
  if (block.type === 'tweet') return renderTweet(block);
  if (block.type === 'table_of_contents') return '';
  if (block.type === 'collection_view') return '';
  if (block.type === 'column') return `<div class="source-column" style="--column-ratio:${Number(block.format?.column_ratio) || 1}">${renderChildren(block.content || [], data, { nested: true })}</div>`;
  if (block.type === 'column_list') {
    const content = `<div class="source-columns">${renderChildren(block.content || [], data, { nested: true })}</div>`;
    if (containsOnlyMedia(block.content || [])) return `<details class="source-gallery reveal"><summary><span>original source visuals</span><small class="mono">open gallery ↓</small></summary>${content}</details>`;
    return content;
  }
  if (block.type === 'transclusion_reference') {
    const target = getBlock(block.format?.transclusion_reference_pointer?.id);
    return target ? renderChildren(target.content || [], data, { nested: false }) : '';
  }
  if (block.type === 'transclusion_container') return renderChildren(block.content || [], data, { nested: false });
  return block.content?.length ? renderChildren(block.content, data, context) : '';
}

function markLessonBlocks(root) {
  const ids = root.content || [];
  const lessonIndex = ids.findIndex((id) => preferredHeadingId(blockTitle(getBlock(id))) === 'lessons');
  const tweetsIndex = ids.findIndex((id) => preferredHeadingId(blockTitle(getBlock(id))) === 'top-tweets');
  if (lessonIndex < 0 || tweetsIndex < 0) return;
  lessonBlockIds = new Set(ids.slice(lessonIndex + 1, tweetsIndex).filter((id) => getBlock(id)?.type === 'bulleted_list'));
}

function creditsMarkup() {
  const cover = assetByBlock.get('page-cover');
  if (!cover) return '';
  const dimensions = dimensionAttributes(assetInfoByBlock.get('page-cover'));
  return `<section class="source-cover-credit reveal" aria-labelledby="source-cover-title"><div><span class="viz-kicker mono">original notion cover</span><h2 id="source-cover-title">Preserved, not promoted.</h2><p>Data dashboard replaces original hero. Credited artwork remains here as part of source archive.</p><a href="https://4kwallpapers.com/anime/kyojuro-rengoku-5k-13969.html" target="_blank" rel="noopener">Kyojuro Rengoku wallpaper credit ↗</a></div><button class="media-open" type="button" data-full="../../assets/blog/year-in-bug-bounties/${escapeAttr(cover)}" data-caption="Original Notion cover — Kyojuro Rengoku wallpaper"><img src="../../assets/blog/year-in-bug-bounties/${escapeAttr(cover)}" alt="Original credited Kyojuro Rengoku article cover"${dimensions} loading="lazy" decoding="async" /></button></section>`;
}

async function injectContent(sourceHtml) {
  const current = await readFile(ARTICLE_PATH, 'utf8');
  const start = '<!--SOURCE-CONTENT-BEGIN-->';
  const end = '<!--SOURCE-CONTENT-END-->';
  if (!current.includes(start) || !current.includes(end)) throw new Error('Article content markers are missing');
  const updated = current.replace(new RegExp(`${start}[\\s\\S]*?${end}`), `${start}\n${sourceHtml}\n      ${end}`);
  await writeIfChanged(ARTICLE_PATH, updated);
}

async function main() {
  await mkdir(ARTICLE_DIR, { recursive: true });
  await mkdir(ASSET_DIR, { recursive: true });
  const chunks = await loadPage();
  const root = getBlock(PAGE_ID);
  if (!root?.content?.length) throw new Error('Notion root page has no content');
  const [assets, tweets] = await Promise.all([importSourceImages(), importTweets()]);
  const data = buildData(tweets);
  markLessonBlocks(root);
  usedHeadingIds.clear();
  const sourceHtml = `${renderChildren(root.content, data, { root: true })}${creditsMarkup()}`;
  const dataJs = `/* Generated from public Notion source. Do not edit by hand. */\nwindow.BLOG_DATA = ${JSON.stringify(data, null, 2)};\n`;
  await writeIfChanged(DATA_PATH, dataJs);
  await injectContent(sourceHtml);
  const manifest = {
    source: SOURCE_URL,
    pageId: PAGE_ID,
    lastEdited: data.source.lastEdited,
    chunks,
    counts: data.source,
    assets,
    tweets,
  };
  await writeIfChanged(path.join(ASSET_DIR, 'source-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  process.stdout.write(`Imported ${data.source.blocks} blocks, ${data.source.images} images, ${data.source.tables} tables, ${data.source.tweets} tweets, and ${lessonBlockIds.size} lessons.\n`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
