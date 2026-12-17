import { readFile } from 'node:fs/promises';
import * as si from 'simple-icons';

export const iconKey = (slug) => 'si' + slug[0].toUpperCase() + slug.slice(1);

/** Returns a list of human-readable problems (empty when the config is valid). */
export function configProblems(c) {
  const errs = [];
  const str = (v, path) => { if (typeof v !== 'string' || !v.trim()) errs.push(`${path} must be a non-empty string`); };
  const url = (v, path, schemes) => { if (typeof v !== 'string' || !schemes.some((s) => v.startsWith(s))) errs.push(`${path} must start with ${schemes.join(' or ')} (got ${JSON.stringify(v)})`); };
  ['login', 'fullName', 'role', 'location', 'tagline', 'intro'].forEach((k) => str(c[k], k));
  if (!Array.isArray(c.stack) || !c.stack.length) errs.push('stack must be a non-empty array');
  (c.stack || []).forEach((s, i) => {
    str(s.name, `stack[${i}].name`);
    if (!['core', 'also'].includes(s.tier)) errs.push(`stack[${i}].tier must be "core" or "also"`);
    if (typeof s.icon !== 'string' || !si[iconKey(s.icon)]) errs.push(`stack[${i}].icon "${s.icon}" is not a simple-icons slug`);
  });
  if (!(c.stack || []).some((s) => s.tier === 'core')) errs.push('stack needs at least one "core" item');
  if (!Array.isArray(c.projects) || !c.projects.length) errs.push('projects must be a non-empty array');
  (c.projects || []).forEach((p, i) => {
    ['name', 'description', 'language'].forEach((k) => str(p[k], `projects[${i}].${k}`));
    url(p.url, `projects[${i}].url`, ['https://']);
  });
  if (!Array.isArray(c.links) || !c.links.length) errs.push('links must be a non-empty array');
  (c.links || []).forEach((l, i) => { str(l.label, `links[${i}].label`); url(l.url, `links[${i}].url`, ['https://', 'mailto:']); });
  if (c.openToWork !== undefined && typeof c.openToWork !== 'boolean') errs.push('openToWork must be true or false');
  return errs;
}

export async function loadConfig(path) {
  const cfg = JSON.parse(await readFile(path, 'utf8'));
  const errs = configProblems(cfg);
  if (errs.length) throw new Error('Invalid profile/config.json:\n  - ' + errs.join('\n  - '));
  return cfg;
}
