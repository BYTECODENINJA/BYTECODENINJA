import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const cfg = JSON.parse(await fs.readFile('profile/config.json', 'utf8'));
const readJson = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return null; } };

function sample() {
  const days = Array.from({ length: 371 }, (_, i) => {
    const d = new Date(Date.UTC(2025, 11, 28) + i * 864e5);
    return { date: d.toISOString().slice(0, 10), count: (i * 7919) % 11 > 5 ? (i * 31) % 9 : 0 };
  });
  return { sample: true, commits: 120, prs: 8, issues: 3, stars: 5, repos: 12, followers: 4,
    total: days.reduce((a, d) => a + d.count, 0), days,
    languages: [['TypeScript', '#3178c6', 50], ['JavaScript', '#f1e05a', 30], ['Python', '#3572A5', 15], ['Rust', '#dea584', 5]]
      .map(([name, color, size]) => ({ name, color, size })) };
}
const data = (await readJson('profile/data/github.json')) ?? sample();

/* ---------- colour ---------- */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const base = {
  light: { card: '#FFFFFF', border: '#E4E4DC', text: '#121212', sub: '#6B6B66', sq: ['#EFEFE9', '#E4F0A6', '#BFD63A', '#8CA300', '#5C6B00'],
    tiles: [['#F0F7C8', '#8CA300'], ['#FFEDD0', '#E58600'], ['#FFE2E0', '#E5322D'], ['#E9E5FF', '#5B3DF5']] },
  dark: { card: '#101010', border: '#262626', text: '#FFFFFF', sub: '#9A9A96', sq: ['#1F1F1F', '#39420F', '#6E8212', '#A9C41B', '#D4F224'],
    tiles: [['#323A0E', '#D4F224'], ['#3B2808', '#FF9F0A'], ['#3B1111', '#FF3B3B'], ['#1D1646', '#6C4DFF']] },
};
function theme(mode) {
  const t = structuredClone(base[mode]);
  t.accent = mode === 'dark' ? cfg.accent : mix(cfg.accent, '#000000', .4);
  return t;
}
// dashboard pieces: tinted tile, round icon badge
function tile(c, x, y, w, h, i, delay = 0) {
  const [fill, dot] = c.t.tiles[i % 4];
  c.rect(x, y, w, fill, { h, cls: 'pop', delay, round: 18 });
  return dot;
}
function badge(c, x, y, color, delay = 0) {
  c.add(`<circle cx="${x}" cy="${y}" r="15" fill="${color}"${c.anim('pop', delay)}/>`);
  c.rect(x - 5, y - 5, 10, '#101010', { cls: 'pop', delay });
}

