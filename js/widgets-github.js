// GitHub repo: a glance at one repository.
//
// Public facts (counts, titles, the latest release) come from api.github.com with no sign-in.
// "Waiting on you" needs a personal access token, kept under 'github:auth' in this browser only
// and left out of backups, the same way GitLab and Jira keep theirs. The token is never stored
// on the widget itself, because widget data is what a backup takes with it.
//
// Sizes: 4×2 is the smallest. It shows the counts that fit on one row. 4×4 is the same width
// and twice as tall, so the counts can wrap and the lists, the release and "waiting on you" appear.
import * as store from './store.js';

export const AUTH_KEY = 'github:auth';
export const DEFAULT_REPO = 'rahul-codes-insta/better-tab';
const FEW = 3; // newest titles to show once the widget is tall enough

const I = {
  gh: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.17-3.37-1.17-.45-1.16-1.1-1.47-1.1-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.56 9.56 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.74c0 .26.18.58.69.48A10 10 0 0 0 12 2z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4"/></svg>',
};

const memo = new Map(); // widget id -> { at, data, key }
const getAuth = async () => (await store.get(AUTH_KEY))[AUTH_KEY] || null;
const setAuth = (v) => (v ? store.set({ [AUTH_KEY]: v }) : store.remove(AUTH_KEY));

/** A GitHub personal access token (classic ghp_… or fine-grained github_pat_…). */
export function looksLikeToken(s) {
  return /^(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]+$/i.test(String(s ?? '').trim());
}

/**
 * "owner/repo", or a github.com link to that repo, or null.
 * Extra path segments (…/issues/1) are ignored. A token is never accepted as a repo.
 */
export function parseRepo(s) {
  let t = String(s ?? '').trim();
  if (!t || looksLikeToken(t)) return null;
  t = t.replace(/^https?:\/\/github\.com\//i, '');
  t = t.split(/[?#]/)[0].replace(/\/+$/, '');
  const parts = t.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner)) return null;
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(repo) || repo === '.' || repo === '..') return null;
  return { owner, repo };
}

/** https://github.com/… only. Anything else is dropped so a title can't become a link. */
export function safeGitHubUrl(u) {
  try {
    const x = new URL(String(u ?? ''));
    if (x.protocol !== 'https:' || x.hostname !== 'github.com' || x.username || x.password) return '';
    return x.href;
  } catch {
    return '';
  }
}

/**
 * Open-pull-request total from a per_page=1 response.
 * GitHub's last-page link is the count; a single page is just how many came back.
 */
export function countFromLink(link, itemsLength) {
  const last = /[?&]page=(\d+)>;\s*rel="last"/.exec(link || '');
  if (last) return Number(last[1]);
  return itemsLength;
}

/** Whether the default branch has moved on from the latest release tag. */
export function aheadText(branch, tag, ahead, behind) {
  const name = branch || 'main';
  const a = Number(ahead) || 0;
  const b = Number(behind) || 0;
  if (!tag) return '';
  const commits = (n) => `${n} commit${n === 1 ? '' : 's'}`;
  if (!a && !b) return `${name} matches ${tag}`;
  if (a && !b) return `${name} is ${commits(a)} ahead of ${tag}`;
  if (!a && b) return `${name} is ${commits(b)} behind ${tag}`;
  return `${name} is ${a} ahead and ${b} behind ${tag}`;
}

