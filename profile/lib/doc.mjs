// SVG building blocks: fonts (subset + embedded), text measuring/wrapping, and the Doc canvas.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const file = (pkg, name) => require.resolve(`${pkg}/package.json`).replace('package.json', `files/${name}.woff2`);

// fk: masthead blackletter, hd: headlines, bd/bdi: body serif, sn: small sans labels
export const FONTS = {
  fk: { path: file('@fontsource/unifrakturcook', 'unifrakturcook-latin-700-normal'), weight: 700, style: 'normal', fallback: 'Georgia,serif' },
  hd: { path: file('@fontsource/source-serif-4', 'source-serif-4-latin-700-normal'), weight: 700, style: 'normal', fallback: 'Georgia,serif' },
  bd: { path: file('@fontsource/source-serif-4', 'source-serif-4-latin-400-normal'), weight: 400, style: 'normal', fallback: 'Georgia,serif' },
  bdi: { path: file('@fontsource/source-serif-4', 'source-serif-4-latin-400-italic'), weight: 400, style: 'italic', fallback: 'Georgia,serif' },
  sn: { path: file('@fontsource/libre-franklin', 'libre-franklin-latin-600-normal'), weight: 600, style: 'normal', fallback: 'Helvetica,Arial,sans-serif' },
};
export const THEMES = {
  light: { ink: '#121212', muted: '#5A5A5A', hair: '#CFCFCF', paper: '#FFFFFF' },
  dark: { ink: '#E9E9E9', muted: '#9A9A9A', hair: '#3A3A3A', paper: '#0D1117' },
};

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Rough average glyph width (em) per font. Slightly generous on purpose: used to wrap
// text and to fail the build if a line could overflow its card.
const EM = { fk: 0.5, hd: 0.54, bd: 0.46, bdi: 0.44, sn: 0.62 };
const textWidth = (str, f, size, ls = 0) => [...String(str)].length * (size * EM[f] + ls);

export function wrap(s, f, size, width) {
  const max = Math.floor(width / (size * EM[f])), out = [];
  let cur = '';
  for (const w of s.split(' ')) { if ((cur + ' ' + w).trim().length > max) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  return cur ? [...out, cur] : out;
}

const fontCache = {};

export class Doc {
  constructor(w, h, t, desc) {
    Object.assign(this, { w, h, t, desc });
    this.body = [];
    this.warnings = [];
    this.chars = Object.fromEntries(Object.keys(FONTS).map((k) => [k, new Set()]));
  }

  text(x, y, str, { f = 'bd', size = 15, fill = this.t.ink, anchor, ls = 0 } = {}) {
    for (const ch of String(str)) this.chars[f].add(ch);
    const width = textWidth(str, f, size, ls);
    const room = anchor === 'middle' ? 2 * Math.min(x, this.w - x) : anchor === 'end' ? x : this.w - x;
    if (width > room) this.warnings.push(`"${str}" needs ~${Math.round(width)}px but only ${Math.round(room)}px is free (${this.desc.slice(0, 40)})`);
    this.body.push(`<text class="${f}" x="${x}" y="${y}" font-size="${size}" fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}${ls ? ` letter-spacing="${ls}"` : ''}>${esc(str)}</text>`);
  }

  /** small sans caps label */
  label(x, y, str, o = {}) { this.text(x, y, String(str).toUpperCase(), { f: 'sn', size: 10.5, ls: 1.4, ...o }); }
  rect(x, y, w, h, fill = this.t.ink) { this.body.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`); }
  hr(y, h = 1, fill) { this.rect(0, y, this.w, h, fill); }
  raw(s) { this.body.push(s); }

  async finish() {
    let css = '';
    for (const [k, f] of Object.entries(FONTS)) {
      if (!this.chars[k].size) continue;
      fontCache[k] ??= await readFile(f.path);
      const buf = await subsetFont(fontCache[k], [...this.chars[k]].join(''), { targetFormat: 'woff2' });
      css += `@font-face{font-family:${k};font-weight:${f.weight};font-style:${f.style};src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2')}`;
      css += `.${k}{font-family:${k},${f.fallback};font-weight:${f.weight};font-style:${f.style}}`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.desc)}"><title>${esc(this.desc)}</title><style>${css}</style>${this.body.join('')}</svg>\n`;
  }
}
