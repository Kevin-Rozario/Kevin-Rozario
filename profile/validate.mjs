// Checks: node profile/validate.mjs [config|output]   (default: both)
//   config : profile/config.json is complete and every icon exists
//   output : every SVG is valid and safe, and README.md only points at files that exist
import { readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configProblems } from './lib/config.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const mode = process.argv[2] || 'all';
const problems = [];

if (mode === 'all' || mode === 'config') {
  const errs = configProblems(JSON.parse(await readFile(join(here, 'config.json'), 'utf8')));
  errs.forEach((e) => problems.push(`config: ${e}`));
  console.log(errs.length ? `config: ${errs.length} problem(s)` : 'config: ok');
}

if (mode === 'all' || mode === 'output') {
  const dir = join(here, 'cards');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.svg')).sort();
  let xmllint = true;
  for (const f of files) {
    const svg = await readFile(join(dir, f), 'utf8');
    const bad = (m) => problems.push(`${f}: ${m}`);
    if (xmllint) {
      try { execFileSync('xmllint', ['--noout', join(dir, f)], { stdio: 'pipe' }); } catch (e) {
        if (e.code === 'ENOENT') { xmllint = false; console.warn('xmllint not found: skipping XML parse check'); } else bad('not valid XML: ' + String(e.stderr).split('\n')[0]);
      }
    }
    if (!/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg) || !svg.trimEnd().endsWith('</svg>')) bad('not a complete <svg> document');
    if (/<script|<foreignObject|\son\w+=/i.test(svg)) bad('contains script or event handlers');
    if (/(href|src)=["']https?:|url\(["']?https?:|@import/i.test(svg)) bad('references an external file');
    if (!/<title>[^<]+<\/title>/.test(svg) || !/aria-label="[^"]+"/.test(svg)) bad('missing title or aria-label');
    if (!/font\/woff2;base64,/.test(svg)) bad('font is not embedded');
  }
  const readme = await readFile(join(root, 'README.md'), 'utf8');
  for (const m of readme.matchAll(/<img\b[^>]*>/g)) if (!/\balt="[^"]+"/.test(m[0])) problems.push('README.md: image without alt text');
  const refs = new Set([...readme.matchAll(/(?:src|srcset)="(profile\/cards\/[^"]+)"/g)].map((m) => m[1].replace('profile/cards/', '')));
  const have = new Set(files);
  for (const r of refs) if (!have.has(r)) problems.push(`README.md: references missing card ${r}`);
  for (const f of files) if (!refs.has(f)) problems.push(`${f}: card is not used by README.md`);
  console.log(`output: ${files.length} SVGs, ${refs.size} README references checked`);
}

if (problems.length) { console.error('\nFAILED:\n  - ' + problems.join('\n  - ')); process.exit(1); }
console.log('All checks passed.');
