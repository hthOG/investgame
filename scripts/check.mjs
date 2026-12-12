import path from 'node:path';
import { readFile, access, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
for (const file of [
  'dist/index.html',
  'dist/style.css',
  'dist/editorial.css',
  'dist/favicon.svg',
  'drizzle/0000_classrooms.sql',
])
  await access(file);

const checked = new Set();
async function checkSource(file) {
  if (checked.has(file)) return;
  checked.add(file);
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  // Check every relative import, even when the newly added module is not in a manual list.
  const source = await readFile(file, 'utf8');
  for (const [, specifier] of source.matchAll(/^import\s+(?:[^'";]+?\s+from\s+)?['"](\.[^'"]+)['"]/gm)) {
    await checkSource(path.join(path.dirname(file), specifier));
  }
}
await checkSource('dist/app.js');
await checkSource('server.mjs');
for (const dir of ['dist', 'worker', 'scripts']) {
  for (const name of await readdir(dir)) {
    if (/\.m?js$/.test(name)) await checkSource(path.join(dir, name));
  }
}
const html = await readFile('dist/index.html', 'utf8');
if (!html.includes('lang="zh-Hant"') || !html.includes('SOURCE-07'))
  throw new Error('Missing language or source-code clue.');
console.log(`Verified ${checked.size} modules, browser assets and migration sources.`);
