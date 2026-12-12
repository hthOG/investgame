import { spectatorSnapshot, visibleGame, roomSnapshot, memberSnapshot } from './classroom-views.js';
import { createGame, advanceDay, trade, bank, cancelDeposit, unlock } from '../dist/engine.js';
import { DAY_DURATION_MS } from '../dist/clock.js';
import { ClassroomStore } from './store.js';

const MAX_REVISION_ATTEMPTS = 8;
const REQUEST_HISTORY_LIMIT = 50;
export class ClassroomError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = (message, status) => {
  throw new ClassroomError(message, status);
};
const uid = (request) => request.headers.get('oai-authenticated-user-id');
const ownerIds = (owner) =>
  typeof owner === 'string' ? [owner] : [owner?.id, owner?.legacyId].filter(Boolean);
const ownerKey = (owner) => ownerIds(owner)[0];
const owns = (owner, room) => ownerIds(owner).includes(room.ownerId);
const uuid = (value) => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);
function name(value, length = 30) {
  const text = typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  if (!text || text.length > length || /[\u0000-\u001f]/.test(text))
    fail(`請輸入 1–${length} 字的名稱。`);
  return text;
}
export async function tokenHash(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
async function requestOwner(request) {
  const key = request.headers.get('x-room-host-key');
  return {
    id: /^[0-9a-f]{64}$/.test(key || '') ? `host:${await tokenHash(key)}` : null,
    legacyId: uid(request),
  };
}
function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(6))]
    .map((v) => alphabet[v % alphabet.length])
    .join('');
}
// 維持原本公開的匯出名稱。
export const publicRoom = roomSnapshot;
export const studentSummary = memberSnapshot;

// 手動換日和自動倒數共用結算規則。手動換日若原本暫停，仍維持暫停。
function advanceRoom(room, now) {
  advanceDay(room.game);
  room.remainingMs = DAY_DURATION_MS;
  if (room.game.finished) room.status = 'finished';
  else if (room.game.day % 20 === 0) room.status = 'paused';
  room.nextAt = room.status === 'active' ? now + DAY_DURATION_MS : null;
}

function applyPlayerAction(game, action) {
  try {
    if (action.type === 'trade') trade(game, action.stock, action.side, action.qty);
    else if (action.type === 'bank') bank(game, action.action, action.amount, action.term);
    else if (action.type === 'cancel') cancelDeposit(game, action.depositId);
    else if (action.type === 'clue') unlock(game, action.key);
    else fail('不支援這個學生操作。', 403);
  } catch (e) {
    if (e instanceof ClassroomError) throw e;
    fail(e.message);
  }
}

