// Newspaper-style profile: draws every block (light + dark) into profile/cards/ and writes README.md.
// Set REQUIRE_DATA=1 (CI does) to fail instead of drawing cards without the fetched numbers.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';
import { Doc, THEMES, esc, wrap } from './lib/doc.mjs';
import { loadConfig, iconKey } from './lib/config.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const cfg = await loadConfig(join(here, 'config.json')).catch((e) => { console.error(e.message); process.exit(1); });
let data = null;
try { data = JSON.parse(await readFile(join(here, 'data', 'github.json'), 'utf8')); } catch {}
const validData = (d) => [d?.stats?.commits, d?.stats?.repos, d?.contributions].every((v) => Number.isInteger(v) && v >= 0);
if (data && !validData(data)) {
  console.warn('profile/data/github.json has an unexpected shape (re-run the fetch). Ignoring it.');
  data = null;
}
if (!data && process.env.REQUIRE_DATA) {
  console.error('REQUIRE_DATA is set but profile/data/github.json is missing. Refusing to draw cards without real numbers.');
  process.exit(1);
}

const W = 880, HALF = 436;
const blocks = [];
const add = (name, alt, build, href, w = '100%') => blocks.push({ name, alt, build, href, w });

// 1. Masthead
add('masthead', `${cfg.fullName}. ${cfg.role}, ${cfg.location}`, (t) => {
  const d = new Doc(W, 156, t, `${cfg.fullName}. ${cfg.role}, ${cfg.location}`);
  d.label(0, 16, 'Vol. I · No. 1');
  d.label(W / 2, 16, `${cfg.location.split(',')[0]} Edition`, { anchor: 'middle' });
  if (cfg.openToWork) {
    // inverted pill: easy to spot at first glance
    d.rect(W - 112, 0, 112, 20, t.ink);
    d.label(W - 56, 14, 'Open to work', { anchor: 'middle', fill: t.paper, size: 9.5 });
  } else d.label(W, 16, 'Est. 2024', { anchor: 'end' });
  d.hr(26);
  d.text(W / 2, 90, cfg.fullName, { f: 'fk', size: 58, anchor: 'middle' });
  d.hr(108, 3); d.hr(114, 1);
  d.label(0, 138, cfg.location);
  d.label(W / 2, 138, cfg.role, { anchor: 'middle' });
  d.label(W, 138, `github.com/${cfg.login}`, { anchor: 'end' });
  d.hr(150);
  return d;
});

// 2. Lead story + sidebar
add('lead', `${cfg.tagline}. ${cfg.intro}`, (t) => {
  const head = wrap(cap1(cfg.tagline), 'hd', 32, 380), deck = wrap(cfg.intro, 'bdi', 16, 540);
  const d = new Doc(W, 280, t, `${cfg.tagline}. ${cfg.intro}`);
  d.label(0, 40, `${cfg.role} · ${cfg.location}`, { fill: t.muted });
  head.forEach((l, i) => d.text(0, 84 + i * 40, l, { f: 'hd', size: 32 }));
  const y = 84 + head.length * 40 + 8;
  deck.forEach((l, i) => d.text(0, y + i * 26, l, { f: 'bdi', size: 16, fill: t.muted }));
  d.label(0, y + deck.length * 26 + 24, `By ${cfg.fullName}`);
  d.rect(600, 24, 1, 250, t.hair);
  const X = 640;
  if (data) {
    const fmt = (v) => v.toLocaleString('en-US');
    d.label(X, 40, 'By the numbers');
    d.rect(X, 52, W - X, 1);
    [[data.stats.commits, 'Commits'], [data.stats.repos, 'Repositories'], [data.contributions, 'Contributions, past year']].forEach(([v, l], i) => {
      const y0 = 100 + i * 70;
      d.text(X, y0, fmt(v), { f: 'hd', size: 34 });
      d.label(X, y0 + 22, l, { fill: t.muted, size: 9.5 });
      if (i < 2) d.rect(X, y0 + 38, W - X, 1, t.hair);
    });
  } else {
    d.label(X, 40, 'In this issue');
    d.rect(X, 52, W - X, 1);
    cfg.projects.forEach((p, i) => { d.text(X, 90 + i * 52, p.name, { f: 'hd', size: 20 }); d.label(X, 110 + i * 52, p.language, { fill: t.muted, size: 9.5 }); });
  }
  return d;
});
function cap1(s) { return s[0].toUpperCase() + s.slice(1); }

// 3. Section header
function section(name, title) {
  add(name, title, (t) => {
    const d = new Doc(W, 44, t, title);
    d.hr(8, 3);
    d.label(0, 32, title, { size: 12 });
    d.hr(43);
    return d;
  });
}