/* ---------- drawing ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const font = await fs.readFile(require.resolve('@fontsource/outfit/files/outfit-latin-400-normal.woff2'));
const bold = await fs.readFile(require.resolve('@fontsource/outfit/files/outfit-latin-700-normal.woff2'));

class Card {
  constructor(w, h, t, period = 12) { Object.assign(this, { w, h, t, period, out: [], chars: ['', ''] }); }
  add(s) { this.out.push(s); }
  text(x, y, str, { size = 22, fill = this.t.text, b = false, anchor = 'start', cls = '', delay } = {}) {
    size = Math.max(21, Math.round(size * 1.3)); // one place to tune all type
    this.chars[b ? 1 : 0] += str;
    this.add(`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${b ? 700 : 400}" text-anchor="${anchor}"${this.anim(cls, delay)}>${esc(str)}</text>`);
  }
  anim(cls, delay) { return cls ? ` class="${cls}" style="animation-delay:${(delay ?? 0).toFixed(2)}s"` : ''; }
  rect(x, y, s, fill, { cls = '', delay, h = s, extra = '', round } = {}) {
    this.add(`<rect x="${+x.toFixed(1)}" y="${+y.toFixed(1)}" width="${s}" height="${h}" rx="${round ?? Math.min(s, h) * .3}" fill="${fill}"${this.anim(cls, delay)}${extra}/>`);
  }
  title(s) { this.text(36, 52, s, { size: 26, b: true }); }
  note() {
    const s = data.sample ? 'Sample data' : data.languagesEstimated && this.usesLanguages ? 'Estimated from a file scan' : '';
    if (s) this.text(this.w - 28, this.h - 18, s, { size: 14, fill: this.t.sub, anchor: 'end' });
  }
  async svg(label) {
    const faces = [];
    for (const [i, f] of [font, bold].entries()) {
      if (!this.chars[i]) continue;
      const sub = await subsetFont(f, this.chars[i], { targetFormat: 'woff2' });
      faces.push(`@font-face{font-family:M;font-weight:${i ? 700 : 400};src:url(data:font/woff2;base64,${sub.toString('base64')}) format("woff2")}`);
    }
    const P = this.period;
    const css = `${faces.join('')}text{font-family:M,sans-serif}
.pop,.flip,.drop,.fade{transform-box:fill-box;transform-origin:center;animation:${P}s ease-out infinite backwards}
.pop{animation-name:pop}.flip{animation-name:flip}.drop{animation-name:drop}.fade{animation-name:fade}
@keyframes pop{0%{opacity:0;transform:scale(.2)}4%{opacity:1;transform:scale(1.12)}6%,90%{opacity:1;transform:scale(1)}95%,100%{opacity:0;transform:scale(1)}}
@keyframes flip{0%{opacity:0;transform:scaleY(0)}6%,90%{opacity:1;transform:scaleY(1)}95%,100%{opacity:0}}
@keyframes drop{0%{opacity:0;transform:translateY(-60px)}5%,90%{opacity:1;transform:translateY(0)}95%,100%{opacity:0}}
@keyframes fade{0%{opacity:0}5%,90%{opacity:1}95%,100%{opacity:0}}`;
    return (extra => `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(label)}"><style>${css}${extra}@media (prefers-reduced-motion:reduce){*{animation:none!important}.sweep{display:none}}</style><rect x="1" y="1" width="${this.w - 2}" height="${this.h - 2}" rx="30" fill="${this.t.card}" stroke="${this.t.border}" stroke-width="2"/>${this.out.join('')}</svg>`)(this.extra ?? '');
  }
}
const wrap = (s, n) => s.split(/\s+/).reduce((l, w) => {
  if ((l.at(-1) + ' ' + w).trim().length <= n) l[l.length - 1] = (l.at(-1) + ' ' + w).trim(); else l.push(w);
  return l;
}, ['']).filter(Boolean);

/* ---------- icons ---------- */
const slugs = { 'Node.js': 'nodedotjs', 'Next.js': 'nextdotjs', Codex: 'openai', GSAP: 'greensock', 'Framer Motion': 'framer', TanStack: 'reactquery', Gmail: 'gmail', Express: 'express', 'Tailwind CSS': 'tailwindcss' };
const line = {
  'Gen AI': 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
  LangGraph: 'M5 5h4v4H5z M15 5h4v4h-4z M10 15h4v4h-4z M9 7h6 M7 9l4 6 M17 9l-4 6',
  CrewAI: 'M7 5h4v4H7z M14 7h3v3h-3z M4 19v-6h10v6 M16 13h4v6',
  LinkedIn: 'M4 4h16v16H4z M8 10v7 M8 7v.5 M12 17v-7 M12 13c0-4 5-4 5 0v4',
  Outlook: 'M3 5h18v14H3z M3 6l9 7 9-7',
  Portfolio: 'M3 7h18v13H3z M9 7V4h6v3 M3 12h18',
};
function icon(c, name, x, y, size, fill) {
  const slug = slugs[name] ?? name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const si = line[name] ? null : icons['si' + slug[0].toUpperCase() + slug.slice(1)];
  const d = si?.path ?? line[name] ?? 'M4 4h16v16H4z M8 9l3 3-3 3 M13 15h4';
  const style = si ? `fill="${fill}"` : `fill="none" stroke="${fill}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
  c.add(`<path transform="translate(${x} ${y}) scale(${size / 24})" d="${d}" ${style}/>`);
}

/* ---------- photo ---------- */
const exists = f => fs.access(f).then(() => true, () => false);
let photo = null;
for (const f of [cfg.photo.file, 'profile/data/avatar.png']) {
  if (!(await exists(f))) continue;
  let img = sharp(f).rotate();
  if (cfg.photo.crop) { const [left, top, size] = cfg.photo.crop; img = img.extract({ left, top, width: size, height: size }); }
  photo = await img.resize(40, 40, { fit: 'cover', position: 'attention' }).flatten({ background: '#ffffff' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
  break;
}
// Keep the committed header if this run has no photo to draw from.
const hadPhoto = !!photo;

function face(c, mode) {
  const { sq, accent } = c.t;
  const shades = mode === 'light'
    ? [mix('#FFFFFF', accent, .3), mix('#FFFFFF', accent, .5), mix('#FFFFFF', accent, .72), accent, mix(accent, '#000000', .25), mix(accent, '#000000', .5), mix(accent, '#000000', .72)]
    : [mix('#000000', accent, .25), mix('#000000', accent, .42), mix('#000000', accent, .62), mix('#000000', accent, .82), accent, mix(accent, '#FFFFFF', .35), mix(accent, '#FFFFFF', .68)];
  const px = (x, y) => [0, 1, 2].map(k => photo[(y * 40 + x) * 3 + k]);
  const corners = photo && [px(0, 0), px(39, 0), px(1, 1), px(38, 1)];
  const bg = corners && [0, 1, 2].map(k => corners.reduce((a, p) => a + p[k], 0) / 4);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    let lum = null;
    if (photo) {
      const p = px(x, y);
      if (Math.hypot(...p.map((v, k) => v - bg[k])) > cfg.photo.backgroundTolerance) lum = (p[0] * .3 + p[1] * .59 + p[2] * .11) / 255;
    } else if (Math.hypot(x - 19.5, y - 15) < 8.5 || ((x - 19.5) / 16) ** 2 + ((y - 40) / 14) ** 2 < 1) lum = .55;
    // Light mode: dark pixels get strong shades. Dark mode: bright pixels do.
    const fill = lum === null ? sq[0] : shades[Math.min(6, Math.floor((mode === 'light' ? 1 - lum : lum) * 7))];
    c.rect(40 + x * 8.6, 38 + y * 8.6, 7.4, fill, { cls: lum === null ? '' : 'pop', delay: (x + y) * .03 });
  }
}

const F = { A:'01110100011000111111100011000110001',B:'11110100011111010001100011000111110',C:'01110100011000010000100001000101110',D:'11110100011000110001100011000111110',E:'11111100001000011110100001000011111',F:'11111100001000011110100001000010000',G:'01110100011000010111100011000101110',H:'10001100011000111111100011000110001',I:'11111001000010000100001000010011111',J:'00111000100001000010000101001001100',K:'10001100101010011000101001001010001',L:'10000100001000010000100001000011111',M:'10001110111010110101100011000110001',N:'10001110011010110011100011000110001',O:'01110100011000110001100011000101110',P:'11110100011000111110100001000010000',Q:'01110100011000110001101011001001101',R:'11110100011000111110101001001010001',S:'01111100001000001110000010000111110',T:'11111001000010000100001000010000100',U:'10001100011000110001100011000101110',V:'10001100011000110001100010101000100',W:'10001100011000110101101011010101010',X:'10001100010101000100010101000110001',Y:'10001100010101000100001000010000100',Z:'11111000010001000100010001000011111' };

async function header(t, mode) {
  const c = new Card(1280, 440, t);
  face(c, mode);
  const name = cfg.name.toUpperCase().replace(/[^A-Z ]/g, '');
  const cols = Math.max(45, name.length * 6 + 3), step = 830 / cols, ox = 414, oy = 60;
  for (let x = 0; x < cols; x++) for (let y = 0; y < 13; y++) {
    const lvl = ((x * 73 + y * 151 + x * y * 17) % 13) % 7;
    const gx = ox + x * step, gy = oy + y * step;
    const ch = name[Math.floor((x - 2) / 6)], cx = (x - 2) % 6, cy = y - 3;
    const on = x >= 2 && cx < 5 && cy >= 0 && cy < 7 && F[ch]?.[cy * 5 + cx] === '1';
    c.rect(gx, gy, step - 3, lvl < 3 ? t.sq[1] : t.sq[0], { extra: ' opacity=".55"' });
    if (on) c.rect(gx, gy, step - 3, t.sq[mode === 'light' ? 4 : 3], { cls: 'pop', delay: 1 + x * .05 });
  }
  c.add(`<rect class="sweep" x="${ox - 90}" y="${oy}" width="60" height="${13 * step}" fill="#fff" opacity="0"/>`);
  c.extra = `.sweep{animation:sweep ${c.period}s linear infinite}@keyframes sweep{0%,35%{opacity:0;transform:translateX(0)}38%{opacity:.22}55%{opacity:.22;transform:translateX(860px)}57%,100%{opacity:0;transform:translateX(860px)}}`;
  wrap(cfg.role, 50).forEach((l, i) => c.text(414, 328 + i * 36, l, { size: 22 }));
  if (cfg.location) c.text(414, 414, cfg.location, { size: 19, fill: t.sub });
  return c;
}

function about(t) {
  const c = new Card(1280, 120 + cfg.about.length * 58, t);
  c.title('git log --graph');
  c.add(`<path d="M54 92V${92 + (cfg.about.length - 1) * 58}" stroke="${t.sq[2]}" stroke-width="4" pathLength="1" stroke-dasharray="1" class="draw"/>`);
  c.extra = `.draw{animation:draw ${c.period}s linear infinite}@keyframes draw{0%{stroke-dashoffset:1;opacity:1}20%,90%{stroke-dashoffset:0;opacity:1}95%,100%{stroke-dashoffset:0;opacity:0}}`;
  cfg.about.forEach((a, i) => {
    const y = 92 + i * 58, d = i * .6;
    const hash = createHash('sha1').update(a.message + a.date).digest('hex').slice(0, 7);
    c.rect(45, y - 9, 18, t.sq[i ? 2 : 3], { cls: 'pop', delay: d });
    c.text(92, y + 7, hash, { size: 20, fill: t.accent, cls: 'fade', delay: d });
    const head = i ? '' : '(HEAD -> main) ';
    if (head) c.text(215, y + 7, head, { size: 20, b: true, fill: t.accent, cls: 'fade', delay: d });
    c.text(head ? 435 : 215, y + 7, a.message, { size: 20, cls: 'fade', delay: d });
    c.text(1244, y + 7, a.date, { size: 18, fill: t.sub, anchor: 'end', cls: 'fade', delay: d });
  });
  return c;
}

function stack(t) {
  const groups = Object.entries(cfg.stack);
  const height = list => 40 + Math.ceil(list.length / 6) * 158;
  const c = new Card(1280, 84 + groups.reduce((a, [, l]) => a + height(l), 0), t);
  c.title('Stack');
  let y = 80, n = 0;
  groups.forEach(([group, list], g) => {
    c.text(36, y + 22, group, { size: 18, fill: t.sub });
    list.forEach((name, i) => {
      const x = 36 + (i % 6) * 203, ty = y + 36 + Math.floor(i / 6) * 158;
      c.add(`<g class="flip" style="animation-delay:${(n++ * .1).toFixed(2)}s">`);
      c.rect(x, ty, 192, t.sq[0], { h: 146, round: 28 });
      c.add(`<circle cx="${x + 96}" cy="${ty + 54}" r="38" fill="${t.card}"/>`);
      icon(c, name, x + 74, ty + 32, 44, t.tiles[g % 4][1]);
      c.text(x + 96, ty + 126, name, { size: 18, anchor: 'middle' });
      c.add('</g>');
    });
    y += height(list);
  });
  return c;
}

function stats(t) {
  const c = new Card(630, 420, t);
  c.title('GitHub statistics');
  const items = [['Stars', data.stars], ['Commits', data.commits], ['Contributed to', data.contributedTo], ['Total issues', data.issues], ['Pull requests', data.prs], ['Repos', data.repos]];
  const max = Math.log(1 + Math.max(...items.map(i => i[1] ?? 0)));
  items.forEach(([label, n], i) => {
    const x = 30 + (i % 3) * 194, y = 78 + Math.floor(i / 3) * 160;
    const color = tile(c, x, y, 182, 148, [0, 1, 2, 3, 0, 1][i], i * .2);
    badge(c, x + 32, y + 32, color, i * .2);
    c.text(x + 18, y + 82, label, { size: 17 });
    c.text(x + 18, y + 122, String(n ?? '-'), { size: 34, b: true });
    const blocks = n ? Math.max(1, Math.round(Math.log(1 + n) / max * 10)) : 0;
    for (let k = 0; k < 10; k++) c.rect(x + 18 + k * 15, y + 133, 11, k < blocks ? color : t.card, { h: 6, cls: 'pop', delay: i * .2 + k * .05 });
  });
  c.note();
  return c;
}

const langs = data.languages.filter(l => !cfg.hideLanguages.includes(l.name));
const totalSize = langs.reduce((a, l) => a + l.size, 0) || 1;
const pct = l => l.size / totalSize * 100;

function languages(t) {
  const c = new Card(630, 420, t);
  c.usesLanguages = true;
  c.title('Top languages');
  const top = langs.slice(0, 4).map(l => ({ ...l }));
  const rest = langs.slice(4).reduce((a, l) => a + l.size, 0);
  if (rest) top.push({ name: 'Other', size: rest });
  const colors = [t.tiles[0][1], t.tiles[1][1], t.tiles[2][1], t.tiles[3][1], t.sub];
  const n = top.map(l => Math.floor(pct(l)));
  top.map((l, i) => [pct(l) % 1, i]).sort((a, b) => b[0] - a[0]).slice(0, langs.length ? 100 - n.reduce((a, b) => a + b, 0) : 0).forEach(([, i]) => n[i]++);
  const cells = top.flatMap((l, i) => Array(n[i]).fill(colors[i]));
  // half-circle gauge: 20 spokes of 5 squares, 1% each
  for (let i = 0; i < 100; i++) {
    const a = Math.PI + Math.floor(i / 5) * Math.PI / 19, r = 128 + (i % 5) * 21;
    c.rect(315 + Math.cos(a) * r - 7.5, 286 + Math.sin(a) * r - 7.5, 15, cells[i] ?? t.sq[0], { cls: 'pop', delay: i * .03 });
  }
  if (top.length) {
    c.text(315, 262, pct(top[0]).toFixed(1) + '%', { size: 38, b: true, anchor: 'middle' });
    c.text(315, 292, top[0].name, { size: 17, fill: t.sub, anchor: 'middle' });
  }
  top.forEach((l, i) => {
    const x = [28, 256, 462][i % 3], y = 326 + Math.floor(i / 3) * 36;
    c.rect(x, y, 14, colors[i]);
    c.text(x + 22, y + 13, `${l.name} ${pct(l).toFixed(1)}%`, { size: 16 });
  });
  c.note();
  return c;
}

function radar(t) {
  const c = new Card(1280, 520, t);
  c.usesLanguages = true;
  c.title('Language radar');
  const axes = langs.slice(0, 7);
  if (axes.length < 3) { c.text(36, 120, 'Needs at least three languages.'); return c; }
  const cx = 640, cy = 282, R = 180, max = Math.sqrt(axes[0].size);
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / axes.length; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a)]; };
  // web made of small squares
  axes.forEach((_, i) => {
    for (let k = 1; k <= 4; k++) {
      const a = pt(i, R * k / 4), b = pt((i + 1) % axes.length, R * k / 4);
      const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14));
      for (let s = 0; s < steps; s++) c.rect(a[0] + (b[0] - a[0]) * s / steps - 3, a[1] + (b[1] - a[1]) * s / steps - 3, 6, t.sq[1]);
      c.rect(a[0] - 3, a[1] - 3, 6, t.sq[2]);
    }
  });
  const pts = axes.map((l, i) => pt(i, R * Math.sqrt(l.size) / max));
  c.add(`<polygon points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="${t.accent}" fill-opacity=".28" stroke="${t.accent}" stroke-width="3" class="pop" style="animation-delay:.4s"/>`);
  axes.forEach((l, i) => {
    const [x, y] = pts[i], [lx, ly, cos] = pt(i, R + 34);
    c.rect(x - 8, y - 8, 16, t.accent, { cls: 'pop', delay: 1 + i * .25 });
    c.text(lx.toFixed(0), (ly + 6).toFixed(0), `${l.name} ${pct(l).toFixed(1)}%`, { size: 18, anchor: Math.abs(cos) < .25 ? 'middle' : cos > 0 ? 'start' : 'end' });
  });
  c.text(36, 502, 'Share of code by size. Distance uses a square-root scale.', { size: 14, fill: t.sub });
  c.note();
  return c;
}

function streaks() {
  let best = [], run = [];
  for (const d of data.days) { run = d.count ? [...run, d] : []; if (run.length > best.length) best = run; }
  const days = [...data.days];
  if (days.length && !days.at(-1).count) days.pop(); // today may not be over
  let i = days.length - 1; const cur = [];
  while (i >= 0 && days[i].count) cur.unshift(days[i--]);
  return { best, cur };
}
const nice = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const range = r => r.length ? `${nice(r[0].date)} to ${nice(r.at(-1).date)}` : 'no active days';

function streak(t) {
  const c = new Card(1280, 320, t, 14);
  c.title('Total contributions, current and longest streak');
  const { best, cur } = streaks();
  const inBest = new Map(best.map((d, i) => [d.date, i]));
  const max = Math.max(1, ...data.days.map(d => d.count));
  const offset = data.days.length ? new Date(data.days[0].date).getUTCDay() : 0;
  data.days.forEach((d, i) => {
    const n = i + offset, week = Math.floor(n / 7);
    const x = 36 + week * 16.5, y = 100 + (n % 7) * 16.5;
    const lvl = d.count ? Math.min(4, Math.ceil(Math.sqrt(d.count / max) * 4)) : 0;
    c.rect(x, y, 13.5, t.sq[lvl], { cls: 'pop', delay: week * .03 });
    if (inBest.has(d.date)) c.rect(x, y, 13.5, t.text, { cls: 'pop', delay: 2.2 + inBest.get(d.date) * Math.min(.3, 5 / best.length) });
  });
  [[data.total, 'contributions', range(data.days)], [cur.length, 'day current streak', range(cur)], [best.length, 'day longest streak', range(best)]]
    .forEach(([n, label, dates], i) => {
      const y = 100 + i * 80;
      const color = tile(c, 920, y - 24, 336, 74, i, i * .3);
      badge(c, 950, y + 12, color, i * .3);
      c.text(978, y + 5, `${n} ${label}`, { size: 19, b: true });
      c.text(978, y + 36, dates, { size: 15, fill: t.sub });
    });
  c.note();
  return c;
}

function projectsHead(t) {
  const c = new Card(1280, 86, t);
  c.title('Projects');
  for (let i = 0; i < 12; i++) c.rect(1010 + i * 20, 35, 15, t.sq[i % 5], { cls: 'pop', delay: i * .1 });
  return c;
}
function link(t, l) {
  const c = new Card(300, 84, t, 10);
  const x = 150 - (l.label.length * 15 + 42) / 2;
  icon(c, l.label, x, 27, 30, t.accent);
  c.text(x + 42, 50, l.label, { size: 21, b: true });
  for (let i = 0; i < 14; i++) c.rect(24 + i * 18.4, 68, 12, t.sq[1 + (i % 3)], { h: 6, cls: 'pop', delay: i * .08 });
  return c;
}
function paragraphs(c, x, y, list, n, size, gap = 14) {
  let k = 0;
  for (const p of list) {
    for (const l of wrap(p, n)) { c.text(x, y, l, { size, cls: 'fade', delay: k++ * .12 }); y += size * 2; }
    y += gap;
  }
  return y;
}
const bar = (c, y) => { for (let i = 0; i < 12; i++) c.rect(c.w - 270 + i * 20, y, 15, c.t.sq[i % 5], { cls: 'pop', delay: i * .1 }); };

function intro(t) {
  const lines = cfg.intro.reduce((a, p) => a + wrap(p, 88).length, 0);
  const c = new Card(1280, 90 + lines * 40 + cfg.intro.length * 14, t, 14);
  c.title('Introduction'); bar(c, 35);
  paragraphs(c, 36, 106, cfg.intro, 88, 20);
  return c;
}
function statement(t, title, text) {
  const c = new Card(630, 510, t);
  c.title(title);
  paragraphs(c, 36, 106, [text], 44, 20);
  return c;
}
function facts(t) {
  const c = new Card(1280, 80 + cfg.facts.length * 92, t);
  c.title('About the architect');
  cfg.facts.forEach(([k, v], i) => {
    const y = 88 + i * 92;
    c.rect(36, y, 18, t.accent, { cls: 'pop', delay: i * .3 });
    c.text(72, y + 15, k, { size: 20, b: true });
    wrap(v, 66).forEach((l, j) => c.text(376, y + 15 + j * 36, l, { size: 19, cls: 'fade', delay: i * .3 }));
  });
  return c;
}
function focus(t) {
  const c = new Card(1280, 220, t);
  c.title('Focus areas');
  cfg.focus.forEach((f, i) => {
    const x = 36 + i * 244;
    c.rect(x, 82, 232, t.tiles[i % 4][0], { h: 110, cls: 'flip', delay: i * .3, round: 20 });
    for (let k = 0; k <= i; k++) c.rect(x + 18 + k * 20, 100, 14, t.tiles[i % 4][1], { cls: 'pop', delay: i * .3 + k * .1 });
    wrap(f, 15).forEach((l, j) => c.text(x + 18, 148 + j * 30, l, { size: 18, b: true }));
  });
  return c;
}
const CUP = ['1111111', '1111111', '0111110', '0011100', '0001000', '0011100', '0111110'];
function trophies(t) {
  const c = new Card(1280, 260, t);
  c.title('Hall of trophies');
  [['Commits', data.commits], ['Contributions', data.total], ['Repositories', data.repos], ['Pull requests', data.prs], ['Issues', data.issues], ['Stars', data.stars], ['Followers', data.followers]]
    .forEach(([label, n], i) => {
      const x = 36 + i * 173;
      CUP.forEach((row, y) => [...row].forEach((on, k) => { if (on === '1') c.rect(x + 45 + k * 11, 76 + y * 11, 9.5, t.sq[n > 100 ? 4 : n > 9 ? 3 : n ? 2 : 0], { cls: 'pop', delay: i * .25 + (6 - y) * .08 }); }));
      c.text(x + 83, 190, String(n), { size: 28, b: true, anchor: 'middle' });
      c.text(x + 83, 222, label, { size: 15, fill: t.sub, anchor: 'middle' });
    });
  c.note();
  return c;
}
function spline(t, title, points) {
  const c = new Card(1280, 380, t);
  c.title(title);
  const max = Math.max(1, ...points.flatMap(p => [p.total, p.commits]));
  const X = i => 80 + i * 1160 / Math.max(1, points.length - 1), Y = v => 310 - v / max * 220;
  [0, .5, 1].forEach(f => {
    for (let x = 80; x <= 1240; x += 14) c.rect(x, Y(max * f), 3, t.sq[1]);
    c.text(68, Y(max * f) + 5, String(Math.round(max * f)), { size: 13, fill: t.sub, anchor: 'end' });
  });
  const path = key => points.map((p, i) => {
    if (!i) return `M${X(0)} ${Y(p[key])}`;
    // horizontal tangents: smooth, and never dips below zero
    const mx = (X(i - 1) + X(i)) / 2;
    return `C${mx} ${Y(points[i - 1][key])} ${mx} ${Y(p[key])} ${X(i)} ${Y(p[key])}`;
  }).join('');
  [['total', t.accent, 'Contributions'], ['commits', t.tiles[1][1], 'Commits']].forEach(([key, color, name], s) => {
    c.add(`<path d="${path(key)}" fill="none" stroke="${color}" stroke-width="3" class="fade" style="animation-delay:${s * .6}s"/>`);
    points.forEach((p, i) => c.rect(X(i) - 4, Y(p[key]) - 4, 8, color, { cls: 'pop', delay: s * .6 + i * .07 }));
    c.rect(990 + s * 170, 38, 14, color);
    c.text(1012 + s * 170, 52, name, { size: 16 });
  });
  const every = Math.ceil(points.length / 10);
  points.forEach((p, i) => { if (i % every === 0) c.text(X(i), 342, p.label, { size: 13, fill: t.sub, anchor: 'middle' }); });
  c.note();
  return c;
}
const day = d => ({ total: d.count, commits: d.commits ?? 0 });
const monthly = () => {
  const m = {};
  for (const d of data.days) {
    const p = (m[d.date.slice(0, 7)] ??= { total: 0, commits: 0, label: new Date(d.date).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) });
    p.total += d.count; p.commits += d.commits ?? 0;
  }
  return Object.values(m).slice(-12);
};
const daily = () => data.days.slice(-30).map(d => ({ ...day(d), label: nice(d.date).slice(0, -5) }));

const shots = new Map();
for (const p of cfg.projects) if (p.image && await exists(p.image)) shots.set(p.name, (await sharp(p.image).resize(1140, 640, { fit: 'cover', position: 'top' }).jpeg({ quality: 72 }).toBuffer()).toString('base64'));
function project(t, p) {
  const c = new Card(630, 770, t);
  if (shots.has(p.name)) c.add(`<image x="30" y="30" width="570" height="320" href="data:image/jpeg;base64,${shots.get(p.name)}"/>`);
  else for (let y = 0; y < 16; y++) for (let x = 0; x < 30; x++)
    c.rect(30 + x * 19, 30 + y * 20, 16, t.sq[(x * 7 + y * 11 + p.name.length) % 9 === 0 ? 1 : 0], { h: 17 });
  c.text(30, 394, p.name, { size: 28, b: true, fill: t.accent });
  c.text(600, 394, p.kind, { size: 15, fill: t.sub, anchor: 'end' });
  wrap(p.description, 43).forEach((l, i) => c.text(30, 440 + i * 34, l, { size: 19 }));
  p.highlights.forEach((h, i) => {
    c.rect(30 + i * 192, 662, 12, t.accent, { cls: 'pop', delay: .4 + i * .2 });
    c.text(50 + i * 192, 674, h, { size: 15, b: true });
  });
  let x = 30;
  p.tags.forEach((tag, i) => {
    const w = tag.length * 10.5 + 46;
    c.rect(x, 704, w, t.sq[0], { h: 38, cls: 'pop', delay: .8 + i * .15 });
    icon(c, tag, x + 10, 714, 18, t.accent);
    c.text(x + 34, 730, tag, { size: 14 });
    x += w + 8;
  });
  return c;
}
function quote(t) {
  const c = new Card(1280, 150, t);
  bar(c, 110);
  c.text(640, 68, `“${cfg.quote.text}”`, { size: 25, b: true, anchor: 'middle', cls: 'fade', delay: .3 });
  c.text(640, 110, cfg.quote.by, { size: 17, fill: t.sub, anchor: 'middle' });
  return c;
}
function footer(t) {
  const c = new Card(1280, 230, t);
  cfg.signoff.forEach((s, i) => c.text(36, 48 + i * 38, s, { size: 19, b: i === 1 }));
  c.text(36, 134, '$ git push origin main', { size: 22, b: true });
  for (let i = 0; i < 60; i++) c.rect(36 + i * 20.2, 154, 16, t.sq[1 + Math.floor(i / 15)], { cls: 'pop', delay: .5 + i * .07 });
  c.text(36, 206, 'Everything up-to-date', { size: 20, fill: t.sub, cls: 'fade', delay: 4.9 });
  return c;
}

/* ---------- output ---------- */
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const cards = [
  ['header', header, `${cfg.name}, ${cfg.role}`, '100%'],
  ['intro', intro, cfg.intro.join(' '), '100%'],
  ['mission', t => statement(t, 'The mission', cfg.mission), 'Mission: ' + cfg.mission, '49%'],
  ['vision', t => statement(t, 'The vision', cfg.vision), 'Vision: ' + cfg.vision, '49%'],
  ['facts', facts, cfg.facts.map(f => f.join(': ')).join('; '), '100%'],
  ['focus', focus, 'Focus areas: ' + cfg.focus.join(', '), '100%'],
  ['about', about, 'About: ' + cfg.about.map(a => `${a.date}, ${a.message}`).join('; '), '100%'],
  ['stack', stack, 'Stack: ' + Object.values(cfg.stack).flat().join(', '), '100%'],
  ['stats', stats, `${data.commits} commits, ${data.prs} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repositories`, '49%'],
  ['languages', languages, 'Languages: ' + langs.slice(0, 6).map(l => `${l.name} ${pct(l).toFixed(1)}%`).join(', '), '49%'],
  ['radar', radar, 'Radar graph of languages: ' + langs.slice(0, 7).map(l => `${l.name} ${pct(l).toFixed(1)}%`).join(', '), '100%'],
  ['streak', streak, `${data.total} contributions in the past year, longest streak ${streaks().best.length} days`, '100%'],
  ['trophies', trophies, `${data.commits} commits, ${data.total} contributions, ${data.repos} repositories, ${data.followers} followers`, '100%'],
  ['spline-year', t => spline(t, 'Last 12 months', monthly()), 'Contributions and commits over the last 12 months', '100%'],
  ['spline-days', t => spline(t, 'Last 30 days', daily()), 'Daily contributions and commits over the last 30 days', '100%'],
  ['projects', projectsHead, 'Projects', '100%'],
  ...cfg.projects.map(p => ['project-' + slug(p.name), t => project(t, p), `${p.name}: ${p.description}`, '49%', p.url]),
  ...cfg.links.map(l => ['link-' + slug(l.label), t => link(t, l), l.label, '19%', l.url]),
  ['quote', quote, `${cfg.quote.text} ${cfg.quote.by}`, '100%'],
  ['footer', footer, cfg.signoff.join(' ') + ' git push origin main. Everything up-to-date', '100%'],
];
await fs.mkdir('profile/cards', { recursive: true });
let md = '';
for (const [id, draw, alt, width, url] of cards) {
  for (const mode of ['light', 'dark']) {
    const file = `profile/cards/${id}-${mode}.svg`;
    if (id === 'header' && !hadPhoto && (await exists(file))) continue;
    const c = await draw(theme(mode), mode);
    await fs.writeFile(file, await c.svg(alt));
  }
  let html = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${id}-dark.svg"><img src="profile/cards/${id}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
  if (url) html = `<a href="${esc(url)}">${html}</a>`;
  md += html + '\n';
  // blank line ends a row
  const next = cards[cards.findIndex(c => c[0] === id) + 1];
  if (!next || next[3] !== width || width === '100%') md += '\n';
}
const visitor = cfg.visitorBadge ? `<img src="https://komarev.com/ghpvc/?username=${cfg.username}&label=Visitors&color=${cfg.accent.slice(1)}" alt="Profile views">\n<br>\n` : '';
await fs.writeFile('README.md', `<p align="center">\n${visitor}${md.trim().replace(/\n\n/g, '\n<br>\n')}\n</p>\n`);
console.log(`Rendered ${cards.length * 2} cards${data.sample ? ' with sample data' : ''}${hadPhoto ? '' : ' (no photo found, using a silhouette)'}`);