function ago(iso) {
  const t = Date.parse(iso);
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `${Math.max(1, m)}m`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h`;
  const d = Math.round(h / 24);
  return d < 45 ? `${d}d` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
const num = (n) => (n == null || Number.isNaN(Number(n)) ? '–' : Number(n).toLocaleString());

async function gh(path, token) {
  let res;
  try {
    res = await fetch('https://api.github.com' + path, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch {
    const e = new Error('Couldn’t reach GitHub.');
    e.status = 0;
    throw e;
  }
  if (!res.ok) {
    let api = '';
    try { api = (await res.json())?.message || ''; } catch { /* keep our own words */ }
    const rate = res.status === 403 || res.status === 429;
    const e = new Error(
      res.status === 404 ? 'That repository isn’t public, or it doesn’t exist.'
        : res.status === 401 ? 'GitHub didn’t accept that token.'
          : rate && /rate limit/i.test(api) ? 'GitHub is busy right now. Try again in a minute.'
            : 'Couldn’t load that from GitHub.',
    );
    e.status = res.status;
    throw e;
  }
  return { json: res.status === 204 ? null : await res.json(), link: res.headers.get('Link') || '' };
}

async function ghMissing(path, token) {
  try { return await gh(path, token); } catch (e) { if (e.status === 404) return { json: null, link: '' }; throw e; }
}

const repoBase = (spec) => `/repos/${encodeURIComponent(spec.owner)}/${encodeURIComponent(spec.repo)}`;
const repoHome = (spec) => `https://github.com/${spec.owner}/${spec.repo}`;

function asRow(item, spec, kind) {
  const n = Number(item?.number);
  const isPr = kind === 'pr' || !!item?.pull_request;
  const built = Number.isInteger(n) && n > 0 ? `${repoHome(spec)}/${isPr ? 'pull' : 'issues'}/${n}` : '';
  return {
    url: safeGitHubUrl(item?.html_url) || built || repoHome(spec),
    title: String(item?.title || (n ? `#${n}` : 'Untitled')).replace(/\s+/g, ' ').trim() || (n ? `#${n}` : 'Untitled'),
    ref: Number.isInteger(n) && n > 0 ? `#${n}` : '',
    sub: item?.user?.login ? `@${item.user.login}` : '',
    time: ago(item?.created_at),
    markCls: isPr ? 'pr' : 'issue',
    markTitle: isPr ? 'Pull request' : 'Issue',
  };
}

async function countPulls(spec, token) {
  const { json, link } = await gh(`${repoBase(spec)}/pulls?state=open&per_page=1`, token);
  return countFromLink(link, Array.isArray(json) ? json.length : 0);
}

async function searchIssues(q, token, perPage) {
  const { json } = await gh(`/search/issues?q=${encodeURIComponent(q)}&sort=created&order=desc&per_page=${perPage}`, token);
  return { total: json?.total_count || 0, items: json?.items || [] };
}

const WAITING = [
  { label: 'Review requests', badge: 'Review', q: (r) => `${r} is:open is:pr review-requested:@me` },
  { label: 'Mentions', badge: 'Mention', q: (r) => `${r} is:open mentions:@me` },
  { label: 'Checks failing', badge: 'Checks failing', badgeCls: 'st-bad', q: (r) => `${r} is:open is:pr status:failure (author:@me OR review-requested:@me)` },
];

async function loadWaiting(token, spec) {
  const q = `repo:${spec.owner}/${spec.repo}`;
  const found = await Promise.all(WAITING.map(async (g) => {
    try { return { g, items: (await searchIssues(g.q(q), token, 5)).items, error: null }; }
    catch (e) { return { g, items: [], error: e }; }
  }));
  // One search failing still leaves the others. All of them failing is a real error.
  if (found.every((x) => x.error)) throw found.find((x) => x.error.status === 401)?.error || found[0].error;
  const seen = new Set();
  const groups = [];
  for (const { g, items } of found) {
    const rows = [];
    for (const item of items) {
      const row = asRow(item, spec, item.pull_request ? 'pr' : 'issue');
      if (seen.has(row.url)) continue;
      seen.add(row.url);
      row.group = g.label;
      row.badge = g.badge;
      row.badgeCls = g.badgeCls || '';
      rows.push(row);
      if (rows.length >= FEW) break;
    }
    groups.push(...rows);
  }
  return groups;
}

/** Everything the widget can show. `detail` adds titles, the release and (with a token) waiting on you. */
export async function loadRepo(token, spec, { detail = false } = {}) {
  try {
    return await assemble(token, spec, detail);
  } catch (e) {
    // A bad token must not hide a public repository.
    if (token && e.status === 401) {
      const data = await assemble(null, spec, detail);
      data.tokenRefused = true;
      return data;
    }
    throw e;
  }
}

async function assemble(token, spec, detail) {
  const base = repoBase(spec);
  const [infoR, prTotal] = await Promise.all([gh(base, token), countPulls(spec, token)]);
  const info = infoR.json || {};
  const home = safeGitHubUrl(info.html_url) || repoHome(spec);
  const data = {
    owner: spec.owner,
    repo: spec.repo,
    name: String(info.full_name || `${spec.owner}/${spec.repo}`),
    url: home,
    branch: String(info.default_branch || 'main'),
    stars: info.stargazers_count || 0,
    forks: info.forks_count || 0,
    prTotal,
    issueTotal: Math.max(0, (info.open_issues_count || 0) - prTotal),
    prs: [],
    issues: [],
    prTitles: true,
    issueTitles: true,
    release: null,
    releaseError: false,
    waiting: null,
    waitingError: '',
    tokenRefused: false,
  };
  if (!detail) return data;

  const issueQ = `repo:${spec.owner}/${spec.repo} is:issue is:open`;
  const [pulls, issues, release] = await Promise.all([
    gh(`${base}/pulls?state=open&sort=created&direction=desc&per_page=${FEW}`, token).then((r) => r.json).catch(() => null),
    searchIssues(issueQ, token, FEW).catch(() => null),
    ghMissing(`${base}/releases/latest`, token).then((r) => r.json).catch(() => 'error'),
  ]);
  if (Array.isArray(pulls)) data.prs = pulls.slice(0, FEW).map((item) => asRow(item, spec, 'pr'));
  else data.prTitles = false;
  if (issues) {
    data.issueTotal = issues.total;
    data.issues = issues.items.slice(0, FEW).map((item) => asRow(item, spec, 'issue'));
  } else data.issueTitles = false;

  if (release === 'error') data.releaseError = true;
  else if (release?.tag_name) {
    const tag = String(release.tag_name);
    const tagUrl = safeGitHubUrl(release.html_url) || `${home}/releases`;
    let note = '';
    try {
      const cmp = await gh(`${base}/compare/${encodeURIComponent(tag)}...${encodeURIComponent(data.branch)}`, token);
      const c = cmp.json || {};
      if (c.ahead_by != null || c.behind_by != null || c.status === 'identical') note = aheadText(data.branch, tag, c.ahead_by, c.behind_by);
    } catch { /* the tag still shows without the comparison */ }
    data.release = { tag, url: tagUrl, note };
  }

  if (token) {
    try { data.waiting = await loadWaiting(token, spec); }
    catch (e) { data.waitingError = e.status === 401 ? 'refused' : 'fail'; }
  }
  return data;
}

/* ---------------- drawing (titles go through textContent, never innerHTML) ---------------- */

function rowEl(r) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'tw-row';
  a.target = '_blank';
  a.rel = 'noopener';
  a.href = r.url;
  a.title = r.title;
  const mark = document.createElement('i');
  mark.className = 'tw-mark' + (r.markCls ? ' ' + r.markCls : '');
  if (r.markTitle) mark.title = r.markTitle;
  const main = document.createElement('span');
  main.className = 'tw-main';
  const top = document.createElement('span');
  top.className = 'tw-top';
  const b = document.createElement('b');
  b.textContent = r.title;
  top.append(b);
  const meta = document.createElement('span');
  meta.className = 'tw-meta';
  const sub = document.createElement('span');
  sub.className = 'tw-sub';
  sub.textContent = [r.ref, r.sub].filter(Boolean).join(' · ');
  meta.append(sub);
  if (r.badge) {
    const badge = document.createElement('span');
    badge.className = 'tw-badge' + (r.badgeCls ? ' ' + r.badgeCls : '');
    badge.textContent = r.badge;
    meta.append(badge);
  }
  main.append(top, meta);
  const side = document.createElement('span');
  side.className = 'tw-side';
  if (r.time) {
    const time = document.createElement('time');
    time.textContent = r.time;
    side.append(time);
  }
  a.append(mark, main, side);
  li.append(a);
  return li;
}