export class ClassroomService {
  constructor(store, now = () => Date.now()) {
    this.store = store;
    this.now = now;
  }
  async ownedRoom(code, owner) {
    for (let attempt = 0; attempt < MAX_REVISION_ATTEMPTS; attempt++) {
      const room = await this.store.room(code);
      if (!room) fail('找不到房間。', 404);
      if (!owns(owner, room)) fail('只有建立房間的主辦者可以管理。', 403);
      // Existing account-owned rooms transfer only after that same owner proves access.
      if (
        typeof owner !== 'string' &&
        owner.id &&
        owner.legacyId === room.ownerId &&
        room.ownerId !== owner.id
      ) {
        const previous = room.ownerId;
        room.ownerId = owner.id;
        if (!(await this.store.adoptRoom(room, previous))) continue;
        room.revision++;
      }
      return room;
    }
    fail('房間更新中，請稍後重試。', 503);
  }
  async list(owner) {
    const groups = await Promise.all(ownerIds(owner).map((id) => this.store.rooms(id)));
    return [...new Map(groups.flat().map((room) => [room.code, room])).values()].sort(
      (a, b) => b.createdAt - a.createdAt,
    );
  }
  async create(owner, title) {
    if (!ownerKey(owner)) fail('無法準備房間，請重新整理頁面。', 400);
    const now = this.now(),
      seed = crypto.getRandomValues(new Uint32Array(1))[0];
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      if (await this.store.room(code)) continue;
      return this.store.insertRoom({
        code,
        ownerId: ownerKey(owner),
        name: name(title, 60),
        seed,
        game: createGame(seed),
        status: 'waiting',
        nextAt: null,
        remainingMs: DAY_DURATION_MS,
        commands: [],
        createdAt: now,
        revision: 0,
      });
    }
    fail('無法建立班級，請稍後再試。', 503);
  }
  async currentRoom(code) {
    for (let attempt = 0; attempt < MAX_REVISION_ATTEMPTS; attempt++) {
      const room = await this.store.room(code);
      if (!room) fail('找不到班級，請確認代碼。', 404);
      const now = this.now();
      if (room.status !== 'active' || now < room.nextAt) return room;
      advanceRoom(room, now);
      if (await this.store.saveRoom(room)) return { ...room, revision: room.revision + 1 };
    }
    fail('班級更新中，請重試。', 503);
  }
  async control(code, owner, { command, requestId, expectedDay }) {
    await this.ownedRoom(code, owner);
    if (!uuid(requestId) || !['start', 'pause', 'next'].includes(command)) fail('控制指令無效。');
    for (let attempt = 0; attempt < MAX_REVISION_ATTEMPTS; attempt++) {
      const room = await this.currentRoom(code);
      if (!owns(owner, room)) fail('只有建立房間的主辦者可以控制進度。', 403);
      if (room.commands.includes(requestId)) return room;
      if (room.status === 'finished') fail('課程已完成。', 409);
      const now = this.now();
      if (command === 'start') {
        if (room.status !== 'active') {
          room.status = 'active';
          room.nextAt = now + Math.max(1, room.remainingMs);
        }
      }
      if (command === 'pause') {
        if (room.status === 'active') room.remainingMs = Math.max(1, room.nextAt - now);
        room.status = room.status === 'waiting' ? 'waiting' : 'paused';
        room.nextAt = null;
      }
      if (command === 'next') {
        if (room.status === 'waiting') fail('請先開始課程。', 409);
        if (expectedDay !== room.game.day) fail('交易日已更新，請重新確認。', 409);
        advanceRoom(room, now);
      }
      room.commands = [...room.commands.slice(1 - REQUEST_HISTORY_LIMIT), requestId];
      if (await this.store.saveRoom(room)) return { ...room, revision: room.revision + 1 };
    }
    fail('班級更新中，請重試。', 503);
  }
  async join(code, input) {
    const room = await this.currentRoom(code);
    if (room.status === 'finished') fail('這個班級已結束。', 409);
    if (!uuid(input.id) || !/^[0-9a-f]{64}$/.test(input.secret || '')) fail('加入憑證無效。');
    const hash = await tokenHash(input.secret),
      existing = await this.store.member(code, input.id);
    if (existing) {
      if (existing.tokenHash !== hash) fail('加入憑證不符。', 403);
      return existing;
    }
    // The room has no trades or deposits. Its market and journal are the
    // exact starting snapshot for students who join after trading begins.
    const now = this.now(),
      game = structuredClone(room.game);
    const member = {
      id: input.id,
      code,
      name: name(input.name),
      tokenHash: hash,
      game,
      joinDay: room.game.day,
      joinedAt: now,
      lastSeen: now,
      actions: [],
      revision: 0,
    };
    try {
      if (!(await this.store.insertMember(member))) fail('班級已達 100 人上限。', 409);
    } catch (e) {
      if (e instanceof ClassroomError) throw e;
      const duplicate = await this.store.member(code, input.id);
      if (duplicate?.tokenHash === hash) return duplicate;
      if (String(e.message).includes('UNIQUE')) fail('這個座號／暱稱已使用，請換一個。', 409);
      throw e;
    }
    return member;
  }
  async authenticate(code, id, secret) {
    const member = await this.store.member(code, id);
    if (!member || member.tokenHash !== (await tokenHash(secret || '')))
      fail('學生憑證無效，請重新加入班級。', 403);
    return member;
  }
  sync(member, room) {
    member.game.financialsFrom = room.game.financialsFrom ?? room.game.day + 1;
    while (member.game.day < room.game.day) advanceDay(member.game);
    return member;
  }
  async player(code, id, secret, action) {
    await this.authenticate(code, id, secret);
    if (action && !uuid(action.requestId)) fail('交易請求編號無效。');
    for (let attempt = 0; attempt < MAX_REVISION_ATTEMPTS; attempt++) {
      const room = await this.currentRoom(code),
        member = await this.store.member(code, id),
        originalDay = member.game.day;
      this.sync(member, room);
      let changed = originalDay !== member.game.day;
      if (action && !member.actions.includes(action.requestId)) {
        if (room.status !== 'active')
          fail(room.status === 'waiting' ? '請等待老師開始課程。' : '老師已暫停交易。', 409);
        if (action.expectedDay !== room.game.day) fail('交易日已更新，請依新報價重新確認。', 409);
        applyPlayerAction(member.game, action);
        member.actions = [...member.actions.slice(1 - REQUEST_HISTORY_LIMIT), action.requestId];
        changed = true;
      }
      if (this.now() - member.lastSeen >= 8000 || action) {
        member.lastSeen = this.now();
        changed = true;
      }
      if (!changed || (await this.store.saveMember(member, room.revision)))
        return {
          room: publicRoom(room, this.now()),
          game: visibleGame(member.game),
          member: { id: member.id, name: member.name, revision: member.revision + (changed ? 1 : 0) },
        };
    }
    fail('行情更新中，請稍後重試。', 503);
  }
  async spectate(code) {
    const room = await this.currentRoom(code);
    return spectatorSnapshot(room, this.now());
  }
  async teacher(code, owner) {
    await this.ownedRoom(code, owner);
    for (let attempt = 0; attempt < 5; attempt++) {
      const room = await this.currentRoom(code);
      if (!owns(owner, room)) fail('無法查看其他房間的學生資料。', 403);
      const rows = await this.store.members(code),
        lagging = rows.filter((m) => m.game.day < room.game.day);
      lagging.forEach((m) => this.sync(m, room));
      if (lagging.length && !(await this.store.saveMembers(lagging, room.revision))) continue;
      if ((await this.store.room(code)).revision !== room.revision) continue;
      return {
        room: publicRoom(room, this.now()),
        game: visibleGame(room.game),
        students: rows.map((m) => studentSummary(m, this.now())),
      };
    }
    fail('學生資料同步中，請稍後重試。', 503);
  }
}
export async function handleClassroomRequest(request, db, now) {
  const json = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  try {
    const url = new URL(request.url),
      path = url.pathname;
    if (path === '/api/session' && request.method === 'GET')
      return json({ hostingEnabled: true, loginRequired: false });
    if (!db) fail('班級伺服器尚未啟用，單人模式仍可使用。', 503);
    const service = new ClassroomService(new ClassroomStore(db), now);
    const owner = await requestOwner(request);
    let body = {};
    if (request.method === 'POST') {
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) fail('拒絕跨網站操作。', 403);
      if (!request.headers.get('content-type')?.startsWith('application/json'))
        fail('請使用 JSON 請求。', 415);
      const raw = await request.text();
      if (raw.length > 4096) fail('請求過大。', 413);
      try {
        body = JSON.parse(raw);
      } catch {
        fail('資料格式無效。');
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) fail('資料格式無效。');
    }
    if (path === '/api/classrooms') {
      if (request.method === 'POST') {
        const room = await service.create(owner, body.name);
        return json(await service.teacher(room.code, owner), 201);
      }
      if (request.method === 'GET')
        return json({ rooms: (await service.list(owner)).map((r) => publicRoom(r, service.now())) });
    }
    const match = path.match(
      /^\/api\/classrooms\/([A-Z2-9]{6})\/(join|teacher|control|spectate|players\/([0-9a-f-]{36}))$/i,
    );
    if (!match) fail('找不到此操作。', 404);
    const code = match[1].toUpperCase(),
      route = match[2];
    if (route === 'spectate' && request.method === 'GET') return json(await service.spectate(code));
    if (route === 'join' && request.method === 'POST') {
      const member = await service.join(code, body);
      return json(await service.player(code, member.id, body.secret), 201);
    }
    if (route === 'teacher' && request.method === 'GET') return json(await service.teacher(code, owner));
    if (route === 'control' && request.method === 'POST') {
      await service.control(code, owner, body);
      return json(await service.teacher(code, owner));
    }
    if (match[3] && ['GET', 'POST'].includes(request.method)) {
      const secret = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
      return json(
        await service.player(code, match[3], secret, request.method === 'POST' ? body : undefined),
      );
    }
    fail('不支援的請求方法。', 405);
  } catch (e) {
    if (!(e instanceof ClassroomError)) console.error('Classroom request failed:', e.message);
    return json(
      { error: e instanceof ClassroomError ? e.message : '班級服務暫時無法使用，請稍後再試。' },
      e.status || 500,
    );
  }
}
