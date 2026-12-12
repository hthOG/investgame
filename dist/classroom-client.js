const PREVIOUS_SESSION_KEY = 'future-exchange-classroom-v1';
const ROOMS_KEY = 'future-exchange-room-history-v2';
const PENDING_KEY = 'future-exchange-join-pending-v1';
const HOST_KEY = 'future-exchange-host-device-v1';
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    /* Session stays usable in memory. */
  }
}
function secret() {
  return [...crypto.getRandomValues(new Uint8Array(32))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
}
const validCode = (code) => /^[A-Z2-9]{6}$/.test(code || '');
const validSession = (session) =>
  validCode(session?.code) &&
  (['teacher', 'spectator'].includes(session.role) ||
    (session.role === 'student' && session.id && session.secret));
const roomKey = ({ role, code }) => role + ':' + code;
export class ClassroomClient {
  constructor({ onUpdate, onStatus }) {
    this.onUpdate = onUpdate;
    this.onStatus = onStatus;
    this.session = null;
    this.payload = null;
    this.rooms = [];
    this.connected = false;
    this.busy = false;
    this.loading = false;
    this.epoch = 0;
    this.serverOffset = 0;
    this.error = '';
    this.hostSecret = read(HOST_KEY);
    if (typeof this.hostSecret !== 'string' || !/^[0-9a-f]{64}$/.test(this.hostSecret)) {
      this.hostSecret = secret();
      write(HOST_KEY, this.hostSecret);
    }
    const saved = read(ROOMS_KEY);
    const previous = read(PREVIOUS_SESSION_KEY);
    this.history = (Array.isArray(saved) ? saved : [previous]).filter(validSession);
  }
  get active() {
    return !!this.session;
  }
  get role() {
    return this.session?.role;
  }
  get room() {
    return this.payload?.room;
  }
  get remainingMs() {
    const r = this.room;
    return !r
      ? 45000
      : r.status === 'active'
        ? Math.max(0, r.nextAt - (Date.now() + this.serverOffset))
        : r.remainingMs;
  }
  async request(path, body, token) {
    const headers = {
      'X-Room-Host-Key': this.hostSecret,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    let response;
    try {
      response = await fetch(path, {
        method: body ? 'POST' : 'GET',
        headers,
        ...(body ? { body: JSON.stringify(body) } : {}),
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
    } catch {
      throw new Error('連線中斷，請稍後重試；未確認的交易不會視為成交。');
    }
    let data;
    try {
      data = await response.json();
    } catch {
      const e = new Error('目前網站未啟用班級服務。');
      e.status = 503;
      throw e;
    }
    if (!response.ok) {
      const e = new Error(data.error || '班級服務暫時無法使用。');
      e.status = response.status;
      throw e;
    }
    return data;
  }
  apply(payload) {
    this.payload = payload;
    this.connected = true;
    this.error = '';
    this.serverOffset = payload.room.serverNow - Date.now();
    this.onUpdate(payload);
  }
  connect(session, payload) {
    this.epoch++;
    this.session = session;
    const shared = read(ROOMS_KEY);
    const entries = [
      { ...session, name: payload.room.name },
      ...(Array.isArray(shared) ? shared.filter(validSession) : []),
      ...this.history,
    ];
    this.history = entries.filter(
      (item, index) => entries.findIndex((other) => roomKey(other) === roomKey(item)) === index,
    );
    write(ROOMS_KEY, this.history);
    this.apply(payload);
  }
  roomRequest(session) {
    const { role, code, id, secret: token } = session;
    const route = role === 'student' ? `players/${id}` : role === 'spectator' ? 'spectate' : 'teacher';
    return this.request(`/api/classrooms/${code}/${route}`, undefined, token);
  }
  async resume(key) {
    const session = this.history.find((item) => roomKey(item) === key);
    if (session) this.connect(session, await this.roomRequest(session));
  }
  async spectate(code) {
    code = code.trim().toUpperCase();
    if (!validCode(code)) throw new Error('請輸入六位班級代碼。');
    const session = { role: 'spectator', code };
    this.connect(session, await this.roomRequest(session));
  }
  async loadRooms() {
    try {
      this.rooms = (await this.request('/api/classrooms')).rooms;
      this.error = '';
    } catch (e) {
      this.error = e.message;
    }
    this.onStatus();
  }
  async refresh() {
    if (!this.session || this.loading || this.busy) return;
    this.loading = true;
    const generation = this.epoch,
      s = this.session;
    try {
      const payload = await this.roomRequest(s);
      if (generation === this.epoch) this.apply(payload);
    } catch (e) {
      if (generation === this.epoch) {
        this.connected = false;
        this.error = e.message;
        this.onStatus();
      }
    } finally {
      this.loading = false;
    }
  }
  async create(name) {
    const payload = await this.request('/api/classrooms', { name });
    this.connect({ role: 'teacher', code: payload.room.code }, payload);
  }
  async join(code, name) {
    code = code.trim().toUpperCase();
    if (!validCode(code)) throw new Error('請輸入六位班級代碼。');
    let pending = read(PENDING_KEY);
    if (!pending || pending.code !== code || pending.name !== name)
      pending = { code, name, id: crypto.randomUUID(), secret: secret() };
    write(PENDING_KEY, pending);
    const payload = await this.request(`/api/classrooms/${code}/join`, {
      id: pending.id,
      secret: pending.secret,
      name,
    });
    this.connect({ role: 'student', code, id: pending.id, secret: pending.secret }, payload);
    write(PENDING_KEY, null);
  }
  async openTeacher(code) {
    const payload = await this.request(`/api/classrooms/${code}/teacher`);
    this.connect({ role: 'teacher', code }, payload);
  }
  async control(command) {
    if (this.role !== 'teacher' || this.busy) return;
    this.busy = true;
    this.onStatus();
    try {
      const payload = await this.request(`/api/classrooms/${this.session.code}/control`, {
        command,
        expectedDay: this.room.day,
        requestId: crypto.randomUUID(),
      });
      this.apply(payload);
    } finally {
      this.busy = false;
      this.onStatus();
    }
  }
  async action(action) {
    if (this.role !== 'student') throw new Error('只有參賽者可以交易。');
    if (!this.connected || this.busy) throw new Error('請等待班級同步完成後再操作。');
    this.busy = true;
    this.onStatus();
    const generation = this.epoch;
    const body = { ...action, requestId: crypto.randomUUID() };
    try {
      let payload;
      for (let i = 0; i < 2; i++) {
        try {
          payload = await this.request(
            `/api/classrooms/${this.session.code}/players/${this.session.id}`,
            body,
            this.session.secret,
          );
          break;
        } catch (e) {
          if (i === 1 || (e.status && e.status !== 503)) throw e;
        }
      }
      if (generation === this.epoch) this.apply(payload);
      return payload;
    } catch (e) {
      this.busy = false;
      await this.refresh();
      throw e;
    } finally {
      this.busy = false;
      this.onStatus();
    }
  }
  leave() {
    this.epoch++;
    this.session = null;
    this.payload = null;
    this.connected = false;
    this.error = '';
  }
  startPolling() {
    this.pollTimer ||= setInterval(() => this.refresh(), 2000);
    this.tickTimer ||= setInterval(() => {
      if (this.active) {
        this.onStatus(true);
        if (this.room?.status === 'active' && this.remainingMs === 0) this.refresh();
      }
    }, 250);
  }
}
