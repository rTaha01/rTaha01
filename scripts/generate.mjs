// Builds the animated SVG cards for the profile README.
// Run: node scripts/generate.mjs   (set GITHUB_TOKEN to pull live stats)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const USER = 'rTaha01';
const OUT = 'assets';
const W = 840;
const LOOP = 12; // seconds per build -> hold -> clear cycle
const THEMES = {
  dark: { bg: '#0d1117', border: '#30363d', text: '#e6edf3', dim: '#7d8590', lv: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'] },
  light: { bg: '#ffffff', border: '#d0d7de', text: '#1f2328', dim: '#656d76', lv: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'] },
};

// ---------- data (defaults, replaced by live numbers when a token is set) ----------
let stats = { commits: 186, prs: 1, issues: 4, stars: 4, repos: 8 };
let langs = [['Dart', 62], ['TypeScript', 18], ['JavaScript', 12], ['HTML', 8]];
let calendar = null; // array of {date, count}

async function gql(query, variables) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}

if (process.env.GITHUB_TOKEN) {
  try {
    const d = await gql(`query($u:String!){ user(login:$u){
      repositories(ownerAffiliations:OWNER, first:100, isFork:false){ totalCount nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name } } } } }
      pullRequests{ totalCount } issues{ totalCount }
      contributionsCollection{ totalCommitContributions restrictedContributionsCount
        contributionCalendar{ weeks{ contributionDays{ date contributionCount } } } } } }`, { u: USER });
    const u = d.user;
    const sizes = {};
    let stars = 0;
    for (const n of u.repositories.nodes) {
      stars += n.stargazerCount;
      for (const e of n.languages.edges) sizes[e.node.name] = (sizes[e.node.name] || 0) + e.size;
    }
    const total = Object.values(sizes).reduce((a, b) => a + b, 0) || 1;
    let top = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => [k, Math.round((v / total) * 100)]);
    const sum = top.reduce((a, b) => a + b[1], 0);
    if (top.length) top[0][1] += 100 - sum;
    if (top.length) langs = top;
    stats = {
      commits: u.contributionsCollection.totalCommitContributions + u.contributionsCollection.restrictedContributionsCount,
      prs: u.pullRequests.totalCount, issues: u.issues.totalCount, stars, repos: u.repositories.totalCount,
    };
    calendar = u.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays.map(x => ({ date: x.date, count: x.contributionCount })));
  } catch (e) { console.error('live data failed, using defaults:', e.message); }
}
if (!calendar) {
  // deterministic placeholder year so the card still renders without a token
  let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  calendar = Array.from({ length: 364 }, (_, i) => ({ date: `d${i}`, count: rnd() < 0.45 ? 0 : Math.floor(rnd() * 9) }));
}

// ---------- helpers ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const level = c => (c === 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 9 ? 3 : 4);
const pct = t => ((t / LOOP) * 100).toFixed(2);

// One keyframe set per "appear at time t" bucket, so each square can pop in, hold and clear.
function popKeyframes(name, tIn, tOut = LOOP - 1.2) {
  return `@keyframes ${name}{0%,${pct(tIn)}%{opacity:0;transform:scale(.2)}${pct(tIn + 0.25)}%{opacity:1;transform:scale(1)}${pct(tOut)}%{opacity:1;transform:scale(1)}${pct(tOut + 0.6)}%,100%{opacity:0;transform:scale(.2)}}`;
}

