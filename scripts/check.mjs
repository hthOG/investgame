import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
for (const file of ['dist/index.html', 'dist/style.css', 'dist/app.js', 'dist/engine.js', 'dist/technical.js', 'dist/clock.js', 'dist/favicon.svg']) await access(file);
for (const file of ['dist/app.js', 'dist/engine.js', 'dist/technical.js', 'dist/clock.js', 'server.mjs']) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
const html = await readFile('dist/index.html', 'utf8');
if (!html.includes('lang="zh-Hant"') || !html.includes('SOURCE-07')) throw new Error('Missing language or source-code clue.');
console.log('Static build verified: dist/ is ready to deploy.');
