import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function localDatabase(filename = ':memory:') {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  if (
    !sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'classroom_rooms'")
      .get()
  )
    sqlite.exec(
      readFileSync(new URL('../drizzle/0000_classrooms.sql', import.meta.url), 'utf8').replaceAll(
        '--> statement-breakpoint',
        '',
      ),
    );
  const adapt = (sql, args = []) => ({
    bind(...values) {
      return adapt(sql, values);
    },
    async first() {
      return sqlite.prepare(sql).get(...args) || null;
    },
    async all() {
      return { results: sqlite.prepare(sql).all(...args) };
    },
    execute() {
      const result = sqlite.prepare(sql).run(...args);
      return { success: true, meta: { changes: Number(result.changes) } };
    },
    async run() {
      return this.execute();
    },
  });
  return {
    prepare: (sql) => adapt(sql),
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map((s) => s.execute());
        sqlite.exec('COMMIT');
        return results;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
    close: () => sqlite.close(),
  };
}
