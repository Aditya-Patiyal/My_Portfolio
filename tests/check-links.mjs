// Link check for index.html: every local file it references must exist and
// every external link must answer without a 4xx/5xx. Catches links to deleted
// repos or sites (fault report PF-01).
//
// Run: node tests/check-links.mjs        (needs Node 18+ and a network)
// LinkedIn answers bots with 999; that is bot blocking, not a broken link.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const refs = [...new Set([...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]))];

const BOT_BLOCKED = new Set([999]);
const failures = [];

for (const ref of refs) {
  if (ref.startsWith('#') || ref.startsWith('mailto:')) continue;
  if (ref.startsWith('javascript:')) {
    failures.push(`${ref} (a link that does nothing)`);
    continue;
  }
  if (!/^https?:/.test(ref)) {
    const file = path.join(root, ref.split(/[?#]/)[0]);
    if (!fs.existsSync(file)) failures.push(`${ref} (missing local file)`);
    continue;
  }
  let status;
  try {
    const res = await fetch(ref, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (portfolio link check)' } });
    status = res.status;
  } catch (e) {
    status = `network error ${e.cause?.code ?? e.message}`;
  }
  const ok = typeof status === 'number' && (status < 400 || BOT_BLOCKED.has(status));
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${status} ${ref}`);
  if (!ok) failures.push(`${ref} (${status})`);
}

if (failures.length) {
  console.error(`\n${failures.length} broken link(s):\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log('\nAll links OK');
