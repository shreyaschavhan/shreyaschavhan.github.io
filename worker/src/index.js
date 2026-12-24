// Views and likes for blog posts. No IPs or personal data are stored.
//   GET    /<slug>        { views, imported, likes }; likes includes imported
//   POST   /<slug>/view   count a view
//   PUT    /<slug>/like   body: visitor UUID; repeat calls count once
//   DELETE /<slug>/like   body: visitor UUID
const ROUTE = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/(view|like))?$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Only posts that exist on the site get a row, so new posts need no setup.
async function known(env, slug) {
  if (await env.DB.prepare('SELECT 1 FROM posts WHERE slug = ?').bind(slug).first()) return true;
  const page = await fetch(`${env.SITE}/blog/${slug}/`, { method: 'HEAD', redirect: 'manual' });
  if (page.status !== 200) return false;
  await env.DB.prepare('INSERT OR IGNORE INTO posts (slug) VALUES (?)').bind(slug).run();
  return true;
}

async function handle(req, env) {
  const [, slug, action] = ROUTE.exec(new URL(req.url).pathname) ?? [];
  if (!slug || slug.length > 100) return [404, { error: 'not found' }];
  const allowed = { undefined: ['GET'], view: ['POST'], like: ['PUT', 'DELETE'] }[action];
  if (!allowed.includes(req.method)) return [405, { error: 'method not allowed' }];

  const write = req.method !== 'GET';
  if (write && req.headers.get('Origin') !== env.SITE) return [403, { error: 'forbidden' }];
  const { success } = await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') ?? 'local' });
  if (!success) return [429, { error: 'slow down' }];

  let visitor;
  if (action === 'like') {
    if (Number(req.headers.get('Content-Length') ?? 99) > 36) return [400, { error: 'bad visitor' }];
    visitor = await req.text();
    if (!UUID.test(visitor)) return [400, { error: 'bad visitor' }];
  }
  if (!(await known(env, slug))) return [404, { error: 'not found' }];

  const sql = {
    POST: 'UPDATE posts SET views = views + 1 WHERE slug = ?1',
    PUT: 'INSERT OR IGNORE INTO likes (slug, visitor) VALUES (?1, ?2)',
    DELETE: 'DELETE FROM likes WHERE slug = ?1 AND visitor = ?2',
  }[req.method];
  const read = env.DB.prepare('SELECT views, imported, imported + (SELECT COUNT(*) FROM likes WHERE slug = ?1) AS likes FROM posts WHERE slug = ?1').bind(slug);
  const change = write && env.DB.prepare(sql).bind(...(visitor ? [slug, visitor] : [slug]));
  const results = await env.DB.batch(write ? [change, read] : [read]);
  return [200, results.at(-1).results[0]];
}

export default {
  async fetch(req, env) {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Max-Age': '86400' } });
    }
    try {
      const [status, body] = await handle(req, env);
      return Response.json(body, { status, headers });
    } catch (e) {
      console.error(e);
      return Response.json({ error: 'server error' }, { status: 500, headers });
    }
  },
};
