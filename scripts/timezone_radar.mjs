import fs from 'fs';
import path from 'path';

/**
 * Timezone Radar Script
 * Fetches fresh, low-competition bounties from Stacker News and GitHub.
 * Implements state-keeping to avoid duplicate notifications.
 */

async function fetchSNBounties() {
  const query = `
    {
      items(sort: "recent", when: "day", type: "bounties", limit: 30) {
        items {
          id
          title
          bounty
          bountyPaidTo
          ncomments
          createdAt
          user { name }
        }
      }
    }
  `;
  try {
    const res = await fetch('https://stacker.news/api/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json.data?.items?.items || []).filter(i => !i.bountyPaidTo).map(i => ({
      status: i.ncomments === 0 ? 'FRESH_LOW_COMP' : 'OPEN_BOUNTY',
      source: 'stackernews',
      score: ((i.bounty || 0) / 1000).toFixed(1),
      comments: i.ncomments || 0,
      age: Math.floor((new Date() - new Date(i.createdAt)) / 3600000),
      url: `https://stacker.news/items/${i.id}`,
      title: i.title
    }));
  } catch (e) {
    console.error('SN fetch failed', e);
    return [];
  }
}

async function fetchGitHubBounties(repo) {
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&labels=bounty`, {
      headers: { 'User-Agent': 'ClaudeEarnSelf-runtime' }
    });
    if (!res.ok) return [];
    const issues = await res.json();
    return issues.map(i => ({
      status: i.comments === 0 ? 'FRESH_LOW_COMP' : 'OPEN_BOUNTY',
      source: 'github',
      score: '0.0',
      comments: i.comments,
      age: Math.floor((new Date() - new Date(i.created_at)) / 3600000),
      url: i.html_url,
      title: i.title
    }));
  } catch (e) {
    console.error(`GitHub fetch failed for ${repo}`, e);
    return [];
  }
}

async function main() {
  const outDir = process.env.OUT_DIR || 'data/timezone';
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const force = process.argv.includes('--force');
  const stateFile = path.join(outDir, 'state.json');
  let seenUrls = new Set();
  if (fs.existsSync(stateFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      seenUrls = new Set(data.seenUrls || []);
    } catch (e) {
      console.error('Failed to load state', e);
    }
  }

  const sn = await fetchSNBounties();
  const gh = await fetchGitHubBounties('siccfo/sic-escrow');
  
  const all = [...sn, ...gh];
  const newItems = force ? all : all.filter(item => !seenUrls.has(item.url));
  
  if (newItems.length > 0) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const outFile = path.join(outDir, `tz_${timestamp}.tsv`);
    
    const tsv = newItems.map(o => 
      `${o.status}\t${o.source}\t${o.score}\t${o.comments}\t${o.age}\t${o.url}\t${o.title}`
    ).join('\n');
    
    fs.writeFileSync(outFile, tsv);
    console.log(`Saved ${newItems.length} new opportunities to ${outFile}`);

    // Update state
    newItems.forEach(item => seenUrls.add(item.url));
    fs.writeFileSync(stateFile, JSON.stringify({ seenUrls: Array.from(seenUrls) }, null, 2));
  } else {
    console.log('No new opportunities found.');
  }
}

main();