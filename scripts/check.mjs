import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
for (const file of ['dist/index.html', 'dist/style.css', 'dist/editorial.css', 'dist/app.js', 'dist/engine.js', 'dist/fundamentals.js', 'dist/scenarios.js', 'dist/competition.js', 'dist/reports-ui.js', 'dist/technical.js', 'dist/clock.js', 'dist/classroom-client.js', 'dist/classroom-ui.js', 'dist/favicon.svg', 'drizzle/0000_classrooms.sql']) await access(file);
for (const file of ['dist/app.js', 'dist/engine.js', 'dist/fundamentals.js', 'dist/scenarios.js', 'dist/competition.js', 'dist/reports-ui.js', 'dist/technical.js', 'dist/clock.js', 'dist/classroom-client.js', 'dist/classroom-ui.js', 'worker/classroom.js', 'worker/store.js', 'worker/index.js', 'server.mjs']) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
const html = await readFile('dist/index.html', 'utf8');
if (!html.includes('lang="zh-Hant"') || !html.includes('SOURCE-07')) throw new Error('Missing language or source-code clue.');
console.log('Browser assets, classroom server and migration sources verified.');
