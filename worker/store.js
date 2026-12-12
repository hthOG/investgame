export class ClassroomStore {
  constructor(db) {
    this.db = db;
  }
  unpackRoom(row) {
    return row
      ? {
          ...JSON.parse(row.data),
          code: row.code,
          name: row.name,
          ownerId: row.owner_id,
          revision: row.revision,
        }
      : null;
  }
  unpackMember(row) {
    return row
      ? {
          ...JSON.parse(row.data),
          id: row.id,
          code: row.room_code,
          name: row.name,
          tokenHash: row.token_hash,
          revision: row.revision,
        }
      : null;
  }
  async room(code) {
    return this.unpackRoom(
      await this.db.prepare('SELECT * FROM classroom_rooms WHERE code = ?').bind(code).first(),
    );
  }
  async rooms(owner) {
    const rows = await this.db
      .prepare('SELECT * FROM classroom_rooms WHERE owner_id = ? ORDER BY created_at DESC LIMIT 50')
      .bind(owner)
      .all();
    return rows.results.map((r) => this.unpackRoom(r));
  }
  async insertRoom(room) {
    await this.db
      .prepare(
        'INSERT INTO classroom_rooms(code, owner_id, name, data, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(room.code, room.ownerId, room.name, JSON.stringify(room), room.createdAt)
      .run();
    return this.room(room.code);
  }
  async saveRoom(room) {
    const r = await this.db
      .prepare(
        'UPDATE classroom_rooms SET data = ?, revision = revision + 1 WHERE code = ? AND revision = ?',
      )
      .bind(JSON.stringify(room), room.code, room.revision)
      .run();
    return r.meta.changes > 0;
  }
  async adoptRoom(room, previousOwner) {
    const r = await this.db
      .prepare(
        'UPDATE classroom_rooms SET owner_id = ?, data = ?, revision = revision + 1 WHERE code = ? AND owner_id = ? AND revision = ?',
      )
      .bind(room.ownerId, JSON.stringify(room), room.code, previousOwner, room.revision)
      .run();
    return r.meta.changes > 0;
  }
  async member(code, id) {
    return this.unpackMember(
      await this.db
        .prepare('SELECT * FROM classroom_members WHERE room_code = ? AND id = ?')
        .bind(code, id)
        .first(),
    );
  }
  async members(code) {
    const rows = await this.db
      .prepare('SELECT * FROM classroom_members WHERE room_code = ? ORDER BY name COLLATE NOCASE, id')
      .bind(code)
      .all();
    return rows.results.map((r) => this.unpackMember(r));
  }
  async insertMember(member) {
    const result = await this.db
      .prepare(
        'INSERT INTO classroom_members(id, room_code, name, token_hash, data) SELECT ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM classroom_members WHERE room_code = ?) < 100',
      )
      .bind(member.id, member.code, member.name, member.tokenHash, JSON.stringify(member), member.code)
      .run();
    return result.meta.changes > 0;
  }
  // 同時比對玩家與房間版本，防止舊報價成交或兩個分頁覆蓋彼此的持倉。
  memberUpdate(member, roomRevision) {
    return this.db
      .prepare(
        'UPDATE classroom_members SET data = ?, revision = revision + 1 WHERE id = ? AND room_code = ? AND revision = ? AND EXISTS (SELECT 1 FROM classroom_rooms WHERE code = ? AND revision = ?)',
      )
      .bind(JSON.stringify(member), member.id, member.code, member.revision, member.code, roomRevision);
  }
  async saveMember(member, roomRevision) {
    const result = await this.memberUpdate(member, roomRevision).run();
    return result.meta.changes > 0;
  }
  async saveMembers(members, roomRevision) {
    const statements = members.map((member) => this.memberUpdate(member, roomRevision));
    return (await this.db.batch(statements)).every((result) => result.meta.changes > 0);
  }
}
