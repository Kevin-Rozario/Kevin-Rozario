// Reads my public GitHub numbers (one GraphQL request) and saves profile/data/github.json.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping fetch. Cards are drawn without the numbers box.');
  process.exit(0);
}
const { login } = JSON.parse(await readFile(join(here, 'config.json'), 'utf8'));

/** POST a GraphQL query with a timeout and retries (network errors, 429 and 5xx). */
async function gql(query, variables, attempts = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(20_000),
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`GitHub API ${res.status}`);
      const json = await res.json();
      if (!res.ok || json.errors) throw Object.assign(new Error(res.ok ? JSON.stringify(json.errors) : `GitHub API ${res.status}: ${json.message}`), { fatal: true });
      return json.data;
    } catch (err) {
      if (err.fatal || i >= attempts) throw err;
      const wait = 1000 * 2 ** (i - 1);
      console.warn(`Attempt ${i} failed (${err.message}); retrying in ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

try {
  // Learn when the account was created, then ask for every year's commits in a single aliased query.
  const { user: u0 } = await gql('query($l:String!){user(login:$l){createdAt}}', { l: login });
  const now = new Date();
  const years = [];
  for (let y = new Date(u0.createdAt).getUTCFullYear(); y <= now.getUTCFullYear(); y++) years.push(y);
  const yearFields = years.map((y) => {
    const to = y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`;
    return `y${y}: contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${to}"){totalCommitContributions}`;
  }).join('\n');
  const yearAgo = new Date(now.getTime() - 365 * 864e5).toISOString();
  const { user } = await gql(
    `query($l:String!){user(login:$l){
      repositories(ownerAffiliations:OWNER,isFork:false){totalCount}
      past:contributionsCollection(from:"${yearAgo}",to:"${now.toISOString()}"){contributionCalendar{totalContributions}}
      ${yearFields}}}`,
    { l: login },
  );
  const commits = years.reduce((s, y) => s + user[`y${y}`].totalCommitContributions, 0);
  const data = {
    login,
    stats: { commits, repos: user.repositories.totalCount },
    contributions: user.past.contributionCalendar.totalContributions,
  };
  for (const [k, v] of [['commits', data.stats.commits], ['repos', data.stats.repos], ['contributions', data.contributions]]) {
    if (!Number.isInteger(v) || v < 0) throw new Error(`Unexpected value for ${k}: ${v}`);
  }
  await mkdir(join(here, 'data'), { recursive: true });
  const tmp = join(here, 'data', 'github.json.tmp');
  await writeFile(tmp, JSON.stringify(data));
  await rename(tmp, join(here, 'data', 'github.json')); // never leave a half-written file
  console.log(`Saved profile/data/github.json: ${commits} commits, ${data.stats.repos} repos, ${data.contributions} contributions.`);
} catch (err) {
  console.error('Fetch failed:', err.message);
  process.exit(1);
}
