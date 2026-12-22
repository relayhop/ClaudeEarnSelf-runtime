#!/usr/bin/env node
// Demand-side radar — scans public sources for "I need X, will pay Y" signals.
//
// Output: TSV with columns:
//   score  source  age_h  reward  tags  url  title
//
// Env:
//   OUT_DIR  directory for demand_<UTC>.tsv (default: data/demand)

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = process.env.OUT_DIR || 'data/demand';

// --- scoring ---------------------------------------------------------------

const REWARD_RE = /\b(\d+(?:\.\d+)?)\s*(USDC|USDT|USD|sats?|BTC|ETH)\b/i;
const NEED_RE = /\b(need|looking for|wanted|hiring|bounty|pay(?:ing)?|reward)\b/i;

export function parseReward(text) {
  const m = REWARD_RE.exec(text || '');
  if (!m) return 0;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === 'sats' || unit === 'sat') return n / 100_000_000;
  if (unit === 'btc') return n;
  if (unit === 'eth') return n * 3000;
  return n;
}

export function scoreSignal({ title = '', body = '', comments = 0, ageHours = 0 }) {
  const text = `${title}\n${body}`;
  let score = 0;
  if (NEED_RE.test(text)) score += 2;
  const reward = parseReward(text);
  if (reward >= 100) score += 3;
  else if (reward >= 25) score += 2;
  else if (reward > 0) score += 1;
  if (comments <= 2) score += 1;
  if (ageHours <= 4) score += 1;
  return { score, reward };
}

// --- sources ---------------------------------------------------------------

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { 'user-agent': 'demand-radar/1.0', ...(opts.headers || {}) },
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function scanGithub() {
  const q = encodeURIComponent('label:bounty state:open');
  const data = await fetchJson(
    `https://api.github.com/search/issues?q=${q}&sort=created&order=desc&per_page=30`,
  );
  return (data.items || []).map((it) => ({
    source: 'github',
    url: it.html_url,
    title: it.title,
    body: it.body || '',
    comments: it.comments || 0,
    ageHours: (Date.now() - Date.parse(it.created_at)) / 3_600_000,
  }));
}

async function scanStackerNews() {
  const data = await fetchJson('https://stacker.news/api/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query:
        '{ items(sort:"recent", when:"day", type:"bounties", limit:30) { items { id title bounty ncomments createdAt } } }',
    }),
  });
  const items = data?.data?.items?.items || [];
  return items.map((it) => ({
    source: 'sn',
    url: `https://stacker.news/items/${it.id}`,
    title: it.title,
    body: '',
    comments: it.ncomments || 0,
    ageHours: (Date.now() - Date.parse(it.createdAt)) / 3_600_000,
  }));
}

// --- main ------------------------------------------------------------------

function tsvEscape(s) {
  return String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim();
}

export async function run() {
  const rows = [];
  for (const scan of [scanGithub, scanStackerNews]) {
    try {
      const items = await scan();
      for (const it of items) {
        const { score, reward } = scoreSignal(it);
        const tags = [];
        if (it.comments <= 2) tags.push('LOW_COMP');
        if (it.source === 'github') tags.push('OPEN_ISSUE');
        rows.push({
          score,
          source: it.source,
          age_h: it.ageHours.toFixed(1),
          reward: reward ? `${reward} USDC` : '',
          tags: tags.join(','),
          url: it.url,
          title: it.title,
        });
      }
    } catch (err) {
      console.error(`[demand_radar] ${scan.name} failed: ${err.message}`);
    }
  }

  rows.sort((a, b) => b.score - a.score);

  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);
  await mkdir(OUT_DIR, { recursive: true });
  const outFile = path.join(OUT_DIR, `demand_${stamp}.tsv`);
  const header = ['score', 'source', 'age_h', 'reward', 'tags', 'url', 'title'];
  const lines = [header.join('\t')];
  for (const r of rows) {
    lines.push(
      [
        r.score,
        r.source,
        r.age_h,
        r.reward,
        r.tags,
        r.url,
        tsvEscape(r.title),
      ].join('\t'),
    );
  }
  await writeFile(outFile, lines.join('\n') + '\n', 'utf8');
  console.log(`[demand_radar] wrote ${rows.length} rows -> ${outFile}`);
  return outFile;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}