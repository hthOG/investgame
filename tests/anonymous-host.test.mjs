import test from 'node:test';
import assert from 'node:assert/strict';
import { localDatabase } from '../scripts/local-database.mjs';
import { ClassroomStore } from '../worker/store.js';
import { ClassroomService, handleClassroomRequest } from '../worker/classroom.js';
import { ClassroomClient } from '../dist/classroom-client.js';
const key = () => [...crypto.getRandomValues(new Uint8Array(32))].map(v => v.toString(16).padStart(2, '0')).join('');
function setup(t) {
  const db = localDatabase(); t.after(() => db.close());
  const api = (path, host, body, extra = {}) => handleClassroomRequest(new Request('https://game.test' + path, { method: body ? 'POST' : 'GET', headers: { ...(host ? { 'X-Room-Host-Key': host } : {}), ...(body ? { 'Content-Type': 'application/json', Origin: 'https://game.test' } : {}), ...extra }, ...(body ? { body: JSON.stringify(body) } : {}) }), db, () => 100000);
  return { db, api };
}
test('anonymous visitors can create, list, open and control rooms without an account', async t => {
  const { api } = setup(t), host = key();
  assert.deepEqual(await (await api('/api/session')).json(), { hostingEnabled: true, loginRequired: false });
  const response = await api('/api/classrooms', host, { name: '免登入房間' }); assert.equal(response.status, 201);
  const room = (await response.json()).room;
  assert.ok((await (await api('/api/classrooms', host)).json()).rooms.some(r => r.code === room.code));
  assert.equal((await api(`/api/classrooms/${room.code}/teacher`, host)).status, 200);
  const started = await api(`/api/classrooms/${room.code}/control`, host, { command: 'start', requestId: crypto.randomUUID(), expectedDay: 0 }); assert.equal(started.status, 200); assert.equal((await started.json()).room.status, 'active');
  const advanced = await api(`/api/classrooms/${room.code}/control`, host, { command: 'next', requestId: crypto.randomUUID(), expectedDay: 0 }); assert.equal((await advanced.json()).room.day, 1);
});
test('room codes, other hosts and student credentials do not grant organizer control', async t => {
  const { api } = setup(t), host = key(), other = key();
  const { room } = await (await api('/api/classrooms', host, { name: '主辦房間' })).json();
  assert.deepEqual((await (await api('/api/classrooms', other)).json()).rooms, []);
  assert.equal((await api(`/api/classrooms/${room.code}/teacher`, other)).status, 403);
  assert.equal((await api(`/api/classrooms/${room.code}/teacher`)).status, 403);
  const student = { id: crypto.randomUUID(), name: '01', secret: key() };
  assert.equal((await api(`/api/classrooms/${room.code}/join`, other, student)).status, 201);
  const hijack = await api(`/api/classrooms/${room.code}/control`, other, { command: 'start', requestId: crypto.randomUUID(), expectedDay: 0 }, { Authorization: `Bearer ${student.secret}` }); assert.equal(hijack.status, 403);
  assert.equal((await api(`/api/classrooms/${room.code}/players/${student.id}`, other, undefined, { Authorization: `Bearer ${student.secret}` })).status, 200);
});
test('the previous room owner can adopt an existing room and later open it without sign-in', async t => {
  const { db, api } = setup(t), host = key(), service = new ClassroomService(new ClassroomStore(db), () => 100000);
  const old = await service.create('legacy-owner', '既有班級');
  assert.equal((await api(`/api/classrooms/${old.code}/teacher`, host, undefined, { 'oai-authenticated-user-id': 'other' })).status, 403);
  const adopted = await api(`/api/classrooms/${old.code}/teacher`, host, undefined, { 'oai-authenticated-user-id': 'legacy-owner' }); assert.equal(adopted.status, 200);
  assert.equal((await api(`/api/classrooms/${old.code}/teacher`, host)).status, 200);
  assert.ok((await (await api('/api/classrooms', host)).json()).rooms.some(r => r.code === old.code));
  assert.equal((await service.store.room(old.code)).seed, old.seed);
  assert.notEqual((await service.store.room(old.code)).ownerId, 'legacy-owner');
});
test('organizer control is restored from browser storage without an account', () => {
  const previous = globalThis.localStorage, data = new Map();
  globalThis.localStorage = { getItem: k => data.get(k) || null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  try { const options = { onUpdate() {}, onStatus() {} }, a = new ClassroomClient(options), b = new ClassroomClient(options); assert.match(a.hostSecret, /^[0-9a-f]{64}$/); assert.equal(a.hostSecret, b.hostSecret); }
  finally { if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous; }
});
