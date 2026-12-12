import { upgradeGame, validateSave } from './engine.js';

const SAVE_PREFIX = 'future-exchange-game-v2:';
const PREVIOUS_SAVES = {
  regular: 'future-exchange-save-v1',
  competition: 'future-exchange-competition-v1',
};
export const soloModeOf = (game) => (game.competition ? 'competition' : 'regular');

export class SoloSaves {
  records = new Map();
  available = true;
  invalid = false;

  constructor() {
    try {
      const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
      for (const key of keys) {
        if (key?.startsWith(SAVE_PREFIX)) this.read(key, key.slice(SAVE_PREFIX.length));
      }
      for (const [mode, key] of Object.entries(PREVIOUS_SAVES)) {
        const id = 'previous-' + mode;
        if (this.records.has(id)) continue;
        const record = this.read(key, id, mode);
        if (record) this.write(record);
      }
    } catch {
      this.available = false;
    }
  }

  read(key, id, previousMode) {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try {
      const data = JSON.parse(raw);
      const { game, updatedAt } = previousMode ? { game: data, updatedAt: 0 } : data;
      if (
        !validateSave(game) ||
        !Number.isFinite(updatedAt) ||
        (previousMode && soloModeOf(game) !== previousMode)
      )
        throw new Error('Invalid save');
      const record = { id, game: upgradeGame(game), updatedAt };
      this.records.set(id, record);
      return record;
    } catch {
      this.invalid = true;
    }
  }

  list() {
    return [...this.records.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  latest(mode) {
    return this.list().find((record) => soloModeOf(record.game) === mode);
  }

  write(record) {
    try {
      localStorage.setItem(
        SAVE_PREFIX + record.id,
        JSON.stringify({ game: record.game, updatedAt: record.updatedAt }),
      );
      this.available = true;
    } catch {
      this.available = false;
    }
    return this.available;
  }

  save(record) {
    record.updatedAt = Date.now();
    this.records.set(record.id, record);
    return this.write(record);
  }
}