function heading(text, count) {
  const h = document.createElement('div');
  h.className = 'gr-h';
  const b = document.createElement('b');
  b.textContent = text;
  h.append(b);
  if (count != null && count !== '') {
    const s = document.createElement('span');
    s.textContent = String(count);
    h.append(s);
  }
  return h;
}

function emptyLine(text) {
  const p = document.createElement('p');
  p.className = 'gr-empty';
  p.textContent = text;
  return p;
}

function sectionList(title, count, rows, none) {
  const sec = document.createElement('section');
  sec.className = 'gr-sec';
  sec.append(heading(title, num(count)));
  if (!rows) sec.append(emptyLine('Couldn’t load the titles.'));
  else if (!rows.length) sec.append(emptyLine(none));
  else {
    const ul = document.createElement('ul');
    ul.className = 'gr-list';
    for (const r of rows) ul.append(rowEl(r));
    sec.append(ul);
  }
  return sec;
}

function sectionWaiting(data, onConnect, onRetry) {
  const sec = document.createElement('section');
  sec.className = 'gr-sec';
  const n = Array.isArray(data.waiting) ? data.waiting.length : '';
  sec.append(heading('Waiting on you', n));
  if (data.tokenRefused || data.waitingError === 'refused') {
    sec.append(emptyLine('The token was refused. It may have expired.'));
    sec.append(actionButton('Reconnect', onConnect));
    return sec;
  }
  if (data.waitingError) {
    sec.append(emptyLine('Couldn’t load what’s waiting on you.'));
    sec.append(actionButton('Try again', onRetry));
    return sec;
  }
  if (!data.waiting) {
    sec.append(emptyLine('Sign in to see review requests, mentions and failing checks.'));
    sec.append(actionButton('Sign in', onConnect));
    return sec;
  }
  if (!data.waiting.length) {
    sec.append(emptyLine('Nothing waiting on you.'));
    return sec;
  }
  const ul = document.createElement('ul');
  ul.className = 'gr-list';
  let last = '';
  for (const r of data.waiting) {
    if (r.group !== last) {
      const h = document.createElement('li');
      h.className = 'tw-group';
      h.textContent = r.group;
      ul.append(h);
      last = r.group;
    }
    ul.append(rowEl(r));
  }
  sec.append(ul);
  return sec;
}