function card(theme, h, title, body, extraCss = '') {
  const t = THEMES[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">
<style>.sq{transform-box:fill-box;transform-origin:center}.t{fill:${t.text}}.d{fill:${t.dim}}${extraCss}</style>
<rect x="0.5" y="0.5" width="${W - 1}" height="${h - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>
${title ? `<text x="24" y="34" class="d" font-size="13">${esc(title)}</text>` : ''}
${body}
</svg>`;
}

// Square that appears at time tIn (rounded to 0.1s buckets to keep the CSS small).
function squares(list, theme, size, gap = 2, radius = 2) {
  const t = THEMES[theme];
  const buckets = new Map();
  let out = '';
  for (const q of list) {
    const k = Math.round(q.t * 10);
    if (!buckets.has(k)) buckets.set(k, `p${k}`);
    out += `<rect class="sq ${buckets.get(k)}" x="${q.x}" y="${q.y}" width="${size}" height="${size}" rx="${radius}" fill="${q.fill || t.lv[q.lv]}"/>`;
  }
  let css = '';
  for (const [k, n] of buckets) css += popKeyframes(n, k / 10) + `.${n}{animation:${n} ${LOOP}s infinite}`;
  return { out, css };
}

// 5x7 pixel font
const FONT = {
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

// ---------- cards ----------
function header(theme) {
  const photo = JSON.parse(readFileSync('assets/photo.json', 'utf8'));
  const s = 6, g = 1, ox = 24, oy = 24;
  const list = [];
  photo.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '0') return;
    list.push({ x: ox + x * (s + g), y: oy + y * (s + g), lv: +c, t: 0.2 + (y * 0.04) + Math.random() * 0.25 });
  }));
  // name: start as a random contribution graph, then the letters light up
  const word = 'TAHA SAGHEER';
  const cols = [];
  for (const ch of word) { const gl = FONT[ch]; for (let i = 0; i < gl[0].length; i++) cols.push(gl.map(r => r[i])); cols.push(Array(7).fill('0')); }
  const ns = 6, ng = 1, nx = 330, ny = 70;
  const back = [], lit = [];
  cols.forEach((col, x) => col.forEach((on, y) => {
    const X = nx + x * (ns + ng), Y = ny + y * (ns + ng);
    back.push({ x: X, y: Y, lv: Math.floor(Math.random() * 3), t: 0.1 + x * 0.015 });
    if (on === '1') lit.push({ x: X, y: Y, lv: 4, t: 2.2 + x * 0.03 });
  }));
  const a = squares(list, theme, s, g, 1), b = squares(back, theme, ns), c = squares(lit, theme, ns);
  const t = THEMES[theme];
  const body = a.out + b.out + c.out +
    `<text x="${nx}" y="170" class="t" font-size="18" font-weight="700">Full Stack Developer</text>
<text x="${nx}" y="196" class="d" font-size="14">Next.js · Node.js · Express · Flutter · React Native</text>
<text x="${nx}" y="220" class="d" font-size="14">Istanbul, Türkiye · 25+ apps shipped</text>
<text x="${nx}" y="262" font-size="13" fill="${t.lv[4]}">● open to remote roles &amp; freelance projects</text>`;
  return card(theme, 330, '', body, a.css + b.css + c.css);
}

function about(theme) {
  const t = THEMES[theme];
  const lines = [
    ['a1f3c2e', 'feat: full stack dev — web (Next.js, Node/Express) + mobile (Flutter, React Native)'],
    ['9c0b7d1', 'feat: 5+ years shipping apps for clients in US, UK, EU, Middle East & Africa'],
    ['5e2d8aa', 'feat: shipped apps on App Store, Google Play & Huawei AppGallery'],
    ['3b77f04', 'chore: studying Computer Engineering @ Istanbul Okan University'],
    ['0d4e9b6', 'fix: currently debugging life in Istanbul, one çay at a time'],
  ];
  let body = '', css = '';
  lines.forEach(([h, m], i) => {
    const y = 70 + i * 40, tIn = 0.4 + i * 0.7;
    css += popKeyframes(`l${i}`, tIn) + `.l${i}{animation:l${i} ${LOOP}s infinite}`;
    body += `<g class="sq l${i}"><circle cx="40" cy="${y - 5}" r="6" fill="${t.lv[4]}"/><text x="60" y="${y}" font-size="13" fill="#d29922">${h}</text><text x="130" y="${y}" class="t" font-size="13">${esc(m)}</text></g>`;
  });
  css += `@keyframes br{0%,3%{stroke-dashoffset:200}${pct(0.4 + lines.length * 0.7)}%,${pct(LOOP - 1.2)}%{stroke-dashoffset:0}${pct(LOOP - 0.6)}%,100%{stroke-dashoffset:200}}.br{stroke-dasharray:200;animation:br ${LOOP}s infinite}`;
  body = `<line class="br" x1="40" y1="65" x2="40" y2="${65 + (lines.length - 1) * 40}" stroke="${t.lv[2]}" stroke-width="2"/>` + body;
  return card(theme, 70 + lines.length * 40, '$ git log --oneline --about-me', body, css);
}

function stack(theme) {
  const t = THEMES[theme];
  const items = [['Next.js', '#ffffff', '#000000'], ['React', '#61dafb', '#20232a'], ['Node.js', '#5fa04e', '#1b2b16'], ['Express', '#ffffff', '#333333'],
    ['TypeScript', '#ffffff', '#3178c6'], ['Flutter', '#ffffff', '#02569b'], ['Dart', '#ffffff', '#0175c2'], ['React Native', '#61dafb', '#20232a'],
    ['Swift', '#ffffff', '#f05138'], ['Kotlin', '#ffffff', '#7f52ff'], ['Firebase', '#1b1b1b', '#ffca28'], ['Python', '#ffd43b', '#306998'],
    ['Astro', '#ffffff', '#bc52ee'], ['Tailwind', '#ffffff', '#06b6d4'], ['SQL', '#ffffff', '#336791'], ['Git', '#ffffff', '#f05032']];
  let body = '', css = '';
  items.forEach(([n, fg, bgc], i) => {
    const c = i % 4, r = Math.floor(i / 4), x = 24 + c * 200, y = 56 + r * 56, tIn = 0.3 + i * 0.18;
    css += `@keyframes f${i}{0%,${pct(tIn)}%{transform:rotateX(90deg);opacity:0}${pct(tIn + 0.3)}%,${pct(LOOP - 1.2)}%{transform:rotateX(0);opacity:1}${pct(LOOP - 0.6)}%,100%{transform:rotateX(90deg);opacity:0}}.f${i}{transform-box:fill-box;transform-origin:center;animation:f${i} ${LOOP}s infinite}`;
    body += `<g class="f${i}"><rect x="${x}" y="${y}" width="186" height="44" rx="8" fill="${bgc}" stroke="${t.border}"/><text x="${x + 93}" y="${y + 28}" text-anchor="middle" font-size="15" font-weight="700" fill="${fg}">${n}</text></g>`;
  });
  return card(theme, 56 + 4 * 56 + 12, '$ cat stack.json', body, css);
}

function statsCard(theme) {
  const t = THEMES[theme];
  const keys = [['commits', 'Commits'], ['prs', 'PRs'], ['issues', 'Issues'], ['stars', 'Stars'], ['repos', 'Repos']];
  const max = Math.max(...keys.map(([k]) => stats[k]), 1);
  const s = 12, g = 3, base = 250;
  const list = [];
  let labels = '';
  keys.forEach(([k, label], i) => {
    const x0 = 60 + i * 160, blocks = Math.max(1, Math.round((stats[k] / max) * 12));
    for (let b = 0; b < blocks; b++) for (let c = 0; c < 3; c++)
      list.push({ x: x0 + c * (s + g), y: base - (b + 1) * (s + g), lv: 1 + Math.min(3, Math.floor(b / 3)), t: 0.3 + i * 0.25 + b * 0.08 });
    labels += `<text x="${x0 + 22}" y="${base + 24}" text-anchor="middle" class="t" font-size="18" font-weight="700">${stats[k]}</text><text x="${x0 + 22}" y="${base + 44}" text-anchor="middle" class="d" font-size="12">${label}</text>`;
  });
  const q = squares(list, theme, s, g);
  return card(theme, 310, '$ gh stats', q.out + labels, q.css);
}

function languages(theme) {
  const t = THEMES[theme];
  const colors = ['#00b4ab', '#3178c6', '#f1e05a', '#e34c26', '#a371f7'];
  const list = [];
  let i = 0, legend = '';
  langs.forEach(([name, p], li) => {
    for (let k = 0; k < p && i < 100; k++, i++) {
      const c = i % 25, r = Math.floor(i / 25);
      list.push({ x: 24 + c * 20, y: 56 + r * 20, fill: colors[li % colors.length], t: 0.3 + i * 0.03 });
    }
    legend += `<rect x="560" y="${60 + li * 26}" width="14" height="14" rx="3" fill="${colors[li % colors.length]}"/><text x="584" y="${72 + li * 26}" class="t" font-size="13">${esc(name)} <tspan class="d">${p}%</tspan></text>`;
  });
  const q = squares(list, theme, 16, 4, 3);
  return card(theme, 180, '$ languages --by-size   (1 square = 1%)', q.out + legend, q.css);
}

function streak(theme) {
  const t = THEMES[theme];
  const days = calendar.slice(-364);
  // longest streak
  let best = [0, 0], cur = 0, start = 0;
  days.forEach((d, i) => { if (d.count > 0) { if (cur === 0) start = i; cur++; if (cur > best[1] - best[0]) best = [start, i + 1]; } else cur = 0; });
  const len = best[1] - best[0];
  const s = 11, g = 3;
  const list = days.map((d, i) => ({ x: 24 + Math.floor(i / 7) * (s + g), y: 50 + (i % 7) * (s + g), lv: level(d.count), t: 0.2 + Math.floor(i / 7) * 0.02 }));
  const hl = [];
  for (let i = best[0]; i < best[1]; i++) hl.push({ x: 24 + Math.floor(i / 7) * (s + g), y: 50 + (i % 7) * (s + g), fill: '#f0883e', t: 2 + (i - best[0]) * 0.05 });
  const total = days.reduce((a, d) => a + d.count, 0);
  const q = squares(list, theme, s, g), h = squares(hl, theme, s, g);
  const txt = `<text x="24" y="170" class="t" font-size="14">${total} contributions in the last year</text><text x="${W - 24}" y="170" text-anchor="end" font-size="14" fill="#f0883e">🔥 longest streak: ${len} days</text>`;
  return card(theme, 190, '$ git log --since="1 year ago" --streak', q.out + h.out + txt, q.css + h.css);
}

function project(theme, name, desc, tech, color) {
  const t = THEMES[theme];
  const list = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) list.push({ x: 20 + x * 14, y: 22 + y * 14, fill: color, lv: 0, t: 0.2 + (x + y) * 0.08 });
  const q = squares(list, theme, 12, 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="410" height="120" viewBox="0 0 410 120" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">
<style>.sq{transform-box:fill-box;transform-origin:center}${q.css}</style>
<rect x="0.5" y="0.5" width="409" height="119" rx="10" fill="${t.bg}" stroke="${t.border}"/>${q.out}
<text x="90" y="40" font-size="16" font-weight="700" fill="${t.text}">${esc(name)} ↗</text>
<text x="90" y="64" font-size="12" fill="${t.dim}">${esc(desc)}</text>
<text x="90" y="92" font-size="12" fill="${t.lv[4]}">${esc(tech)}</text></svg>`;
}

function linkBtn(theme, label, color) {
  const t = THEMES[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="44" viewBox="0 0 200 44" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">
<style>@keyframes g{0%,100%{opacity:.55}50%{opacity:1}}.g{animation:g 2.4s infinite}</style>
<rect x="0.5" y="0.5" width="199" height="43" rx="8" fill="${t.bg}" stroke="${t.border}"/>
<rect class="g" x="14" y="14" width="16" height="16" rx="3" fill="${color}"/>
<text x="42" y="27" font-size="14" font-weight="700" fill="${t.text}">${label}</text></svg>`;
}

function footer(theme) {
  const t = THEMES[theme];
  const list = Array.from({ length: 40 }, (_, i) => ({ x: 24 + i * 19, y: 62, lv: 4, t: 1 + i * 0.08 }));
  const q = squares(list, theme, 15, 4);
  const done = 1 + 40 * 0.08 + 0.3;
  const css = q.css + popKeyframes('ok', done) + `.ok{animation:ok ${LOOP}s infinite}`;
  return card(theme, 130, '', `<text x="24" y="40" class="t" font-size="14">$ git push origin main</text>${q.out}<text class="ok" x="24" y="112" font-size="14" fill="${t.lv[4]}">Everything up-to-date</text>`, css);
}

// ---------- write ----------
mkdirSync(OUT, { recursive: true });
const projects = [
  ['madibana', 'Madibana SA', 'Logistics & parcel-tracking app · Google Play', 'Flutter · REST APIs', '#d62828'],
  ['veggiefresh', 'VeggieFresh', 'Subscription site + iOS/Android app (US)', 'Astro · React Native · Express', '#2e7d32'],
  ['deepal', 'Deepal Morocco', 'Official EV brand website', 'Next.js · React · Tailwind', '#5c6bc0'],
  ['changan', 'Changan Morocco', 'Automotive platform with trade-in flow', 'Next.js 15 · React 19 · Framer Motion', '#0288d1'],
];
const links = [['instagram', 'Instagram', '#e1306c'], ['github', 'GitHub', '#8957e5'], ['linkedin', 'LinkedIn', '#0a66c2'], ['email', 'Email', '#39d353']];
for (const th of ['dark', 'light']) {
  const f = (n, s) => writeFileSync(`${OUT}/${n}-${th}.svg`, s);
  f('header', header(th)); f('about', about(th)); f('stack', stack(th)); f('stats', statsCard(th));
  f('languages', languages(th)); f('streak', streak(th)); f('footer', footer(th));
  for (const [id, ...p] of projects) f(`project-${id}`, project(th, ...p));
  for (const [id, label, c] of links) f(`link-${id}`, linkBtn(th, label, c));
}
console.log('cards written', stats, langs);
