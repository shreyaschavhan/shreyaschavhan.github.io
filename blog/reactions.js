/* Views and likes. The API lives in /worker. If it is unreachable, nothing is shown. */
(() => {
  const API = 'https://blog-reactions.h1-3989880-research.workers.dev';
  const box = document.querySelector('.like');
  const views = document.querySelector('.views');
  if (!box || !views) return;
  const slug = box.dataset.post;
  const button = box.querySelector('button');
  const [label, count] = button.querySelectorAll('span');
  const note = box.querySelector('small');

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode: lasts for this page only */ } },
  };
  const visitor = store.get('visitor') ?? crypto.randomUUID();
  let liked = store.get(`liked:${slug}`) === '1';
  let likes = 0;
  let imported = 0;

  const call = async (path = '', method = 'GET', body) => {
    const r = await fetch(`${API}/${slug}${path}`, { method, body });
    if (!r.ok) throw new Error(`reactions: ${r.status}`);
    return r.json();
  };
  const show = () => {
    button.setAttribute('aria-pressed', liked);
    label.textContent = liked ? 'Liked' : 'Like this post';
    count.textContent = likes.toLocaleString('en');
    note.textContent = imported ? 'Includes likes from X' : '';
  };
  const take = (d) => { likes = d.likes; imported = d.imported; show(); };

  /* One view per browser per day. Previews on other hosts only read. */
  const today = new Date().toISOString().slice(0, 10);
  const fresh = location.origin === 'https://shreyaschavhan.github.io' && store.get(`viewed:${slug}`) !== today;
  (fresh ? call('/view', 'POST') : call()).then((d) => {
    if (fresh) store.set(`viewed:${slug}`, today);
    views.textContent = `${d.views.toLocaleString('en')} ${d.views === 1 ? 'view' : 'views'}`;
    views.hidden = false;
    take(d);
    box.hidden = false;
  }).catch(() => {});

  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    button.setAttribute('aria-disabled', 'true');
    const before = likes;
    liked = !liked; likes += liked ? 1 : -1; show();
    try {
      const d = await call('/like', liked ? 'PUT' : 'DELETE', visitor);
      store.set('visitor', visitor);
      store.set(`liked:${slug}`, liked ? '1' : '0');
      take(d);
    } catch {
      liked = !liked; likes = before; show();
      note.textContent = 'Couldn’t save that. Try again in a minute.';
    }
    button.removeAttribute('aria-disabled');
  });
})();