function actionButton(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'gr-signin';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function sectionRelease(data) {
  const sec = document.createElement('section');
  sec.className = 'gr-sec';
  sec.append(heading('Release'));
  if (data.releaseError) {
    sec.append(emptyLine('Couldn’t check the latest release.'));
    return sec;
  }
  if (!data.release) {
    sec.append(emptyLine('No releases yet.'));
    return sec;
  }
  const line = document.createElement('p');
  line.className = 'gr-rel-line';
  const a = document.createElement('a');
  a.className = 'gr-tag';
  a.target = '_blank';
  a.rel = 'noopener';
  a.href = data.release.url;
  a.textContent = data.release.tag;
  line.append(a);
  if (data.release.note) {
    const s = document.createElement('span');
    s.className = 'gr-ahead';
    s.textContent = data.release.note;
    line.append(s);
  }
  sec.append(line);
  return sec;
}

const STATS = [
  { key: 'prTotal', label: 'Pull requests', path: '/pulls' },
  { key: 'issueTotal', label: 'Issues', path: '/issues' },
  { key: 'stars', label: 'Stars', path: '/stargazers' },
  { key: 'forks', label: 'Forks', path: '/forks' },
];

export const githubRepoWidget = {
  ghrepo: {
    name: 'GitHub repo',
    description: 'Issues, pull requests, the latest release and stars for one repository.',
    icon: I.gh,
    hideName: true,
    theme: {}, // its own look ("Default"): white, like the contribution graph
    size: '4x2',
    sizes: ['4x2', '4x4'], // 4×2 is the smallest; 4×4 is as wide and twice as tall
    create: () => ({ repo: DEFAULT_REPO }),
    mount(body, w, api) {
      const d = w.data;
      if (!d.repo) d.repo = DEFAULT_REPO;
      body.innerHTML = `
        <div class="tw gr">
          <div class="tw-head">
            <span class="tw-icon">${I.gh}</span>
            <a class="tw-title gr-repo" target="_blank" rel="noopener"></a>
            <span class="tw-count"></span>
            <button type="button" class="tw-btn tw-refresh" aria-label="Refresh" title="Refresh">${I.refresh}</button>
          </div>
          <div class="gr-counts"></div>
          <div class="gr-more"></div>
          <div class="tw-msg" hidden></div>
        </div>`;
      const $ = (s) => body.querySelector(s);
      const title = $('.gr-repo');
      const small = () => !!body.closest('.widget')?.classList.contains('size-4x2');

      function fitCounts() {
        const row = $('.gr-counts');
        const items = [...row.children];
        for (const el of items) { el.hidden = false; el.style.flex = ''; }
        if (!small() || !row.clientWidth) return;
        // Measure at each count's own width, then drop from the end until the row fits.
        // The ones that stay don't shrink, so a label is never cut down to "Pull…".
        for (const el of items) el.style.flex = '0 0 auto';
        for (let i = items.length - 1; i > 0; i--) {
          if (row.scrollWidth <= row.clientWidth + 1) break;
          items[i].hidden = true;
        }
        for (const el of items) if (!el.hidden) el.style.flex = '1 0 auto';
      }

      function paintCounts(data) {
        const row = $('.gr-counts');
        row.replaceChildren();
        const home = data?.url || '';
        for (const s of STATS) {
          const a = document.createElement('a');
          a.className = 'gr-count';
          a.target = '_blank';
          a.rel = 'noopener';
          a.href = home ? home.replace(/\/$/, '') + s.path : 'https://github.com/';
          const b = document.createElement('b');
          b.textContent = data ? num(data[s.key]) : '–';
          const span = document.createElement('span');
          span.textContent = s.label;
          a.append(b, span);
          row.append(a);
        }
        fitCounts();
      }

      function showError(text, action, onAction) {
        $('.gr-counts').hidden = true;
        $('.gr-more').hidden = true;
        const m = $('.tw-msg');
        m.hidden = false;
        m.replaceChildren();
        const p = document.createElement('p');
        p.textContent = String(text || 'Couldn’t load right now.').slice(0, 180);
        m.append(p);
        if (action) m.append(actionButton(action, onAction));
      }

      function paint(data) {
        $('.tw-msg').hidden = true;
        $('.gr-counts').hidden = false;
        $('.gr-more').hidden = false;
        title.textContent = data.name;
        title.href = data.url;
        paintCounts(data);
        const more = $('.gr-more');
        more.replaceChildren();
        if (small()) return;
        const retry = () => go(true);
        more.append(
          sectionList('Pull requests', data.prTotal, data.prTitles ? data.prs : null, 'No open pull requests.'),
          sectionList('Issues', data.issueTotal, data.issueTitles ? data.issues : null, 'No open issues.'),
          sectionWaiting(data, () => api.connect?.(), retry),
          sectionRelease(data),
        );
      }

      let gen = 0;
      async function go(force = false) {
        const n = ++gen;
        const spec = parseRepo(d.repo);
        title.textContent = spec ? `${spec.owner}/${spec.repo}` : (d.repo || DEFAULT_REPO);
        title.href = spec ? repoHome(spec) : 'https://github.com/';
        if (!spec) {
          showError('Use owner/repo, like rahul-codes-insta/better-tab.', 'Settings', () => api.connect?.());
          return;
        }
        const auth = await getAuth();
        if (n !== gen || (!body.isConnected && gen > 1)) return;
        const detail = !small();
        const key = JSON.stringify({ repo: `${spec.owner}/${spec.repo}`, detail, authed: !!auth?.token });
        const hit = memo.get(w.id);
        if (hit && hit.key === key) {
          paint(hit.data);
          if (!force && Date.now() - hit.at < 60000) return;
        } else if (!hit) paintCounts(null);
        $('.tw-refresh').classList.add('spin');
        try {
          const data = await loadRepo(auth?.token, spec, { detail });
          if (n !== gen || !body.isConnected) return;
          memo.set(w.id, { at: Date.now(), data, key });
          paint(data);
        } catch (e) {
          if (n !== gen || !body.isConnected) return;
          if (hit && hit.key === key) return;
          const refused = e.status === 404;
          showError(
            e.message || 'Couldn’t load right now.',
            refused ? 'Settings' : 'Try again',
            refused ? () => api.connect?.() : () => go(true),
          );
        } finally {
          if (n === gen) $('.tw-refresh').classList.remove('spin');
        }
      }

      $('.tw-refresh').addEventListener('click', () => go(true));
      new ResizeObserver(() => fitCounts()).observe($('.gr-counts'));
      const every = Math.max(5, d.every || 15) * 60000;
      const timer = setInterval(() => { if (!body.isConnected) { clearInterval(timer); return; } go(true); }, every);
      const force = !!w._force; delete w._force;
      go(force);
    },
    connect: {
      title: 'GitHub repo',
      render(box, w, { done, close }) {
        const d = w.data;
        getAuth().then((auth) => {
          box.innerHTML = `
            <ol class="wcn-steps">
              <li>The repository, as <b>owner/repo</b>. It starts as rahul-codes-insta/better-tab.</li>
              <li>Optional: a <a href="https://github.com/settings/tokens" target="_blank" rel="noopener">personal access token</a> with access to the repository. It shows review requests, mentions and failing checks. Public counts don’t need one.</li>
            </ol>
            <input class="w-input wcn-input gr-repo-input" type="text" placeholder="owner/repo" aria-label="Repository" spellcheck="false" autocapitalize="off" autocomplete="off">
            <input class="w-input wcn-input gr-token" type="password" placeholder="Personal access token (optional)" aria-label="Personal access token" autocomplete="off" style="margin-top:8px">
            <p class="wcn-hint"></p>
            <div class="wcn-actions">
              ${auth ? '<button type="button" class="btn danger-ghost wcn-off">Disconnect</button>' : ''}
              <span></span>
              <button type="button" class="btn ghost wcn-cancel">Cancel</button>
              <button type="button" class="btn primary wcn-go">Save</button>
            </div>`;
          const repo = box.querySelector('.gr-repo-input');
          const token = box.querySelector('.gr-token');
          const hint = box.querySelector('.wcn-hint');
          const go = box.querySelector('.wcn-go');
          repo.value = d.repo || DEFAULT_REPO;
          repo.maxLength = 160;
          const quiet = () => {
            hint.classList.remove('err');
            hint.textContent = auth
              ? `Signed in as @${auth.user?.login || 'you'}. The token stays in this browser and isn’t included in backups.`
              : 'The token stays in this browser and isn’t included in backups.';
          };
          quiet();
          setTimeout(() => repo.focus(), 50);
          const fail = (m) => { hint.textContent = m; hint.classList.add('err'); };
          const submit = async () => {
            const raw = repo.value.trim();
            if (looksLikeToken(raw)) return fail('That looks like a token. Paste it in the token field.');
            const spec = parseRepo(raw);
            if (!spec) return fail('Use owner/repo, like rahul-codes-insta/better-tab.');
            const typed = token.value.trim();
            go.disabled = true;
            go.textContent = typed ? 'Checking…' : 'Save';
            try {
              if (typed) {
                const { json: user } = await gh('/user', typed);
                const login = String(user?.login || '');
                if (!login) throw Object.assign(new Error('GitHub didn’t accept that token.'), { status: 401 });
                await setAuth({ token: typed, user: { login, name: String(user.name || login).slice(0, 80) } });
              }
              d.repo = `${spec.owner}/${spec.repo}`;
              memo.clear();
              done();
            } catch (e) {
              go.disabled = false;
              go.textContent = 'Save';
              fail(e.status === 401 ? 'GitHub didn’t accept that token.' : (e.message || 'Couldn’t reach GitHub.'));
            }
          };
          go.addEventListener('click', submit);
          repo.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
          token.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
          repo.addEventListener('input', quiet);
          box.querySelector('.wcn-cancel').addEventListener('click', close);
          box.querySelector('.wcn-off')?.addEventListener('click', async () => { await setAuth(null); memo.clear(); done(); });
        });
      },
    },
    settings: (w) => {
      const d = w.data;
      return [
        { label: 'Refresh every', choice: [['5', '5m'], ['15', '15m'], ['30', '30m']], get: () => String(d.every || 15), set: (v) => { d.every = +v; } },
        {
          actions: [
            { label: 'Refresh now', run: () => { memo.delete(w.id); w._force = true; } },
            {
              label: 'Open on GitHub',
              disabled: () => !parseRepo(d.repo),
              run: () => { const s = parseRepo(d.repo); if (s) open(repoHome(s), '_blank', 'noopener'); },
            },
          ],
        },
      ];
    },
  },
};