// 4. Stories (two columns)
function story(name, kicker, title, summary, cta, href, left) {
  add(name, `${title}: ${summary}`, (t) => {
    const lines = wrap(summary, 'bd', 14, HALF - 24 - 40);
    const yb = 82 + lines.length * 21 + 14;
    const d = new Doc(HALF, yb + 26, t, `${title}: ${summary}`);
    const x = left ? 0 : 28;
    d.label(x, 20, kicker, { fill: t.muted, size: 9.5 });
    d.text(x, 52, title, { f: 'hd', size: 20 });
    lines.forEach((l, k) => d.text(x, 82 + k * 21, l, { f: 'bd', size: 14, fill: t.ink }));
    d.label(x, yb, cta, { size: 9.5 });
    d.rect(x, yb + 5, cta.length * 7.6, 1);
    if (left) d.rect(HALF - 1, 14, 1, d.h - 28, t.hair);
    return d;
  }, href, '49.9%');
  blocks[blocks.length - 1].left = left;
}
section('sec-projects', 'Projects');
cfg.projects.forEach((p, i) => story(`project-${i}`, p.language, p.name, p.description, p.cta || 'Read the story', p.url, i % 2 === 0));

// 5. Stack: core (large) and also used (small)
section('sec-stack', 'Stack');
const stackAlt = 'Stack. Core: ' + cfg.stack.filter((s) => s.tier === 'core').map((s) => s.name).join(', ') + '. Also used: ' + cfg.stack.filter((s) => s.tier !== 'core').map((s) => s.name).join(', ');
add('stack', stackAlt, (t) => {
  const core = cfg.stack.filter((s) => s.tier === 'core'), also = cfg.stack.filter((s) => s.tier !== 'core');
  const d = new Doc(W, 186, t, stackAlt);
  const ic = (it, cx, y, size, fill) => {
    const icon = si[iconKey(it.icon)];
    d.raw(`<g transform="translate(${cx - size / 2} ${y}) scale(${size / 24})"><path fill="${fill}" d="${icon.path}"/></g>`);
  };
  const X0 = 150, row = (items, y, size, fill, ns, nf) => items.forEach((it, i) => {
    const step = (W - X0) / items.length, cx = X0 + step * i + step / 2;
    ic(it, cx, y, size, fill);
    d.text(cx, y + size + 22, it.name, { f: ns, size: nf, anchor: 'middle', fill: ns === 'sn' ? t.muted : t.ink });
  });
  d.label(0, 56, 'Core', { size: 10 });
  row(core, 24, 36, t.ink, 'hd', 14);
  d.rect(0, 112, W, 1, t.hair);
  d.label(0, 160, 'Also used', { size: 10, fill: t.muted });
  row(also, 132, 24, t.muted, 'sn', 9);
  return d;
});

// 6. Contact
section('sec-contact', 'Contact');
const contacts = cfg.links.map((l) => ({ ...l, summary: l.handle || 'Open a conversation.', cta: `Visit ${l.label}` }));
contacts.forEach((l, i) => story(`contact-${i}`, 'Find me on', l.label, l.summary, l.cta, l.url, i % 2 === 0));

// 7. Footer
add('footer', `${cfg.fullName}, ${cfg.location}`, (t) => {
  const d = new Doc(W, 56, t, `${cfg.fullName}, ${cfg.location}`);
  d.hr(10, 1); d.hr(14, 3);
  d.label(W / 2, 44, `${cfg.fullName} · ${cfg.location.split(',')[0]} Edition · ${new Date().getFullYear()}`, { anchor: 'middle', fill: t.muted });
  return d;
});

const out = join(here, 'cards');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const warnings = [];
for (const [mode, t] of Object.entries(THEMES)) {
  for (const b of blocks) {
    const doc = b.build(t);
    warnings.push(...doc.warnings.map((w) => `${b.name}-${mode}: ${w}`));
    await writeFile(join(out, `${b.name}-${mode}.svg`), await doc.finish());
  }
}
if (warnings.length) {
  console.error('Text would overflow its card:\n  - ' + [...new Set(warnings)].join('\n  - '));
  process.exit(1);
}

// Side-by-side cards are glued together (no whitespace) and sized to 49.9% each: any gap or a 99%+ total
// makes narrow screens (phones) wrap them into a staggered single column.
const html = (base) => blocks.map((b) => {
  const alt = esc(b.alt);
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="${base}${b.name}-dark.svg"><img src="${base}${b.name}-light.svg" alt="${alt}" width="${b.w}"></picture>`;
  return b.href ? `<a href="${esc(b.href)}">${img}</a>` : img;
}).reduce((acc, cur, i) => {
  const glue = blocks[i].w !== '100%' && blocks[i - 1]?.w !== '100%' && blocks[i - 1] && blocks[i].left === false;
  return acc + (i === 0 ? '' : glue ? '' : '\n') + cur;
}, '');
await writeFile(join(root, 'README.md'), `<p align="center">\n${html('profile/cards/')}\n</p>\n`);
console.log(`Rendered ${blocks.length * 2} SVGs and README.md${data ? '' : ' (no fetched data: sidebar shows the issue index)'}`);
